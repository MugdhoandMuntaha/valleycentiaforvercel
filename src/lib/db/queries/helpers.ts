import mongoose from 'mongoose';
import Product from '../../models/Product.ts';
import ProductCoupon from '../../models/ProductCoupon.ts';
import type { ProductCard } from './types.ts';

// ============================================================================
// SHARED HELPERS — centralized product card mapping & price calculation
// ============================================================================

/**
 * Calculate the base price from product sizes, falling back to basePrice.
 * Centralizes the size-aware pricing logic used by toProductCard & getVisibleChanges.
 */
export function calculateProductPricing(
    product: Record<string, unknown>,
): { basePrice: number; compareAtPrice: number | null; activeSizes: Record<string, any>[] } {
    const sizes = (product.sizes as Array<Record<string, any>>) || [];
    const activeSizes = sizes.filter(s => s && s.isActive !== false);
    const defaultSize = activeSizes.find(s => s.isDefault) || activeSizes[0];

    const basePrice = defaultSize ? (defaultSize.price as number) : (product.basePrice as number);
    const discountPercent = (product.discountPercent as number) || 0;
    const compareAtPrice = defaultSize
        ? (discountPercent > 0 ? Math.ceil(basePrice / (1 - discountPercent / 100)) : basePrice)
        : ((product.compareAtPrice as number) || null);

    return { basePrice, compareAtPrice, activeSizes };
}

/**
 * Canonical product subtitle selector.
 * Resolves the product's subtitle as the single source of truth everywhere.
 * Never falls back to the long description. If empty, returns null.
 */
export function getProductSubtitle(p: Record<string, unknown> | null | undefined): string | null {
    if (!p) return null;
    const sub = typeof p.subtitle === 'string' ? p.subtitle.trim() : '';
    if (sub) return sub;
    const shortDesc = typeof p.shortDescription === 'string' ? p.shortDescription.trim()
        : (typeof p.short_description === 'string' ? p.short_description.trim() : '');
    if (shortDesc) return shortDesc;
    return null;
}

/**
 * Map a raw Mongoose product document to a ProductCard DTO.
 */
export function toProductCard(
    p: Record<string, unknown>,
    brand?: Record<string, unknown> | null,
    category?: Record<string, unknown> | null,
): ProductCard {
    const badges = (p.badges as Array<Record<string, unknown>>) || [];
    const images = (p.images as Array<Record<string, unknown>>) || [];
    const primaryImage = images.find(i => i.isPrimary) || images[0];

    const { basePrice, compareAtPrice, activeSizes } = calculateProductPricing(p);

    const totalVariantStock = activeSizes.length > 0
        ? activeSizes.reduce((sum, s) => sum + (Number(s.stockQuantity) || 0), 0)
        : (p.stockQuantity !== undefined ? Number(p.stockQuantity) : 0);
    const isInStock = (p.inStock as boolean) && totalVariantStock > 0;

    const canonicalSubtitle = getProductSubtitle(p);

    return {
        id: String(p._id),
        slug: p.slug as string,
        name: p.name as string,
        subtitle: canonicalSubtitle,
        short_description: canonicalSubtitle,
        base_price: basePrice,
        compare_at_price: compareAtPrice,
        discount_percent: (p.discountPercent as number) || 0,
        rating_avg: (p.ratingAvg as number) || 0,
        review_count: (p.reviewCount as number) || 0,
        in_stock: isInStock,
        stock_quantity: totalVariantStock,
        is_featured: p.isFeatured as boolean,
        concerns: (p.concerns as string[]) || null,
        tags: (p.tags as string[]) || null,
        brand_name: brand ? (brand.name as string) : null,
        brand_slug: brand ? (brand.slug as string) : null,
        category_name: category ? (category.name as string) : null,
        category_slug: category ? (category.slug as string) : null,
        primary_image_url: primaryImage ? (primaryImage.url as string) : null,
        badges: badges.length > 0
            ? badges.map(b => ({ badge: b.badge as string, label: (b.customLabel as string) || null, color: (b.badgeColor as string) || null }))
            : null,
        sizes: activeSizes.length > 0 ? activeSizes.map(s => {
            const sId = String(s._id);
            const sImages = images.filter(img => img.variantId && String(img.variantId) === sId);
            const primaryImg = sImages.find(img => img.isPrimary) || sImages[0];
            return {
                id: sId,
                label: (s.label && String(s.label).trim()) ? String(s.label).trim() : ((s.mlValue as string) || 'Size'),
                ml: (s.mlValue as string) || null,
                price: s.price as number,
                is_default: s.isDefault as boolean,
                stockQuantity: s.stockQuantity !== undefined ? (s.stockQuantity as number) : 0,
                primaryImageUrl: primaryImg ? (primaryImg.url as string) : null,
                imageIds: sImages.map(img => String(img._id)),
            };
        }) : null,
    };
}

/**
 * Verify that a populated Coupon document is currently active, within its date window, and under its usage limit.
 */
export function isCouponCurrentlyValid(
    couponDoc: Record<string, unknown> | null | undefined,
    now: Date = new Date()
): boolean {
    if (!couponDoc) return false;
    if (couponDoc.isActive === false) return false;
    if (couponDoc.startsAt && new Date(couponDoc.startsAt as string | Date) > now) return false;
    if (couponDoc.expiresAt && new Date(couponDoc.expiresAt as string | Date) <= now) return false;
    if (
        couponDoc.usageLimit !== null &&
        couponDoc.usageLimit !== undefined &&
        (Number(couponDoc.usageCount) || 0) >= Number(couponDoc.usageLimit)
    ) {
        return false;
    }
    return true;
}

/**
 * Attach best coupon price/code to product cards.
 */
export async function attachCouponsToCards(cards: ProductCard[]): Promise<ProductCard[]> {
    if (!cards.length) return cards;
    const now = new Date();
    const productIds = cards.map(c => new mongoose.Types.ObjectId(c.id));
    const coupons = await ProductCoupon.find({ productId: { $in: productIds } })
        .populate('couponId', 'code isActive startsAt expiresAt usageLimit usageCount')
        .lean();

    const couponMap: Record<string, { price: number; code: string }> = {};
    for (const c of coupons) {
        const couponDoc = c.couponId as unknown as Record<string, unknown> | null;
        if (!isCouponCurrentlyValid(couponDoc, now)) continue;
        const pid = String(c.productId);
        const code = (couponDoc?.code as string) || '';
        const candidatePrice = c.couponPrice ?? Infinity;
        const existingPrice = couponMap[pid] ? couponMap[pid].price : Infinity;
        if (!couponMap[pid] || candidatePrice < existingPrice) {
            couponMap[pid] = { price: c.couponPrice || 0, code };
        }
    }

    return cards.map(c => ({
        ...c,
        coupon_price: couponMap[c.id]?.price || null,
        coupon_code: couponMap[c.id]?.code || null,
    }));
}

/**
 * Map an array of populated product docs to ProductCard[], then attach coupons.
 */
export function mapProductsToCards(products: Record<string, unknown>[]): ProductCard[] {
    return products.map(p => {
        const brand = p.brandId as Record<string, unknown> | null;
        const category = p.categoryId as Record<string, unknown> | null;
        return toProductCard(p as unknown as Record<string, unknown>, brand, category);
    });
}

/**
 * Recalculate and persist rating_avg and review_count for a product
 * after review changes.
 */
export async function recalculateProductRating(productId: string): Promise<void> {
    const Review = (await import('@/lib/models/Review')).default;
    const approvedReviews = await Review.find({
        productId,
        isApproved: true,
        isDeleted: { $ne: true },
        status: { $ne: 'deleted' },
    }).lean();
    const reviewCount = approvedReviews.length;
    const totalRating = approvedReviews.reduce((sum, r) => sum + r.rating, 0);
    const ratingAvg = reviewCount > 0 ? Math.round((totalRating / reviewCount) * 10) / 10 : 0;

    await Product.findByIdAndUpdate(productId, { reviewCount, ratingAvg });

    try {
        const { revalidateTag } = await import('next/cache');
        const revalidateTagFn = revalidateTag as unknown as (tag: string, profile?: string | { expire?: number }) => void;
        const prod = await Product.findById(productId).select('slug').lean();
        revalidateTagFn('products', { expire: 0 });
        revalidateTagFn('sections', { expire: 0 });
        if (prod?.slug) {
            revalidateTagFn(`product:${prod.slug}`, { expire: 0 });
        }
    } catch {}
}

/**
 * Resolve coupons for an array of product IDs and return a map.
 */
export async function resolveCouponMap(
    productIds: unknown[],
): Promise<Record<string, { price: number; code: string }>> {
    const now = new Date();
    const coupons = await ProductCoupon.find({ productId: { $in: productIds } })
        .populate('couponId', 'code isActive startsAt expiresAt usageLimit usageCount')
        .lean();

    const couponMap: Record<string, { price: number; code: string }> = {};
    for (const c of coupons) {
        const couponDoc = c.couponId as unknown as Record<string, unknown> | null;
        if (!isCouponCurrentlyValid(couponDoc, now)) continue;
        const pid = String(c.productId);
        const code = (couponDoc?.code as string) || '';
        const candidatePrice = c.couponPrice ?? Infinity;
        const existingPrice = couponMap[pid] ? couponMap[pid].price : Infinity;
        if (!couponMap[pid] || candidatePrice < existingPrice) {
            couponMap[pid] = { price: c.couponPrice || 0, code };
        }
    }
    return couponMap;
}
