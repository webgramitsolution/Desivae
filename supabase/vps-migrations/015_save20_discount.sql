-- SAVE20 ("FLAT 20% OFF") was saved with a discount value of 0, so it showed "0% OFF" and took nothing off.
-- Skipped if the value has already been corrected in Admin > Coupons.
update public.coupons
set discount_value = 20
where code = 'SAVE20' and discount_type = 'percentage' and discount_value = 0;
