-- Support chat + voice bot + CRM.
-- A conversation starts with the bot (needs_agent = false). When the customer asks for a person it
-- becomes a ticket (needs_agent = true, ticket_no set) that admins see in the queue.
-- Conversations made by the older chat page have no needs_agent value, so they default to tickets.

create sequence if not exists public.support_ticket_seq start 1001;

alter table public.chat_conversations
  add column if not exists channel text not null default 'chat' check (channel in ('chat', 'voice')),
  add column if not exists needs_agent boolean not null default true,
  add column if not exists status text not null default 'open' check (status in ('bot', 'open', 'pending', 'resolved')),
  add column if not exists priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  add column if not exists ticket_no integer unique,
  add column if not exists language text,
  add column if not exists voice_seconds integer not null default 0,
  add column if not exists rating smallint check (rating between 1 and 5),
  add column if not exists resolved_at timestamptz;

alter table public.chat_messages
  add column if not exists is_bot boolean not null default false,
  add column if not exists is_voice boolean not null default false;

-- Existing conversations were all customer-to-admin chats: number them as tickets, oldest first.
update public.chat_conversations c set ticket_no = n.no
from (select id, nextval('public.support_ticket_seq') as no
      from (select id from public.chat_conversations where ticket_no is null order by created_at) o) n
where c.id = n.id;

create index if not exists chat_conversations_queue_idx on public.chat_conversations (needs_agent, status, last_message_at desc);

-- Customers may start a conversation, ask for an agent and rate it. Ticket number, status, priority and
-- the assigned agent are decided here, never by the customer's browser.
create or replace function public.guard_support_conversation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.role() = 'service_role' then
    if new.needs_agent and new.ticket_no is null then new.ticket_no := nextval('public.support_ticket_seq'); end if;
    if tg_op = 'UPDATE' and new.status is distinct from old.status then
      new.resolved_at := case when new.status = 'resolved' then now() else null end;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.buyer_id := auth.uid();
    new.admin_id := null;
    new.priority := 'normal';
    new.rating := null;
    new.resolved_at := null;
    new.status := case when new.needs_agent then 'open' else 'bot' end;
    new.ticket_no := case when new.needs_agent then nextval('public.support_ticket_seq') else null end;
  else
    new.buyer_id := old.buyer_id;
    new.admin_id := old.admin_id;
    new.priority := old.priority;
    new.ticket_no := old.ticket_no;
    new.status := old.status;
    new.resolved_at := old.resolved_at;
    new.voice_seconds := greatest(old.voice_seconds, least(coalesce(new.voice_seconds, 0), old.voice_seconds + 7200));
    if new.needs_agent and not old.needs_agent then
      -- Handover from the bot to a person: this is where the ticket is created
      new.ticket_no := nextval('public.support_ticket_seq');
      new.status := 'open';
      insert into public.notifications (title, message)
      values ('New support ticket #' || new.ticket_no, left(coalesce(new.subject, 'A customer asked for an agent'), 140));
    else
      new.needs_agent := old.needs_agent;
      -- A customer writing on a resolved ticket reopens it
      if old.status = 'resolved' and new.last_message_at > old.last_message_at then
        new.status := 'open';
        new.resolved_at := null;
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists chat_conversations_guard on public.chat_conversations;
create trigger chat_conversations_guard before insert or update on public.chat_conversations
  for each row execute function public.guard_support_conversation();

-- Bot lines are stored by the customer's browser; only real customer messages on a ticket alert admins.
create or replace function public.notify_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'orders' then
    insert into public.notifications (title, message, order_id)
    values ('New order ' || new.order_number, 'Order total ₹' || new.total_amount, new.id);
  elsif tg_table_name = 'chat_messages' then
    if new.is_bot or public.has_role(new.sender_id, 'admin') then return new; end if;
    if not exists (select 1 from public.chat_conversations c where c.id = new.conversation_id and c.needs_agent) then return new; end if;
    insert into public.notifications (title, message) values ('New chat message', left(new.message, 140));
  elsif tg_table_name = 'contact_inquiries' then
    insert into public.notifications (title, message)
    values ('New enquiry from ' || new.name, left(coalesce(new.subject || ': ', '') || new.message, 140));
  elsif tg_table_name = 'product_reviews' then
    insert into public.notifications (title, message)
    values ('New review to approve', new.reviewer_name || ' rated ' || new.rating || '/5');
  end if;
  return new;
end $$;
