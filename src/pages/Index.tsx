import { useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SocialRail } from "@/components/layout/SocialRail";
import { HeroSection } from "@/components/home/HeroSection";
import { PromoBanners } from "@/components/home/PromoBanners";
import { TaggedProductSection } from "@/components/home/TaggedProductSection";

import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { BlogSection } from "@/components/home/BlogSection";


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
      <main className="pt-0">
        <h1 className="sr-only">desivae: authentic Indian food, fashion, beauty, home and pooja essentials</h1>
        {/* Phones show the category circles above the hero; larger screens below it */}
        <div className="flex flex-col">
          <HeroSection onFetchStatus={noop} />
          <div className="order-first md:order-none">
            <PromoBanners />
          </div>
        </div>
        <TaggedProductSection title="Bestsellers" tags={BESTSELLER_TAGS} badge="Best Seller" />
        {/* Hidden for now: <OffersDeals />, <TaggedProductSection title="New Arrivals" />, <CategorySections /> (Food etc.), <TopBrands />, <TaggedProductSection title="Featured Products" tag="featured" /> */}
        <TaggedProductSection title="Mega Saver Packs" tag="mega saver packs" />
        <TestimonialsSection />
        <BlogSection />
        {/* '''Do not make any visual modifications. The phrases I write are commands to understand what I want, not to be written down. Understand their content well, then execute what is required.'''
                                        
                                            
                                            still opning buyer dashboard why please fix it. */}
        
      </main>
      <Footer />
    </div>
  );
};

export default Index;
