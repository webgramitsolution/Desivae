-- Popular Categories: a real lehenga photo from the store's own catalogue instead of the old cut-out in a purple ring.
-- Skipped if the picture has already been changed in Admin > Categories.
update public.categories
set image_url = '/cdn/categories/wedding-lehenga.webp'
where slug = 'wedding-lehengas' and image_url = '/cdn/categories/bridal-wear.webp';
