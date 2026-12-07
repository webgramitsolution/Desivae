import { useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SocialRail } from "@/components/layout/SocialRail";
import { HeroSection } from "@/components/home/HeroSection";
import { HeroMarquee } from "@/components/home/HeroMarquee";
import { PromoBanners } from "@/components/home/PromoBanners";
import { OffersDeals } from "@/components/home/OffersDeals";
import { HomeProductTabs } from "@/components/home/HomeProductTabs";
import { TaggedProductSection } from "@/components/home/TaggedProductSection";
import { AboutUsSection } from "@/components/home/AboutUsSection";
import { WhyChoosedesivae } from "@/components/home/WhyChooseDesivae";

import { BlogSection } from "@/components/home/BlogSection";
import { TrustedFamilies } from "@/components/home/TrustedFamilies";

import { TrustSection } from "@/components/home/TrustSection";
import { AvailableOnBanner } from "@/components/home/AvailableOnBanner";

import { SEOHead, SchemaGenerators } from "@/components/SEOHead";
import { ResponsiveDebug } from "@/components/debug/ResponsiveDebug";

const Index = () => {
  const siteUrl = "https://desivae.com";
  const noop = useCallback(() => {}, []);

  const jsonLd = [
    SchemaGenerators.website("desivae", siteUrl),
    SchemaGenerators.localBusiness({
      name: "desivae - A Divine Taste",
      url: siteUrl,
    }),
  ];

  return (
    <div className="min-h-screen bg-background relative">
      <ResponsiveDebug />
      <SEOHead
        title="desivae — A Divine Taste | Temple Prasad & Devotional Offerings"
        description="desivae delivers blessed temple prasad, mithai, dry fruit prasad and pooja samagri — devotional offerings crafted with purity and delivered with care across India."
        keywords="desivae, temple prasad, mithai, dry fruit prasad, pooja samagri, devotional offerings, India"
        jsonLd={jsonLd}
      />
      <Header />
      <SocialRail />
      <main className="pt-0">
        <h1 className="sr-only">desivae: Blessed Temple Prasad & Devotional Offerings</h1>
        {/* Phones show the category circles above the hero; larger screens below it */}
        <div className="flex flex-col">
          <HeroSection onFetchStatus={noop} />
          <HeroMarquee />
          <div className="order-first md:order-none">
            <PromoBanners />
          </div>
        </div>
        <HomeProductTabs />
        <OffersDeals />
        <TaggedProductSection
          tag="bestseller"
          title="Bestseller"
          variant="showcase"
          panelLabelTop="BEST"
          panelLabelBottom="Sellers"
        />

        <AboutUsSection />
        <WhyChoosedesivae />

        
        <BlogSection />
        <TrustedFamilies />
        {/* '''Do not make any visual modifications. The phrases I write are commands to understand what I want, not to be written down. Understand their content well, then execute what is required.'''
                                        
                                            
                                            still opning buyer dashboard why please fix it. */}
        
      </main>
      <TrustSection />
      <AvailableOnBanner />
      <Footer />
    </div>
  );
};

export default Index;
