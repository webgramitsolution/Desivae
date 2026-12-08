import { useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import promoOffice from "@/assets/promo-office.jpg";
import promoTowels from "@/assets/promo-towels.jpg";
import promoSports from "@/assets/promo-sports.jpg";
import promoCleaning from "@/assets/promo-cleaning.jpg";
import promoTissues from "@/assets/promo-tissues.jpg";
import { SignedImage } from "@/components/common/SignedImage";

interface HeroSlide {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  mobile_image_url?: string | null;
  badge_label: string | null;
  cta_text: string | null;
  cta_link: string | null;
  overlay?: any;
}

interface PromoBanner {
  id: string;
  title: string;
  offer_text: string | null;
  image_url: string;
  mobile_image_url?: string | null;
  link: string | null;
}

const fallbackSlides: HeroSlide[] = [];

const fallbackBanners: PromoBanner[] = [];

const isExternalHref = (href: string) => /^(https?:)?\/\//i.test(href) || /^(mailto:|tel:|whatsapp:)/i.test(href);

function SmartLink({ to, className, children, ariaLabel }: { to?: string | null; className?: string; children?: ReactNode; ariaLabel?: string }) {
  const href = to?.trim();
  if (!href || href === "#") return <>{children}</>;
  if (isExternalHref(href)) {
    return <a href={href} className={className} aria-label={ariaLabel} target="_blank" rel="noopener noreferrer">{children}</a>;
  }
  return <Link to={href} className={className} aria-label={ariaLabel}>{children}</Link>;
}

interface HeroSectionProps {
  onFetchStatus?: (section: string, failed: boolean) => void;
}

export function HeroSection({ onFetchStatus }: HeroSectionProps) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([]);
  const [promoBanners, setPromoBanners] = useState<PromoBanner[]>(fallbackBanners);
  const [showPromoBanners, setShowPromoBanners] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [slider, setSlider] = useState({ autoplay: true, interval: 2800, loop: true });

  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          const [slidesRes, bannersRes, settingsRes] = await Promise.all([
            supabase.from("hero_slides").select("*").eq("is_active", true).order("sort_order").order("created_at"),
            supabase.from("promo_banners").select("*").order("sort_order").order("created_at"),
            supabase.from("site_settings").select("value").eq("key", "homepage").maybeSingle(),
          ]);

          if (!isMounted) return;

          if (slidesRes.data && slidesRes.data.length > 0) {
            setHeroSlides(slidesRes.data as HeroSlide[]);
          }
          if (bannersRes.data && bannersRes.data.length > 0) {
            const fetched = bannersRes.data as PromoBanner[];
            const fallbackFill = fallbackBanners.filter((fallback) => !fetched.some((banner) => banner.title.toLowerCase() === fallback.title.toLowerCase()));
            setPromoBanners([...fetched, ...fallbackFill].slice(0, 5));
          }
          setShowPromoBanners(true);
          setLoaded(true);

          const hasErrors = !!(slidesRes.error || bannersRes.error || settingsRes.error);
          onFetchStatus?.("hero", hasErrors);
          if (!hasErrors) break;

          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, attempt * 500));
          }
        } catch (error) {
          console.error("Hero section fetch failed:", error);
          onFetchStatus?.("hero", true);
          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, attempt * 500));
          }
        }
      }
    };

    fetchData();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (heroSlides.length < 2 || !slider.autoplay) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => {
        const next = prev + 1;
        if (next >= heroSlides.length) return slider.loop ? 0 : prev;
        return next;
      });
    }, Math.max(1000, slider.interval || 2800));
    return () => clearInterval(timer);
  }, [heroSlides.length, slider.autoplay, slider.interval, slider.loop]);

  const goToSlide = (idx: number) => setCurrentSlide(idx);
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
  const activeSlide = heroSlides[currentSlide] || heroSlides[0];
  const slideName = activeSlide?.title?.trim() ?? "";
  const heroImageAlt = slideName && !/^untitled slide/i.test(slideName) ? slideName : "desivae offers";
  // Tall phone box only when every slide has phone artwork; otherwise phones show the full wide banner uncropped.
  const usePhoneArt = heroSlides.length > 0 && heroSlides.every((s) => s.mobile_image_url);


  return (
    <section className="w-full">
      {!loaded && (
        <div className="container mx-auto px-3 py-4 sm:px-4" aria-hidden="true">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr]">
            <div className="w-full animate-pulse rounded-2xl bg-muted aspect-[11/4] md:[aspect-ratio:2172/724]" />
            <div className="hidden animate-pulse rounded-2xl bg-muted lg:block" />
          </div>
        </div>
      )}
      {loaded && heroSlides.length === 0 && (
        <div className="container mx-auto px-3 py-4 sm:px-4">
          <div className="grid min-h-[280px] grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr]">
            <Link
              to="/products"
              className="relative overflow-hidden rounded-2xl bg-[#ebe7ff]"
            >
              <img src={promoSports} alt="" className="absolute inset-0 h-full w-full object-cover object-right" />
              <div className="relative z-10 flex h-full max-w-[55%] flex-col justify-center px-6 py-10 sm:px-10">
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#73151c]">Seasonal favourites</p>
                <h2 className="text-3xl font-extrabold leading-tight text-[#17132c] sm:text-5xl">
                  Discover More <span className="text-[#7357c8]">Everyday</span>
                </h2>
                <p className="mt-3 max-w-md text-sm font-medium text-[#4d4a61] sm:text-base">Fresh food, thoughtful gifts and essentials for every moment.</p>
                <span className="mt-5 w-fit rounded-md bg-[#73151c] px-5 py-2.5 text-sm font-bold text-white">Shop Now</span>
              </div>
            </Link>
            <Link
              to="/products"
              className="relative hidden min-h-[240px] overflow-hidden rounded-2xl bg-[#f8cfd5] lg:block"
            >
              <img src={promoOffice} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute left-5 top-5 z-10">
                <p className="text-xl font-extrabold text-[#18131b] sm:text-2xl">Spiritual Essentials</p>
                <span className="mt-2 inline-block text-sm font-bold underline underline-offset-4">Shop Now</span>
              </div>
            </Link>
          </div>
        </div>
      )}
      {/* Hero: slider (2/3) + side promo banner (1/3) */}
      {heroSlides.length > 0 && (
      <div className="container mx-auto px-3 py-4 sm:px-4">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr]">
      <div
        className={`relative w-full overflow-hidden rounded-2xl ${usePhoneArt ? "aspect-[2/3] md:aspect-auto md:[aspect-ratio:2172/724]" : "aspect-[11/4] md:[aspect-ratio:2172/724]"}`}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={activeSlide?.id || currentSlide}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="absolute inset-0"
          >
            <SmartLink to={activeSlide?.cta_link ?? null} ariaLabel={heroImageAlt} className="absolute inset-0 block">
              {usePhoneArt && activeSlide?.mobile_image_url && (
                <SignedImage src={activeSlide.mobile_image_url} alt={heroImageAlt} className="absolute inset-0 h-full w-full bg-muted object-cover md:hidden" />
              )}
              <SignedImage
                src={activeSlide?.image_url}
                alt={heroImageAlt}
                loading={currentSlide === 0 ? "eager" : "lazy"}
                {...(currentSlide === 0 ? { fetchPriority: "high" as const } : {})}
                className={`${usePhoneArt ? "hidden md:block" : "block"} absolute inset-0 h-full w-full bg-muted object-cover`}
              />
            </SmartLink>
          </motion.div>
        </AnimatePresence>

        {heroSlides.length > 1 && (
          <>
            <button type="button" onClick={prevSlide} aria-label="Previous slide" className="absolute left-1 top-1/2 z-10 grid h-7 w-7 md:left-2 md:h-9 md:w-9 -translate-y-1/2 place-items-center rounded-full bg-white/80 shadow hover:bg-white">
              <ChevronLeft className="h-4 w-4 md:h-5 md:w-5" />
            </button>
            <button type="button" onClick={nextSlide} aria-label="Next slide" className="absolute right-1 top-1/2 z-10 grid h-7 w-7 md:right-2 md:h-9 md:w-9 -translate-y-1/2 place-items-center rounded-full bg-white/80 shadow hover:bg-white">
              <ChevronRight className="h-4 w-4 md:h-5 md:w-5" />
            </button>
            <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
              {heroSlides.map((_, idx) => (
                <button
                  key={idx}
                  aria-label={`Go to slide ${idx + 1}`}
                  aria-current={idx === currentSlide}
                  onClick={() => goToSlide(idx)}
                  className={`h-2 w-2 rounded-full border border-white transition-colors duration-300 ${idx === currentSlide ? "bg-[#5a4fcf]" : "bg-white/70 hover:bg-white"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
      {showPromoBanners && promoBanners[0] && (
        <SmartLink
          to={promoBanners[0].link || "/products"}
          ariaLabel={promoBanners[0].title}
          className="relative hidden min-h-[200px] overflow-hidden rounded-2xl bg-muted lg:block"
        >
          <SignedImage
            src={promoBanners[0].image_url}
            alt={promoBanners[0].title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </SmartLink>
      )}
      </div>
      </div>
      )}

    </section>
  );
}
