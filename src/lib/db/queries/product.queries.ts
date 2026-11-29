"use server";

import connectToDatabase from '@/lib/mongodb';
import Product from '@/lib/models/Product';
import Brand from '@/lib/models/Brand';
import Category from '@/lib/models/Category';
import ProductCoupon from '@/lib/models/ProductCoupon';
import { safeCache } from '@/lib/cache';
import { toProductCard, attachCouponsToCards, mapProductsToCards, getProductSubtitle, isCouponCurrentlyValid } from './helpers';
import type { ProductCard, ProductDetail, ProductFilters, AISearchParams, SearchCatalogProduct } from './types';

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ============================================================================
// PRODUCT CARDS (shop page)
// ============================================================================

async function fetchProductCards(filters?: ProductFilters): Promise<ProductCard[]> {
    await connectToDatabase();

    const query: Record<string, unknown> = { isActive: true, isDeleted: { $ne: true } };

    if (filters?.brand) {
        const brand = await Brand.findOne({ slug: filters.brand }).lean();
        if (brand) query.brandId = brand._id;
        else return [];
    }

    if (filters?.category || filters?.type) {
        const slug = filters.category || filters.type;
        const cat = await Category.findOne({ slug }).lean();
        if (cat) query.categoryId = cat._id;
        else return [];
    }

    if (filters?.concern) {
        query.concerns = filters.concern;
    }

    if (filters?.search) {
        query.name = { $regex: escapeRegex(filters.search), $options: 'i' };
    }

    if (filters?.minPrice !== undefined || filters?.maxPrice !== undefined) {
        const priceFilter: Record<string, number> = {};
        if (filters.minPrice !== undefined) priceFilter.$gte = Number(filters.minPrice);
        if (filters.maxPrice !== undefined) priceFilter.$lte = Number(filters.maxPrice);
        query.basePrice = priceFilter;
    }

    if (filters?.inStockOnly) {
        query.inStock = true;
        query.stockQuantity = { $gt: 0 };
    }

    let sortObj: Record<string, 1 | -1> = { isFeatured: -1, ratingAvg: -1 };
    if (filters?.sort === 'price-low') sortObj = { basePrice: 1 };
    else if (filters?.sort === 'price-high') sortObj = { basePrice: -1 };
    else if (filters?.sort === 'top-rated') sortObj = { ratingAvg: -1 };
    else if (filters?.sort === 'newest') sortObj = { createdAt: -1 };

    let cursor = Product.find(query)
        .populate('brandId', 'name slug')
        .populate('categoryId', 'name slug')
        .sort(sortObj);

    if (filters?.limit) {
        const page = Math.max(1, Number(filters.page) || 1);
        const limit = Math.max(1, Number(filters.limit));
        cursor = cursor.skip((page - 1) * limit).limit(limit);
    }

    const products = await cursor.lean();

    return attachCouponsToCards(mapProductsToCards(products as unknown as Record<string, unknown>[]));
}

const cachedDefaultProductCards = safeCache(
    () => fetchProductCards(),
    // v2: card sizes now carry primaryImageUrl; bumping the key ignores entries cached before that.
    ['product-cards-default:v2'],
    { tags: ['products', 'brands', 'coupons'], revalidate: 3600 }
);

export async function getProductCards(filters?: ProductFilters): Promise<ProductCard[]> {
    if (!filters || Object.keys(filters).length === 0) {
        return cachedDefaultProductCards();
    }
    return fetchProductCards(filters);
}

// ============================================================================
// PRODUCT DETAIL (PDP)
// ============================================================================

async function fetchProductBySlug(slug: string): Promise<ProductDetail | null> {
    await connectToDatabase();

    const product = await Product.findOne({ slug, isActive: true, isDeleted: { $ne: true } })
        .populate('brandId', 'name slug')
        .populate('categoryId', 'name slug')
        .lean();

    if (!product) return null;

    const brand = product.brandId as Record<string, unknown> | null;
    const category = product.categoryId as Record<string, unknown> | null;

    // Get coupon info
    let coupon_price: number | null = null;
    let coupon_code: string | null = null;

    const now = new Date();
    const productCoupons = await ProductCoupon.find({ productId: product._id })
        .populate('couponId', 'code isActive startsAt expiresAt usageLimit usageCount')
        .lean();

    const validProductCoupons = productCoupons.filter((pc) =>
        isCouponCurrentlyValid(pc.couponId as unknown as Record<string, unknown> | null, now)
    );

    if (validProductCoupons.length > 0) {
        const best = validProductCoupons.reduce((a, b) =>
            (a.couponPrice ?? Infinity) < (b.couponPrice ?? Infinity) ? a : b
        );
        coupon_price = best.couponPrice || null;
        const couponDoc = best.couponId as unknown as Record<string, unknown> | null;
        coupon_code = couponDoc ? (couponDoc.code as string) : null;
    }

    const canonicalSubtitle = getProductSubtitle(product as unknown as Record<string, unknown>);

    return {
        id: String(product._id),
        slug: product.slug,
        name: product.name,
        subtitle: canonicalSubtitle,
        short_description: canonicalSubtitle,
        description: product.description,
        how_to_use: product.howToUse,
        ingredients: product.ingredients,
        base_price: product.basePrice,
        compare_at_price: product.compareAtPrice,
        discount_percent: product.discountPercent,
        rating_avg: product.ratingAvg,
        review_count: product.reviewCount,
        in_stock: product.inStock && (product.stockQuantity !== undefined ? product.stockQuantity > 0 : true),
        stock_quantity: product.stockQuantity,
        concerns: product.concerns?.length ? product.concerns : null,
        tags: product.tags?.length ? product.tags : null,
        brand_name: brand ? (brand.name as string) : null,
        brand_slug: brand ? (brand.slug as string) : null,
        category_name: category ? (category.name as string) : null,
        category_slug: category ? (category.slug as string) : null,
        images: (() => {
            const raw = (product.images || []).map(i => ({
                id: String(i._id),
                url: i.url,
                alt: i.altText || null,
                altText: i.altText || null,
                isPrimary: !!i.isPrimary,
                sortOrder: i.sortOrder ?? 0,
                variantId: i.variantId ? String(i.variantId) : null,
                variant_id: i.variantId ? String(i.variantId) : null,
            }));
            if (raw.length === 0) return null;
            return [...raw].sort((a, b) => {
                if (!a.variantId && b.variantId) return -1;
                if (a.variantId && !b.variantId) return 1;
                if (a.variantId !== b.variantId) return String(a.variantId).localeCompare(String(b.variantId));
                return (a.sortOrder || 0) - (b.sortOrder || 0);
            });
        })(),
        sizes: (() => {
            const activeSizes = (product.sizes || []).filter(s => s.isActive);
            if (activeSizes.length === 0) return null;
            const allImages = product.images || [];
            return activeSizes.map(s => {
                const sId = String(s._id);
                const sImages = allImages.filter(img => img.variantId && String(img.variantId) === sId);
                const primaryImg = sImages.find(img => img.isPrimary) || sImages[0];
                return {
                    id: sId,
                    label: s.label && s.label.trim() ? s.label.trim() : (s.mlValue || 'Size'),
                    ml: s.mlValue || null,
                    price: s.price,
                    is_default: s.isDefault,
                    stockQuantity: s.stockQuantity !== undefined ? s.stockQuantity : 0,
                    imageIds: sImages.map(img => String(img._id)),
                    primaryImageUrl: primaryImg ? primaryImg.url : null,
                };
            });
        })(),
        key_benefits: product.keyBenefits?.map(kb => ({
            icon: kb.iconName,
            title: kb.title,
            desc: kb.description,
        })) || null,
        highlights: product.highlights?.map(h => h.highlight) || null,
        badges: product.badges?.map(b => ({
            badge: b.badge,
            label: b.customLabel || null,
            color: b.badgeColor || null,
        })) || null,
        coupon_price,
        coupon_code,
    };
}

export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
    const cached = safeCache(
        () => fetchProductBySlug(slug),
        ['product-by-slug:v2', slug],
        { tags: ['products', 'product:' + slug], revalidate: 3600 }
    );
    return cached();
}

// ============================================================================
// RELATED PRODUCTS
// ============================================================================

export async function getRelatedProducts(slug: string, limit: number = 4): Promise<ProductCard[]> {
    await connectToDatabase();
    const products = await Product.find({ slug: { $ne: slug }, isActive: true, isDeleted: { $ne: true } })
        .populate('brandId', 'name slug')
        .populate('categoryId', 'name slug')
        .sort({ ratingAvg: -1 })
        .limit(limit)
        .lean();

    return attachCouponsToCards(mapProductsToCards(products as unknown as Record<string, unknown>[]));
}

export async function getRelatedProductsSimple(currentSlug: string, limit: number = 4): Promise<ProductCard[]> {
    return getRelatedProducts(currentSlug, limit);
}

// ============================================================================
// SEARCH PRODUCTS
// ============================================================================

export async function searchProducts(query: string, limit: number = 10): Promise<ProductCard[]> {
    if (!query.trim()) return [];
    await connectToDatabase();

    const terms = query.trim().split(/\s+/).filter(Boolean);
    const escapedTerms = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const escapedFull = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const orConditions: Record<string, unknown>[] = [
        { name: { $regex: escapedFull, $options: 'i' } },
        { shortDescription: { $regex: escapedFull, $options: 'i' } },
        { subtitle: { $regex: escapedFull, $options: 'i' } },
        { tags: { $regex: escapedFull, $options: 'i' } },
    ];

    for (const term of escapedTerms) {
        orConditions.push(
            { name: { $regex: term, $options: 'i' } },
            { shortDescription: { $regex: term, $options: 'i' } },
            { subtitle: { $regex: term, $options: 'i' } },
            { tags: { $regex: term, $options: 'i' } },
        );
    }

    const products = await Product.find({
        isActive: true,
        isDeleted: { $ne: true },
        $or: orConditions,
    })
        .populate('brandId', 'name slug')
        .populate('categoryId', 'name slug')
        .sort({ ratingAvg: -1, isFeatured: -1 })
        .limit(limit)
        .lean();

    return attachCouponsToCards(mapProductsToCards(products as unknown as Record<string, unknown>[]));
}

// ============================================================================
// AI-POWERED SEARCH
// ============================================================================

export async function aiSearchProducts(params: AISearchParams): Promise<ProductCard[]> {
    const { keywords, categories, concerns, originalQuery } = params;
    if (!keywords.length && !categories.length && !concerns.length) return [];

    await connectToDatabase();

    const orConditions: Record<string, unknown>[] = [];

    for (const kw of keywords) {
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        orConditions.push(
            { name: { $regex: escaped, $options: 'i' } },
            { shortDescription: { $regex: escaped, $options: 'i' } },
            { subtitle: { $regex: escaped, $options: 'i' } },
            { tags: { $regex: escaped, $options: 'i' } },
            { 'highlights.highlight': { $regex: escaped, $options: 'i' } },
        );
    }

    for (const concern of concerns) {
        const escaped = concern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        orConditions.push({ concerns: { $regex: escaped, $options: 'i' } });
    }

    let categoryIds: unknown[] = [];
    if (categories.length > 0) {
        const cats = await Category.find({ slug: { $in: categories }, isActive: true }).lean();
        categoryIds = cats.map(c => c._id);
        if (categoryIds.length > 0) {
            orConditions.push({ categoryId: { $in: categoryIds } });
        }
    }

    if (orConditions.length === 0) return [];

    const products = await Product.find({
        isActive: true,
        isDeleted: { $ne: true },
        $or: orConditions,
    })
        .populate('brandId', 'name slug')
        .populate('categoryId', 'name slug')
        .limit(20)
        .lean();

    // Score and rank results
    const scored = products.map(p => {
        let score = 0;
        const name = (p.name || '').toLowerCase();
        const desc = (p.shortDescription || '').toLowerCase();
        const query = originalQuery.toLowerCase();

        if (name === query) score += 100;
        else if (name.startsWith(query)) score += 80;
        else if (name.includes(query)) score += 60;
        if (desc.includes(query)) score += 30;

        for (const kw of keywords) {
            if (name.includes(kw.toLowerCase())) score += 20;
        }

        if (categoryIds.length > 0 && p.categoryId) {
            const catId = typeof p.categoryId === 'object' && p.categoryId !== null
                ? String((p.categoryId as unknown as { _id?: unknown })._id || p.categoryId)
                : String(p.categoryId);
            if (categoryIds.some(id => String(id) === catId)) score += 25;
        }

        if (p.concerns && concerns.length > 0) {
            for (const c of concerns) {
                if (p.concerns.some((pc: string) => pc.toLowerCase().includes(c.toLowerCase()))) {
                    score += 15;
                }
            }
        }

        if (p.isFeatured) score += 10;
        score += (p.ratingAvg || 0) * 2;

        return { product: p, score };
    });

    scored.sort((a, b) => b.score - a.score);

    return attachCouponsToCards(scored.map(({ product: p }) => {
        const brand = p.brandId as Record<string, unknown> | null;
        const category = p.categoryId as Record<string, unknown> | null;
        return toProductCard(p as unknown as Record<string, unknown>, brand, category);
    }));
}

// ============================================================================
// LIGHTWEIGHT SEARCH INDEX (Header instant search)
// ============================================================================

async function fetchSearchCatalogIndex(): Promise<SearchCatalogProduct[]> {
    await connectToDatabase();

    const products = await Product.find({ isActive: true, isDeleted: { $ne: true } })
        .select('name slug basePrice compareAtPrice discountPercent ratingAvg reviewCount images sizes categoryId tags concerns isFeatured inStock stockQuantity')
        .populate('categoryId', 'name')
        .sort({ isFeatured: -1, ratingAvg: -1 })
        .lean();

    return products.map((p) => {
        const sizes = (p.sizes || []).filter((s) => s && s.isActive !== false);
        const defaultSize = sizes.find((s) => s.isDefault) || sizes[0];
        const basePrice = defaultSize ? Number(defaultSize.price) : Number(p.basePrice || 0);
        const totalStock = sizes.length > 0
            ? sizes.reduce((sum, s) => sum + Math.max(0, Number(s.stockQuantity) || 0), 0)
            : Math.max(0, Number(p.stockQuantity) || 0);
        const isInStock = Boolean(p.inStock) && totalStock > 0;
        const discountPercent = Number(p.discountPercent) || 0;
        const originalPrice = defaultSize
            ? (discountPercent > 0 && discountPercent < 100
                ? Math.ceil(basePrice / (1 - discountPercent / 100))
                : 0)
            : Math.ceil(Number(p.compareAtPrice) || 0);
        const primaryImage = (p.images || []).find((i) => i.isPrimary) || (p.images || [])[0];
        const category = p.categoryId as unknown as { name?: string } | null;

        return {
            id: String(p._id),
            name: p.name,
            image: primaryImage?.url || '/no-image.svg',
            rating: Number(p.ratingAvg) || 0,
            reviewCount: Number(p.reviewCount) || 0,
            price: Math.ceil(basePrice),
            originalPrice,
            discountPercent,
            href: `/product/${p.slug}`,
            category: category?.name || '',
            tags: [...(p.tags || []), ...(p.concerns || [])],
            inStock: isInStock,
            stockQuantity: totalStock,
        };
    });
}

const cachedSearchCatalogIndex = safeCache(
    () => fetchSearchCatalogIndex(),
    ['search-catalog-index:v2'],
    { tags: ['products'], revalidate: 3600 }
);

export async function getSearchCatalogIndex(): Promise<SearchCatalogProduct[]> {
    return cachedSearchCatalogIndex();
}

// ============================================================================
// PRODUCT PAGE DATA (aggregation)
// ============================================================================

export async function getProductPageData(slug: string) {
    await connectToDatabase();
    const { getSiteSetting } = await import('./settings.queries');
    const [product, related, threshold] = await Promise.all([
        getProductBySlug(slug),
        getRelatedProducts(slug, 4),
        getSiteSetting('free_shipping_threshold'),
    ]);
    return { product, related, threshold };
}
