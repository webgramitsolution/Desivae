-- Phone hero: Beauty & Personal Care artwork (computers keep the "From India to Your Doorstep" banner).
-- Skipped if the phone picture has already been changed in Admin > Hero Slides.
update public.hero_slides
set mobile_image_url = '/cdn/hero/beauty-personal-care-phone.webp'
where mobile_image_url = '/cdn/hero/india-to-doorstep-phone.webp';
