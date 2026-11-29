'use client';

import React, { useMemo, useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Star, ArrowLeft, Filter, Check } from 'lucide-react';
import { useCart } from '@/lib/CartContext';
import { getProductCards, getHomepageSections } from '@/lib/db/queries';
import type { ProductCard as DbProductCard, HomepageSectionData } from '@/lib/db/queries';
import type { SectionProduct } from '@/data/homeSections';
import ProductCard from '@/components/ProductCard';

/* ─── Extended product with filterable tags ─── */
interface TaggedProduct extends SectionProduct {
    brand: string;
    productType: string;
    categoryName?: string | null;
    concerns: string[];
}

/** Convert a Supabase ProductCard into a TaggedProduct */
function supabaseToTagged(p: DbProductCard): TaggedProduct {
    const badges = p.badges as { badge: string; label: string | null; color: string | null }[] | null;
    const primaryBadge = badges?.find((b) => b.label) || badges?.[0];
    const badgeText = primaryBadge ? (primaryBadge.label || primaryBadge.badge).replace(/_/g, ' ').toUpperCase() : undefined;
    const formatReviewCount = (count: number) => count >= 1000 ? `${(count / 1000).toFixed(1)}K` : String(count);

    const subtitle = (p.subtitle || p.short_description || '') as string;

    return {
        id: p.id,
        slug: p.slug,
        image: p.primary_image_url || '/no-image.svg',
        title: p.name,
        subtitle,
        description: subtitle,
        price: Math.ceil(Number(p.base_price)),
        originalPrice: p.compare_at_price ? Math.ceil(Number(p.compare_at_price)) : undefined,
        discountPercent: p.discount_percent ? Number(p.discount_percent) : undefined,
        rating: Number(p.rating_avg),
        reviewCount: formatReviewCount(Number(p.review_count) || 0),
        badge: badgeText,
        badgeColor: primaryBadge?.color || undefined,
        brand: p.brand_slug || '',
        productType: p.category_slug || 'other',
        categoryName: p.category_name || null,
        concerns: p.concerns || [],
        inStock: p.in_stock !== undefined ? p.in_stock : true,
        stockQuantity: p.stock_quantity !== undefined ? Number(p.stock_quantity) : undefined,
        sizes: p.sizes || null,
        couponCode: p.coupon_code || undefined,
        couponPrice: p.coupon_price ? Math.ceil(Number(p.coupon_price)) : undefined,
    };
}

/* ─── Category config (labels only, products fetched from DB) ─── */
const categoryLabels: Record<string, { label: string; subtitle: string }> = {
    'best-sellers': {
        label: 'Best Sellers Across Brands',
        subtitle: 'The most-loved essentials, all in one place',
    },
    'best_sellers': {
        label: 'Best Sellers Across Brands',
        subtitle: 'The most-loved essentials, all in one place',
    },
    'power-care-duos': {
        label: 'Power Care Duos',
        subtitle: 'Essentials that work from root to glow',
    },
    'power_care_duos': {
        label: 'Power Care Duos',
        subtitle: 'Essentials that work from root to glow',
    },
    'new-launches': {
        label: 'New Launches',
        subtitle: 'New formulas to love every day',
    },
    'new_launches': {
        label: 'New Launches',
        subtitle: 'New formulas to love every day',
    },
};

/* ─── Label maps for display ─── */
const brandLabels: Record<string, string> = {
    'bare-anatomy': 'Bare Anatomy',
    'chemist-at-play': 'Chemist at Play',
    'sun-scoop': 'Sun Scoop',
};

const concernLabels: Record<string, string> = {
    'hair-fall': 'Hair Fall',
    'dandruff': 'Dandruff',
    'acne': 'Acne & Pimples',
    'dark-spots': 'Dark Spots',
    'sun-protection': 'Sun Protection',
    'anti-aging': 'Anti Aging',
};

const typeLabels: Record<string, string> = {
    'hair-care': 'Hair Care',
    'face-care': 'Face Care',
    'skin-care': 'Skin Care',
    'body-care': 'Body Care',
    'sun-care': 'Sun Care',
    'shampoo': 'Shampoo',
    'conditioner': 'Conditioner',
    'hair-oil': 'Hair Oil',
    'hair-serum': 'Hair Serum',
    'hair-mask': 'Hair Mask',
    'face-wash': 'Face Wash',
    'moisturizer': 'Moisturizer',
    'serum': 'Serum',
    'toner': 'Toner',
    'face-mask': 'Face Mask',
    'body-wash': 'Body Wash',
    'sunscreen': 'Sunscreen',
    'after-sun': 'After Sun',
    'spf-moisturizer': 'SPF Moisturizer',
    'lip-spf': 'Lip SPF',
    'roll-on': 'Roll On',
};

const sortLabels: Record<string, string> = {
    'new': 'New Arrivals',
    'newest': 'New Arrivals',
    'top-rated': 'Top Rated',
    'popular': 'Most Popular',
    'trending': 'Trending Now',
    'staff-picks': 'Staff Picks',
};

const hairCareTypes = ['shampoo', 'conditioner', 'hair-oil', 'hair-serum', 'hair-mask'];
const skinCareTypes = ['face-wash', 'moisturizer', 'serum', 'toner', 'face-mask'];
const bodyCareTypes = ['body-wash', 'roll-on'];
const sunCareTypes = ['sunscreen', 'after-sun', 'spf-moisturizer', 'lip-spf'];

/* ─── Helper: filter + sort ─── */
function resolveProducts(
    allProducts: TaggedProduct[],
    params: {
        section?: string;
        category?: string;
        brand?: string;
        concern?: string;
        type?: string;
        sort?: string;
        deal?: string;
        q?: string;
    },
    sections: HomepageSectionData[] = []
): { label: string; subtitle: string; products: TaggedProduct[]; activeFilter: string } {
    const { section, category, brand, concern, type, sort, deal, q } = params;

    const targetSectionKey = (section || category || '').trim();
    const normalizedTarget = targetSectionKey.toLowerCase().replace(/_/g, '-');

    let products = [...allProducts];
    let label = 'All Products';
    let subtitle = 'Browse our complete collection';
    let activeFilter = '';

    // ── 1. Section / Category Filtering ──
    if (targetSectionKey) {
        // Find matching section in database
        const matchedSection = sections.find((s) => {
            if (s.id === targetSectionKey) return true;
            const sType = (s.section_type || '').toLowerCase().replace(/_/g, '-');
            if (sType === normalizedTarget) return true;
            const sTitleSlug = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            if (sTitleSlug === normalizedTarget) return true;
            return false;
        });

        if (matchedSection) {
            label = matchedSection.title;
            subtitle = matchedSection.subtitle || categoryLabels[normalizedTarget]?.subtitle || 'Curated essentials for you';
            activeFilter = matchedSection.title;

            if (matchedSection.products && matchedSection.products.length > 0) {
                const allProductsMap = new Map(allProducts.map((p) => [String(p.id), p]));
                products = matchedSection.products
                    .map((sp) => allProductsMap.get(String(sp.id)) || supabaseToTagged(sp))
                    .filter(Boolean);
            } else {
                products = allProducts.filter((p) => {
                    const badge = (p.badge || '').toLowerCase();
                    if (normalizedTarget === 'best-sellers') return badge.includes('best seller') || badge.includes('bestseller');
                    if (normalizedTarget === 'new-launches') return badge.includes('new launch') || badge.includes('new');
                    if (normalizedTarget === 'power-care-duos') return p.title.toLowerCase().includes('duo');
                    return false;
                });
            }
        } else {
            // Fallback if section wasn't in DB or sections still loading
            if (categoryLabels[normalizedTarget]) {
                label = categoryLabels[normalizedTarget].label;
                subtitle = categoryLabels[normalizedTarget].subtitle;
                activeFilter = label;
            }

            if (normalizedTarget === 'best-sellers') {
                products = allProducts.filter((p) => (p.badge || '').toLowerCase().includes('best seller'));
            } else if (normalizedTarget === 'new-launches') {
                products = allProducts.filter((p) => (p.badge || '').toLowerCase().includes('new launch'));
            } else if (normalizedTarget === 'power-care-duos') {
                products = allProducts.filter((p) => p.title.toLowerCase().includes('duo'));
            } else {
                // Category slug/name filtering (from PDP breadcrumbs, AdBannerGrid, sitemap, etc.)
                if (normalizedTarget === 'hair-care') {
                    products = allProducts.filter((p) => hairCareTypes.includes(p.productType) || p.productType === 'hair-care');
                } else if (normalizedTarget === 'skin-care' || normalizedTarget === 'face-care') {
                    products = allProducts.filter((p) => skinCareTypes.includes(p.productType) || p.productType === 'skin-care' || p.productType === 'face-care');
                } else if (normalizedTarget === 'body-care') {
                    products = allProducts.filter((p) => bodyCareTypes.includes(p.productType) || p.productType === 'body-care');
                } else if (normalizedTarget === 'sun-care') {
                    products = allProducts.filter((p) => sunCareTypes.includes(p.productType) || p.productType === 'sun-care');
                } else {
                    const lowerRaw = targetSectionKey.toLowerCase();
                    products = allProducts.filter((p) => {
                        const slug = (p.productType || '').toLowerCase();
                        const catName = (p.categoryName || '').toLowerCase();
                        return slug === normalizedTarget || slug === lowerRaw || catName === lowerRaw;
                    });
                }

                const matchedSample = products[0];
                const friendlyLabel =
                    typeLabels[normalizedTarget] ||
                    matchedSample?.categoryName ||
                    targetSectionKey
                        .replace(/[-_]+/g, ' ')
                        .replace(/\b\w/g, (ch) => ch.toUpperCase());
                label = friendlyLabel;
                subtitle = `Browse our ${friendlyLabel.toLowerCase()} collection`;
                activeFilter = friendlyLabel;
            }
        }
    }

    // Brand filter
    if (brand) {
        products = products.filter((p) => p.brand === brand);
        label = brandLabels[brand] || brand;
        subtitle = `Explore products from ${label}`;
        activeFilter = label;
    }

    // Concern filter
    if (concern) {
        products = products.filter((p) => p.concerns.includes(concern));
        label = concernLabels[concern] || concern;
        subtitle = `Products that target ${label.toLowerCase()}`;
        activeFilter = label;
    }

    // Type filter (specific type or broad category)
    if (type) {
        if (type === 'hair-care') {
            products = products.filter((p) => hairCareTypes.includes(p.productType) || p.productType === 'hair-care');
            label = 'Hair Care';
            subtitle = 'Everything your hair needs';
        } else if (type === 'face-care' || type === 'skin-care') {
            products = products.filter(
                (p) => skinCareTypes.includes(p.productType) || p.productType === 'face-care' || p.productType === 'skin-care'
            );
            label = type === 'face-care' ? 'Face Care' : 'Skin Care';
            subtitle = 'Glow from within';
        } else if (type === 'body-care') {
            products = products.filter((p) => bodyCareTypes.includes(p.productType) || p.productType === 'body-care');
            label = 'Body Care';
            subtitle = 'Nourishing care from head to toe';
        } else if (type === 'sun-care') {
            products = products.filter((p) => sunCareTypes.includes(p.productType) || p.productType === 'sun-care');
            label = 'Sun Care';
            subtitle = 'Shield your skin every day';
        } else {
            products = products.filter((p) => p.productType === type);
            label = typeLabels[type] || type;
            subtitle = `Shop ${label} products`;
        }
        activeFilter = label;
    }

    // Deal / Offers filter
    if (deal) {
        products = products.filter(
            (p) =>
                (p.discountPercent && p.discountPercent > 0) ||
                (p.originalPrice && p.originalPrice > p.price) ||
                Boolean(p.couponCode)
        );
        label = 'Special Offers';
        subtitle = 'Exclusive deals and limited-time savings';
        activeFilter = label;
    }

    // Search query filter
    if (q) {
        const lowerQ = q.toLowerCase().trim();
        products = products.filter((p) => {
            const haystack = [
                p.title,
                p.subtitle,
                p.description,
                p.brand,
                p.productType,
                typeLabels[p.productType] || '',
                ...(p.concerns || []),
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(lowerQ);
        });
        label = `Search: "${q}"`;
        subtitle = `Showing results for "${q}"`;
        activeFilter = `"${q}"`;
    }

    // Sort
    if (sort) {
        label = sortLabels[sort] || 'All Products';
        subtitle = `Curated selection — ${label.toLowerCase()}`;
        activeFilter = label;
        switch (sort) {
            case 'new':
            case 'newest':
                products.sort((a, b) => {
                    const aNew = (a.badge || '').toLowerCase().includes('new') ? 1 : 0;
                    const bNew = (b.badge || '').toLowerCase().includes('new') ? 1 : 0;
                    return bNew - aNew;
                });
                break;
            case 'top-rated':
                products.sort((a, b) => b.rating - a.rating);
                break;
            case 'popular':
                products.sort((a, b) => {
                    const parseCount = (rc: string) => {
                        const n = parseFloat(rc.replace(/[kK]/g, ''));
                        return rc.toLowerCase().includes('k') ? n * 1000 : n;
                    };
                    return parseCount(b.reviewCount) - parseCount(a.reviewCount);
                });
                break;
            case 'trending':
                products.sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
                break;
            case 'staff-picks':
                // Show products with badges first
                products.sort((a, b) => (b.badge ? 1 : 0) - (a.badge ? 1 : 0));
                break;
            default:
                break;
        }
    }

    return { label, subtitle, products, activeFilter };
}

/* ─── Quick filter pills data ─── */
function getQuickFilters(params: {
    brand?: string;
    concern?: string;
    type?: string;
    sort?: string;
}): { label: string; href: string; active: boolean }[] {
    const filters: { label: string; href: string; active: boolean }[] = [];

    // If viewing a broad type, show sub-type pills
    if (params.type === 'hair-care') {
        hairCareTypes.forEach((t) =>
            filters.push({ label: typeLabels[t], href: `/shop?type=${t}`, active: false })
        );
    } else if (params.type === 'skin-care' || params.type === 'face-care') {
        skinCareTypes.forEach((t) =>
            filters.push({ label: typeLabels[t], href: `/shop?type=${t}`, active: false })
        );
    } else if (params.type === 'body-care') {
        bodyCareTypes.forEach((t) =>
            filters.push({ label: typeLabels[t], href: `/shop?type=${t}`, active: false })
        );
    } else if (params.type === 'sun-care') {
        sunCareTypes.forEach((t) =>
            filters.push({ label: typeLabels[t], href: `/shop?type=${t}`, active: false })
        );
    }

    // If viewing a specific sub-type, highlight it and show siblings
    if (params.type && !['hair-care', 'face-care', 'skin-care', 'body-care', 'sun-care'].includes(params.type)) {
        let siblings: string[] = [];
        let parent = '';
        if (hairCareTypes.includes(params.type)) { siblings = hairCareTypes; parent = 'hair-care'; }
        if (skinCareTypes.includes(params.type)) { siblings = skinCareTypes; parent = 'face-care'; }
        if (bodyCareTypes.includes(params.type)) { siblings = bodyCareTypes; parent = 'body-care'; }
        if (sunCareTypes.includes(params.type)) { siblings = sunCareTypes; parent = 'sun-care'; }
        if (siblings.length > 0) {
            return [
                { label: `All ${typeLabels[parent]}`, href: `/shop?type=${parent}`, active: false },
                ...siblings.map((t) => ({
                    label: typeLabels[t],
                    href: `/shop?type=${t}`,
                    active: t === params.type,
                })),
            ];
        }
    }

    return filters;
}

/* ═══════════════════════════════════════════════════════
   SHOP PAGE
   ═══════════════════════════════════════════════════════ */

export default function ShopPage() {
    return (
        <Suspense fallback={<div style={{ minHeight: '100vh', background: '#fafafa' }} />}>
            <ShopContent />
        </Suspense>
    );
}

function ShopContent() {
    const searchParams = useSearchParams();
    const section = searchParams.get('section') || '';
    const category = searchParams.get('category') || '';
    const brand = searchParams.get('brand') || '';
    const concern = searchParams.get('concern') || '';
    const type = searchParams.get('type') || '';
    const sort = searchParams.get('sort') || '';
    const deal = searchParams.get('deal') || searchParams.get('sale') || '';
    const q = (searchParams.get('q') || searchParams.get('search') || '').trim();
    const { addToCart } = useCart();

    const [allProducts, setAllProducts] = useState<TaggedProduct[]>([]);
    const [sections, setSections] = useState<HomepageSectionData[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // Fetch products and homepage sections on mount
    useEffect(() => {
        setIsLoading(true);
        Promise.all([
            getProductCards().catch(() => []),
            getHomepageSections().catch(() => []),
        ]).then(([prodData, secData]) => {
            setAllProducts(prodData.map(supabaseToTagged));
            setSections(secData);
            setIsLoading(false);
        }).catch(() => {
            setIsLoading(false);
        });
    }, []);

    const filterParams = useMemo(
        () => ({
            section: section || undefined,
            category: category || undefined,
            brand: brand || undefined,
            concern: concern || undefined,
            type: type || undefined,
            sort: sort || undefined,
            deal: deal || undefined,
            q: q || undefined,
        }),
        [section, category, brand, concern, type, sort, deal, q]
    );

    const { label, subtitle, products, activeFilter } = useMemo(
        () => resolveProducts(allProducts, filterParams, sections),
        [allProducts, filterParams, sections]
    );

    const quickFilters = useMemo(() => getQuickFilters(filterParams), [filterParams]);

    const activeSectionKey = (section || category || '').toLowerCase().replace(/_/g, '-');
    const hasActiveFilter = !!(activeSectionKey || brand || concern || type || sort || deal || q);

    const categoryPills = useMemo(() => {
        const productSections = sections.filter(
            (s) => s.products && s.products.length > 0 && !['hero_carousel', 'brands_that_lead', 'visible_change'].includes(s.section_type)
        );

        if (productSections.length > 0) {
            return productSections.map((s) => {
                const normType = (s.section_type || '').toLowerCase().replace(/_/g, '-');
                const normTitle = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                const isActive = Boolean(
                    activeSectionKey &&
                    (activeSectionKey === s.id ||
                     activeSectionKey === normType ||
                     activeSectionKey === normTitle)
                );
                const querySlug = s.section_type && s.section_type !== 'custom' ? s.section_type : s.id;
                return {
                    key: s.id,
                    href: `/shop?section=${querySlug}`,
                    label: s.title,
                    active: isActive,
                };
            });
        }

        const defaultKeys = ['best-sellers', 'power-care-duos', 'new-launches'];
        return defaultKeys.map((key) => ({
            key,
            href: `/shop?section=${key.replace(/-/g, '_')}`,
            label: categoryLabels[key]?.label || key,
            active: activeSectionKey === key,
        }));
    }, [sections, activeSectionKey]);

    return (
        <div style={{ minHeight: '100vh', background: '#fafafa' }}>
            {/* ── Page Header ── */}
            <div
                className="shop-header"
                style={{
                    background: 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)',
                    padding: '48px 0 40px',
                }}
            >
                <div
                    className="shop-header-inner"
                    style={{
                        maxWidth: '1400px',
                        margin: '0 auto',
                        padding: '0 48px',
                    }}
                >
                    <Link
                        href="/"
                        className="shop-back-home"
                        aria-label="Back to Home"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontFamily: "'Inter', sans-serif",
                            fontSize: '13px',
                            textDecoration: 'none',
                            marginBottom: '16px',
                            transition: 'color 0.2s, opacity 0.2s',
                        }}
                    >
                        <ArrowLeft size={16} />
                        Back to Home
                    </Link>

                    <h1
                        className="shop-header-title"
                        style={{
                            fontFamily: "'Outfit', sans-serif",
                            fontSize: '36px',
                            fontWeight: 700,
                            color: '#ffffff',
                            marginBottom: '8px',
                            lineHeight: 1.2,
                        }}
                    >
                        {label}
                    </h1>
                    <p
                        className="shop-header-subtitle"
                        style={{
                            fontFamily: "'Inter', sans-serif",
                            fontSize: '16px',
                            color: '#999',
                            fontWeight: 400,
                        }}
                    >
                        {subtitle}
                    </p>
                </div>
            </div>

            {/* ── Category / Quick Filters ── */}
            <div
                className="shop-filters-container"
                style={{
                    maxWidth: '1400px',
                    margin: '0 auto',
                    padding: '24px 48px 0',
                }}
            >
                <div
                    className="shop-filters-row"
                    style={{
                        display: 'flex',
                        gap: '10px',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                    }}
                >
                    {/* Show "All Products" pill always */}
                    <Link
                        href="/shop"
                        className="shop-filter-pill"
                        aria-current={!hasActiveFilter ? 'page' : undefined}
                        style={{
                            fontFamily: "'Inter', sans-serif",
                            fontSize: '13px',
                            fontWeight: 600,
                            padding: '8px 20px',
                            borderRadius: '20px',
                            border: '1px solid',
                            borderColor: !hasActiveFilter ? '#1a1a1a' : '#e0e0e0',
                            background: !hasActiveFilter ? '#1a1a1a' : '#ffffff',
                            color: !hasActiveFilter ? '#ffffff' : '#555',
                            textDecoration: 'none',
                            transition: 'all 0.2s ease',
                            cursor: 'pointer',
                        }}
                    >
                        All Products
                    </Link>

                    {/* Show category pills if no specific filter is active */}
                    {!brand && !concern && !type && !sort &&
                        categoryPills.map((pill) => (
                            <Link
                                key={pill.key}
                                href={pill.href}
                                className="shop-filter-pill"
                                aria-current={pill.active ? 'page' : undefined}
                                style={{
                                    fontFamily: "'Inter', sans-serif",
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    padding: '8px 20px',
                                    borderRadius: '20px',
                                    border: '1px solid',
                                    borderColor: pill.active ? '#1a1a1a' : '#e0e0e0',
                                    background: pill.active ? '#1a1a1a' : '#ffffff',
                                    color: pill.active ? '#ffffff' : '#555',
                                    textDecoration: 'none',
                                    transition: 'all 0.2s ease',
                                    cursor: 'pointer',
                                }}
                            >
                                {pill.label}
                            </Link>
                        ))}

                    {/* Quick sub-filters */}
                    {quickFilters.length > 0 && (
                        <>
                            <span
                                style={{
                                    width: '1px',
                                    height: '20px',
                                    background: '#ddd',
                                    margin: '0 4px',
                                }}
                            />
                            {quickFilters.map((f) => (
                                <Link
                                    key={f.href}
                                    href={f.href}
                                    className="shop-filter-pill"
                                    aria-current={f.active ? 'page' : undefined}
                                    style={{
                                        fontFamily: "'Inter', sans-serif",
                                        fontSize: '13px',
                                        fontWeight: 600,
                                        padding: '8px 20px',
                                        borderRadius: '20px',
                                        border: '1px solid',
                                        borderColor: f.active ? '#1a1a1a' : '#e0e0e0',
                                        background: f.active ? '#1a1a1a' : '#ffffff',
                                        color: f.active ? '#ffffff' : '#555',
                                        textDecoration: 'none',
                                        transition: 'all 0.2s ease',
                                        cursor: 'pointer',
                                    }}
                                >
                                    {f.label}
                                </Link>
                            ))}
                        </>
                    )}

                    {/* Active filter badge */}
                    {activeFilter && (
                        <div
                            className="shop-active-filter-badge"
                            style={{
                                marginLeft: 'auto',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontFamily: "'Inter', sans-serif",
                                fontSize: '12px',
                                color: '#888',
                            }}
                        >
                            <Filter size={14} aria-hidden="true" />
                            <span>
                                Filtered: <strong style={{ color: '#333' }}>{activeFilter}</strong>
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Product Count ── */}
            <div
                className="shop-count-container"
                style={{
                    maxWidth: '1400px',
                    margin: '0 auto',
                    padding: '20px 48px 0',
                }}
            >
                <p
                    style={{
                        fontFamily: "'Inter', sans-serif",
                        fontSize: '14px',
                        color: '#888',
                    }}
                >
                    Showing {products.length} product{products.length !== 1 ? 's' : ''}
                </p>
            </div>

            {/* ── Product Grid ── */}
            <div
                className="shop-grid-container"
                style={{
                    maxWidth: '1400px',
                    margin: '0 auto',
                    padding: '20px 48px 64px',
                }}
            >
                {isLoading ? (
                    <div
                        className="products-grid"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, 1fr)',
                            gap: '20px',
                        }}
                    >
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div
                                key={i}
                                style={{
                                    height: '532px',
                                    background: '#ffffff',
                                    borderRadius: '12px',
                                    border: '1px solid #f0f0f0',
                                    padding: '14px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '12px',
                                    cursor: 'default',
                                }}
                            >
                                {/* Image Area Skeleton */}
                                <div
                                    className="shimmer"
                                    style={{
                                        width: '100%',
                                        height: '50%',
                                        borderRadius: '8px',
                                        background: '#f5f5f0',
                                    }}
                                />
                                {/* Rating Row Skeleton */}
                                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                                    <div className="shimmer" style={{ width: '40px', height: '18px', borderRadius: '4px' }} />
                                    <div className="shimmer" style={{ width: '80px', height: '18px', borderRadius: '4px' }} />
                                </div>
                                {/* Title Skeleton */}
                                <div className="shimmer" style={{ width: '90%', height: '20px', borderRadius: '4px' }} />
                                <div className="shimmer" style={{ width: '65%', height: '20px', borderRadius: '4px' }} />

                                <div style={{ flex: 1 }} />

                                {/* Price Skeleton */}
                                <div className="shimmer" style={{ width: '80px', height: '24px', borderRadius: '4px' }} />

                                {/* Button Skeleton */}
                                <div
                                    className="shimmer"
                                    style={{
                                        width: '100%',
                                        height: '40px',
                                        borderRadius: '8px',
                                        marginTop: '8px',
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                ) : products.length === 0 ? (
                    <div
                        style={{
                            textAlign: 'center',
                            padding: '80px 20px',
                        }}
                    >
                        <Filter size={48} color="#ddd" style={{ marginBottom: '16px' }} />
                        <h2
                            style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '24px',
                                fontWeight: 600,
                                color: '#333',
                                marginBottom: '8px',
                            }}
                        >
                            No products found
                        </h2>
                        <p
                            style={{
                                fontFamily: "'Inter', sans-serif",
                                fontSize: '15px',
                                color: '#999',
                                marginBottom: '24px',
                            }}
                        >
                            Try a different filter or browse all products
                        </p>
                        <Link
                            href="/shop"
                            style={{
                                fontFamily: "'Inter', sans-serif",
                                fontSize: '14px',
                                fontWeight: 600,
                                color: '#ffffff',
                                background: '#1a1a1a',
                                padding: '12px 28px',
                                borderRadius: '24px',
                                textDecoration: 'none',
                                transition: 'background 0.2s ease',
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.background = '#333';
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.background = '#1a1a1a';
                            }}
                        >
                            View All Products
                        </Link>
                    </div>
                ) : (
                    <div
                        className="products-grid"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, 1fr)',
                            gap: '20px',
                        }}
                    >
                        {products.map((product, index) => (
                            <ProductCard
                                key={`${product.id}-${index}`}
                                product={product}
                                index={index}
                                isCarousel={false}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
