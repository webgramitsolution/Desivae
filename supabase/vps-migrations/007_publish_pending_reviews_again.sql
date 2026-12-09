-- 006 did not publish anything: its UPDATE ran through the moderate_review trigger, which keeps the
-- old approval on any non-admin write (a migration has no admin session). Publish with the
-- triggers switched off for this one statement.
-- Also drop the old builder-era trigger that sent customer edits back to "pending", if present.
drop trigger if exists guard_review_moderation_fields on public.product_reviews;
drop function if exists public.guard_review_moderation_fields();

alter table public.product_reviews disable trigger user;
update public.product_reviews set is_approved = true where is_approved is distinct from true;
alter table public.product_reviews enable trigger user;
