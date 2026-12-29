import { useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SocialRail } from "@/components/layout/SocialRail";
import { HeroSection } from "@/components/home/HeroSection";
import { PromoBanners } from "@/components/home/PromoBanners";
import { OffersDeals } from "@/components/home/OffersDeals";
import { TaggedProductSection } from "@/components/home/TaggedProductSection";

import { CategorySections, PopularCategories, TopBrands } from "@/components/home/CategorySections";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { BlogSection } from "@/components/home/BlogSection";


import { NearViewport } from "@/components/common/NearViewport";
import { SEOHead, SchemaGenerators } from "@/components/SEOHead";
import { ResponsiveDebug } from "@/components/debug/ResponsiveDebug";

// Stable array: both spellings of the tag are in use in the catalog
const BESTSELLER_TAGS = ["bestseller", "best seller"];

const Index = () => {
  const siteUrl = "https://desivae.com";
  const noop = useCallback(() => {}, []);

  const jsonLd = [
    SchemaGenerators.website("desivae", siteUrl),
    SchemaGenerators.localBusiness({
      name: "desivae",
      url: siteUrl,
    }),
  ];

  return (
    <div className="min-h-screen bg-background relative">
      <ResponsiveDebug />
      <SEOHead
        title="desivae | Authentic Indian Food, Fashion & Pooja Essentials"
        description="Shop authentic Indian food and snacks, clothing, beauty, home decor and pooja essentials at desivae. Shipped from India to the USA, UK, Canada and Australia."
        keywords="desivae, Indian products online, Indian snacks, Indian sweets, Indian clothing, bridal wear, ayurvedic skincare, pooja essentials, home decor, Indian store USA, Indian store UK, Indian store Canada, Indian store Australia"
        jsonLd={jsonLd}
      />
      <Header />
      <SocialRail />
      <main className="pb-6 pt-0 sm:pb-4">
        <h1 className="sr-only">desivae: Blessed Temple Prasad & Devotional Offerings</h1>
        {/* Category circles: above the hero on phones, below it on tablets, hidden on computers (the header menu covers them) */}
        <div className="flex flex-col">
          <HeroSection onFetchStatus={noop} />
          <div className="order-first md:order-none lg:hidden">
            <PromoBanners />
          </div>
        </div>
        <PopularCategories />
        <TaggedProductSection title="Bestsellers" tags={BESTSELLER_TAGS} badge="Best Seller" />
        <OffersDeals />
        <TaggedProductSection title="New Arrivals" />
        <NearViewport>
        <TaggedProductSection title="Mega Saver Packs" tag="mega saver packs" />
        <CategorySections />
        <TopBrands />
        <TaggedProductSection title="Featured Products" tag="featured" />
        <TestimonialsSection />
        <BlogSection />
        </NearViewport>
        {/* '''Do not make any visual modifications. The phrases I write are commands to understand what I want, not to be written down. Understand their content well, then execute what is required.'''
                                        
                                            
                                            still opning buyer dashboard why please fix it. */}
        
      </main>
      <Footer />
    </div>
  );
};

export default Index;
