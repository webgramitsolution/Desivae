-- Brand pictures for "Top Brands" and "Shop by Brands" (files in public/cdn/brands).
-- Only fills empty ones, so a logo uploaded in Admin > Brands is never replaced.
update public.brands
set logo_url = '/cdn/brands/' || slug || '.webp'
where coalesce(logo_url, '') = ''
  and slug in (
  'ahika', 'anaita', 'bare-anatomy', 'bebodywise', 'biosash', 'brandless', 'centrino',
  'chemist-at-play', 'classyo', 'craftsman-india-online', 'dabur', 'deltart', 'derma-global',
  'divyakosh', 'doctor-health-super-soft', 'dove', 'dr-foot', 'dr-reckeweg', 'dwija-fashion',
  'elora', 'forest-found', 'g-pulla-reddy-sweets', 'generic', 'golden-peacock', 'hetha',
  'himalaya-herbals', 'inweave', 'isha-life', 'ishwar-arts', 'janasya', 'jeena-sikho', 'jk',
  'jyoti-fashion', 'kabir-world', 'kannssky', 'kcl', 'kridaykraft', 'lehenga-mart', 'manohari',
  'meyer', 'monjolika-fashion', 'naalsa', 'narh', 'neera-trendz', 'niyanetail', 'organic-india',
  'organic-wellness', 'padchin', 'patanjali', 'pilgrim', 'prakasam-cotton', 'raivat-ethnic',
  'reginald-men', 's-s-marketing', 'santrupti', 'sanyasi', 'sbl-homeopathy', 'skoll',
  'solethreads', 'sri-krishna-sweets', 'sri-rudra', 'stepsoft', 'sunscoop', 'tenali-ruchulu',
  'the-1970-shop', 'the-healthy-binge', 'the-indus-valley', 'the52', 'tulsi-art', 'vaidyaratnam',
  'vamika', 'vastranavya', 'vegaa-fashion', 'vellanki-foods', 'village-kraft',
  'wellbeing-nutrition', 'wishcare', 'yash-enterprise', 'yuvika'
  );
