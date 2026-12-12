-- Hero right-side banner: spiritual artwork linking to the Spirituality category.
update public.promo_banners
set image_url = '/cdn/hero-spiritual.webp',
    link = '/products?category=spirituality',
    title = 'Spirituality'
where id = '2d1b2373-14a8-4b75-8b63-72d142bd078a';
