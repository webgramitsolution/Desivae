-- Homepage "Shop by category" circles: self-hosted photos for categories that have none yet
-- (an image set in Admin → Categories is kept), and the "Welness" typo fixed.
update public.categories c
set image_url = '/cdn/categories/' || v.file
from (values
  ('food-and-snacks',        'food-and-snacks.webp'),
  ('clothing',               'clothing.webp'),
  ('skincare-and-beauty',    'skincare-and-beauty.webp'),
  ('shop-by-brands',         'shop-by-brands.webp'),
  ('home-decor-and-kitchen', 'home-decor-and-kitchen.webp'),
  ('spirituality',           'spirituality.webp'),
  ('footwear',               'footwear.webp'),
  ('bridal-wear',            'bridal-wear.webp'),
  ('welness',                'wellness.webp'),
  ('wellness',               'wellness.webp')
) as v(slug, file)
where c.slug = v.slug and coalesce(trim(c.image_url), '') = '';

update public.categories set name = 'Wellness' where name = 'Welness';
update public.categories set ribbon_label = 'Wellness' where ribbon_label = 'Welness';
