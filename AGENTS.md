<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Homepage merchandising must use category records for category circles, an editable site setting for the synthetic Shop All circle, discounted active products for deals, and promo banner records for wide banners, so admin changes automatically reach the storefront.
- Shopping country (US/UK/CA/AU) lives in the shared DeliveryLocationContext: detected from the device timezone/language (never GPS, never an IP lookup service), saved when the visitor picks one in the header, and it sets the currency of every storefront price through formatPrice. Product prices stay in INR (converted with admin-set rates in the store settings row) and checkout still charges INR.
- Homepage hero slides are image-only (desktop + optional mobile artwork and a link, text baked into the image); the storefront ignores the hero_slides overlay column and the admin form clears it on save.
- Delivery postcode (header "Deliver to" + product page) uses the shopping country's own format (US ZIP, UK postcode, CA postal code, AU postcode); the city comes from api.zippopotam.us (only the postcode is sent, allowed in both CSP lists) and is saved through DeliveryLocationContext.saveLocation.
- Wishlist is stored per browser in localStorage (useWishlist); it is not tied to the account.
- Bulk Order / RFQ was removed from the storefront, customer dashboard, admin and MCP tools; its database tables and existing data are intentionally kept untouched.
- Product Reels (Trending Reels sections and the admin Reels page) were removed; the reels table and storage bucket are intentionally kept untouched.
- Keep the shopping assistant deterministic and catalog-backed in the browser; it must not depend on paid or external AI APIs.
- Store product description media as backward-compatible JSON blocks with image-only full-width and two-column layouts.

- Render footer artwork as independent aspect-preserving decorative layers beneath live mobile accordions and desktop links so navigation stays accessible without stretching temple imagery.
- Phone login and signup share aspect-preserving image-backed banners and locally scoped semantic accents so auth styling never changes the website theme.
- Site images are self-hosted under public/cdn and referenced as /cdn/... so the app works on external hosts (Hostinger) where Lovable's asset proxy is unavailable.
- Storefront wrappers containing the shared sticky Header must use overflow-x-clip rather than overflow-x-hidden so horizontal clipping does not create a non-scrolling ancestor that breaks viewport stickiness.
- Customer account layout places the shared Header above a fixed-width sidebar/content row, with only the content scrolling; this keeps the full storefront header visible without a duplicate sidebar logo or desktop collapse state.
- SMTP diagnostic email recipients must be derived from the authenticated administrator's verified account email on the server, never from arbitrary request addresses, to prevent unsolicited test-email delivery.
- Order actions forward their validated user session to the protected notification action and check its result; service credentials are not user JWTs and must not be passed to Auth.getUser.
- Admin chat loads conversations and customer profiles separately by profiles.user_id because buyer_id has no profile foreign key; only admins with customer chats may read those profiles, and chat tables participate in Realtime.
- Admin child pages suspend inside the persistent admin shell, route navigation uses React transitions, and chat fills the available main height to prevent blank navigation screens and bottom gaps.
- Only the raw-body signed Razorpay webhook may mark prepaid orders paid after checking captured status, INR amount and persisted gateway order; browser callbacks are read-only and shipment rejects unpaid orders.
- Customer order emails are sent only to the order owner's verified account email (never the checkout billing email); only admins may override the recipient, to prevent unsolicited mail to third parties.
- Review approval and verification are admin-only: a product_reviews trigger resets moderation fields on customer edits, so policies alone never decide approval.
- public.has_role only answers for the caller's own user ID (or service role), so role membership cannot be probed; always call it with auth.uid().
