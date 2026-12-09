import { TaggedProductSection } from "./TaggedProductSection";

// Any of these tags puts a product in the deals row
const DEAL_TAGS = ["offers & deals", "offers deals", "offers", "deals"];

export function OffersDeals() {
  return <TaggedProductSection title="Offers & Deals" tags={DEAL_TAGS} />;
}
