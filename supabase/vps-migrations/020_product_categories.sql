-- Put products into their right category (four had none, a few sat in the wrong one or only in the parent).
-- Each row is skipped if the product has been moved since. Categories themselves are not changed.
update public.products p
set category_id = n.id
from (values
  ('ensure-diabetes-care-powder-vanilla-flavour-sugar-free-health-drink-refill-200-gm-pack-of-1', 'home-decor-and-kitchen', 'welness'),
  ('the-derma-co-2-kojic-acid-face-serum-with-1-alpha-arbutin-niacinamide-10-ml-pack-of-1', '', 'serums-and-essence'),
  ('the-derma-co-1-kojic-acid-face-wash-for-dark-spots-pigmentation-100-ml-pack-of-1', '', 'face-wash'),
  ('the-derma-co-5-cica-glow-moisturizer-for-glowing-skin-50-gm-pack-of-1', '', 'face-moisturizer'),
  ('wishcare-hair-growth-serum-concentrate-with-3-redensyl-4-anagain-rice-water-biotin-30-ml-pack-of-1', '', 'hair-serums'),
  ('raivat-ethnic-mens-art-silk-thread-work-indo-western-in-yellow-colour-2870', 'men-s-clothing', 'indo-western'),
  ('s-s-marketing-blue-art-silk-mens-kurta-with-churidar-set-ssm-5360', 'men-s-clothing', 'kurtas-sets'),
  ('neera-trendz-black-viscose-silk-embroidery-sequence-work-mens-kurta-pajama-vn-1033', 'men-s-clothing', 'kurtas-sets'),
  ('the52-lemons-womens-beautiful-chikankari-work-chanderi-fabric-straight-kurta-pant-and-dupatta-set-m-morni-lemon-4255-s', 'women-s-clothing', 'kurta-sets'),
  ('jyoti-fashion-women-s-navy-blue-chinon-digital-printed-ready-to-wear-saree-with-blouse-jf2433', 'women-s-clothing', 'ready-to-wear-sarees'),
  ('wishcare-hair-growth-serum-concentrate', 'hair-care', 'hair-serums'),
  ('derma-global-high-potency-hair-growth-serum', 'hair-care', 'hair-serums'),
  ('pilgrim-redensyl-3-anagain-4-advanced-hair-growth-serum-with-natural-ingredients-controls-hair-fall', 'hair-care', 'hair-serums'),
  ('bebodywise-rosemary-hair-growth-serum-roll-on', 'hair-care', 'hair-serums'),
  ('yuvika-kuda-chilka-powder-kutaj-kutuj-holarrhena-antidysenterica-800-grams', 'chyawanprash', 'churna'),
  ('jeena-sikho-organics-ayurvedic-wellness-gut-detox-kit', 'chyawanprash', 'ayurveda'),
  ('isha-life-neem-and-turmeric-capsules', 'welness', 'capsules'),
  ('sbl-homeopathy-nux-vomica-dilution', 'welness', 'dilutions'),
  ('dr-reckeweg-calcarea-phosphorica-biochemic-tablet', 'welness', 'homeopathy')
) as m(product_slug, old_slug, new_slug)
join public.categories n on n.slug = m.new_slug
left join public.categories o on o.slug = m.old_slug
where p.slug = m.product_slug and p.category_id is not distinct from o.id;
