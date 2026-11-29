import { Fragment } from 'react';
import HeroCarousel from '@/components/HeroCarousel';
import BrandScrollingRibbon from '@/components/BrandScrollingRibbon';
import ProductCarouselSection from '@/components/ProductCarouselSection';
import BrandsThatLead from '@/components/BrandsThatLead';
import AdBannerGrid, { type AdBanner } from '@/components/AdBannerGrid';
import { getHeroSlides, getHomepageSections, getBrands, getSiteSetting, getPromoBanners } from '@/lib/db/queries';
import type { SectionProductCard } from '@/lib/db/queries';
import type { SectionProduct } from '@/data/homeSections';

/** Map Supabase section products → the SectionProduct shape ProductCarouselSection expects */
function toSectionProduct(p: SectionProductCard): SectionProduct {
  const badges = p.badges as { badge: string; label: string | null; color: string | null }[] | null;
  const primaryBadge = badges?.find((b) => b.label) || badges?.[0];
  const badgeText = p.custom_badge_text || (primaryBadge ? (primaryBadge.label || primaryBadge.badge).replace(/_/g, ' ').toUpperCase() : undefined);
  const badgeColor = p.custom_badge_color || primaryBadge?.color || undefined;
  const subtitle = (p.subtitle || p.short_description || '') as string;
  return {
    id: p.id,
    slug: (p.slug as string) || '',
    image: (p.primary_image_url as string) || '/no-image.svg',
    title: (p.name as string) || '',
    subtitle,
    description: subtitle,
    price: Math.ceil(Number(p.base_price) || 0),
    originalPrice: p.compare_at_price ? Math.ceil(Number(p.compare_at_price)) : undefined,
    discountPercent: p.discount_percent ? Number(p.discount_percent) : undefined,
    couponPrice: p.coupon_price ? Math.ceil(Number(p.coupon_price)) : undefined,
    couponCode: (p.coupon_code as string) || undefined,
    rating: Number(p.rating_avg) || 0,
    reviewCount: formatReviewCount(Number(p.review_count) || 0),
    badge: badgeText,
    badgeColor,
    inStock: p.in_stock !== undefined ? p.in_stock : true,
    stockQuantity: p.stock_quantity !== undefined ? p.stock_quantity : 0,
    sizes: p.sizes || null,
  };
}

function formatReviewCount(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return String(count);
}

/** Section types that are NOT product carousels — they're rendered separately */
const NON_PRODUCT_SECTION_TYPES = ['hero_carousel', 'brands_that_lead', 'visible_change'];

/** Alternate default backgrounds for product sections */
const DEFAULT_BACKGROUNDS = ['#ffffff', '#f9f9f6'];

export const revalidate = 60; // Regenerate homepage at most once every 60 seconds (ISR)

export default async function HomePage() {
  // Fetch all data server-side in parallel
  const [slides, sections, brands, promoBanners, adBannersVal] = await Promise.all([
    getHeroSlides(),
    getHomepageSections(),
    getBrands(),
    getPromoBanners(),
    getSiteSetting('ad_banners'),
  ]);

  let customAds: AdBanner[] | undefined = undefined;
  if (adBannersVal && typeof adBannersVal === 'object') {
    const rawJson = (adBannersVal as Record<string, unknown>).banners_json;
    if (typeof rawJson === 'string') {
      try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed) && parsed.length > 0) customAds = parsed;
      } catch {}
    } else if (Array.isArray(adBannersVal)) {
      customAds = adBannersVal as AdBanner[];
    }
  }

  // Map hero slides
  const heroSlides = slides.map((s) => ({
    image: s.image_url || undefined,
    mobileImage: s.mobile_image_url || undefined,
    video: s.video_url || undefined,
    videoPoster: s.video_poster_url || undefined,
    mobileVideo: s.mobile_video_url || undefined,
    title: s.title || undefined,
    subtitle: s.subtitle || undefined,
    ctaText: s.cta_text || undefined,
    textColor: s.text_color || '#ffffff',
    alt: s.image_alt || s.title,
    background: s.background_color || '#f0efed',
    link: s.cta_link || undefined,
  }));

  // Map brands for BrandsThatLead
  const brandCards = brands.map((b, i) => {
    const accent = b.accent_color || '#c4a882';
    return {
      id: i + 1,
      name: b.name,
      slug: b.slug,
      tagline: b.tagline || '',
      image: b.logo_url || '/no-image.svg',
      logo_url: b.logo_url || null,
      background: `linear-gradient(135deg, ${accent}cc 0%, ${accent} 50%, ${accent}dd 100%)`,
      textColor: b.text_color || undefined,
    };
  });

  // Filter active sections that are either non-product sections OR product sections with actual products
  const activeSections = sections.filter(s =>
    NON_PRODUCT_SECTION_TYPES.includes(s.section_type) || (s.products && s.products.length > 0)
  );

  // Check if power_care_duos is among the active sections
  const hasPowerCareDuo = activeSections.some(
    s => s.section_type === 'power_care_duos' || s.title?.toLowerCase().includes('power care duo')
  );

  return (
    <>
      {/* ===== HERO CAROUSEL ===== */}
      <HeroCarousel slides={heroSlides} />

      {/* ===== BRAND SCROLLING RIBBON ===== */}
      <BrandScrollingRibbon brands={brands} />

      {/* ===== DYNAMIC SECTIONS ORDERED BY DB SORT_ORDER ===== */}
      {activeSections.map((section, index) => {
        if (section.section_type === 'hero_carousel') {
          return null;
        }

        if (section.section_type === 'brands_that_lead') {
          return (
            <div key={section.id}>
              {!hasPowerCareDuo && <AdBannerGrid banners={promoBanners} ads={customAds} />}
              <BrandsThatLead
                brands={brandCards}
                background={section.background_color || '#f9f9f6'}
              />
            </div>
          );
        }

        const isPowerCareDuo = section.section_type === 'power_care_duos' || section.title?.toLowerCase().includes('power care duo');

        // Default to ProductCarouselSection for other types (best_sellers, new_launches, power_care_duos, custom)
        const sectionSlug = section.section_type && section.section_type !== 'custom'
          ? section.section_type
          : section.id;
        const viewAllUrl = (section.cta_link && section.cta_link !== '/shop' && section.cta_link !== '/shop/')
          ? section.cta_link
          : `/shop?section=${sectionSlug}`;

        const carousel = (
          <ProductCarouselSection
            key={section.id}
            title={section.title}
            subtitle={section.subtitle || ''}
            products={section.products.map(toSectionProduct)}
            background={section.background_color || DEFAULT_BACKGROUNDS[index % DEFAULT_BACKGROUNDS.length]}
            viewAllHref={viewAllUrl}
          />
        );

        if (isPowerCareDuo) {
          return (
            <Fragment key={section.id}>
              <AdBannerGrid banners={promoBanners} ads={customAds} />
              {carousel}
            </Fragment>
          );
        }

        return carousel;
      })}

      {/* Fallback if neither power_care_duos nor brands_that_lead are in active sections */}
      {!hasPowerCareDuo && !activeSections.some(s => s.section_type === 'brands_that_lead') && (
        <AdBannerGrid banners={promoBanners} ads={customAds} />
      )}
    </>
  );
}



  