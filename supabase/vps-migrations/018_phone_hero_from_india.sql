-- Phone hero: new "From India to Your Doorstep" artwork (1555 x 1012).
-- Skipped if the phone picture has already been changed in Admin > Hero Slides.
update public.hero_slides
set mobile_image_url = '/cdn/hero/from-india-phone.webp'
where mobile_image_url = '/cdn/hero/beauty-personal-care-phone.webp';
