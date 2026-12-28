-- WhatsApp chat link for the footer and side buttons.
-- Skipped if a link has already been saved in Admin > Settings.
update public.site_settings
set value = value || jsonb_build_object('socialWhatsapp', 'https://wa.me/917082065684')
where key = 'store' and coalesce(value->>'socialWhatsapp', '') = '';
