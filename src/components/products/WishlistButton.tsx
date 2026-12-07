import { Heart } from "lucide-react";
import { useWishlist } from "@/hooks/useWishlist";
import { cn } from "@/lib/utils";

export function WishlistButton({ productId, name, className }: { productId: string; name: string; className?: string }) {
  const { has, toggle } = useWishlist();
  const saved = has(productId);
  return (
    <button
      type="button"
      onClick={() => toggle(productId)}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`}
      className={cn("grid h-8 w-8 place-items-center rounded-full bg-white/90 shadow-sm transition-colors hover:bg-white", className)}
    >
      <Heart className={cn("h-4 w-4", saved ? "fill-[#b00b32] text-[#b00b32]" : "text-foreground")} strokeWidth={1.75} />
    </button>
  );
}
