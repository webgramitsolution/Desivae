-- Homepage hero: green "From India to Your Doorstep" banner replaces the maroon one.
-- Older slides are switched off, not deleted (Admin > Hero Slides can turn them on again).
update public.hero_slides set is_active = false where is_active;

insert into public.hero_slides (title, image_url, mobile_image_url, cta_link, is_active, sort_order)
values ('From India to Your Doorstep', '/cdn/hero/india-to-doorstep.webp', '/cdn/hero/india-to-doorstep-phone.webp', '/products', true, 0);

-- Promo banner beside the hero (computers only)
insert into public.promo_banners (title, image_url, link, is_active, sort_order)
values ('Indian Beauty & Personal Care', '/cdn/hero/beauty-personal-care.webp', '/products?category=skincare-and-beauty', true, 0);
