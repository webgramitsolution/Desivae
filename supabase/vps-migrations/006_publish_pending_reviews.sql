-- Reviews now publish immediately: publish every review that was still waiting
-- (the old trigger saved customer reviews as not approved).
update public.product_reviews set is_approved = true where is_approved is distinct from true;
