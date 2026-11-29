/**
 * Variant Utilities
 * Pure helper functions for size formatting, per-size image resolution, and size-aware pricing.
 * Shared across PDP, ProductCard, Quick Add modal, and Cart.
 */

export interface ProductImageLike {
    url?: string | null;
    isPrimary?: boolean | null;
    variantId?: string | null;
    sortOrder?: number | null;
}

export interface ProductLike {
    image?: string | null;
    primary_image_url?: string | null;
    images?: Array<string | ProductImageLike> | null;
    galleryImages?: Array<{ url: string; variantId?: string | null; isPrimary?: boolean | null }> | null;
}

export interface SizeLike {
    id?: string | null;
    label?: string | null;
    ml?: string | null;
    price?: number | null;
    primaryImageUrl?: string | null;
    imageIds?: string[] | null;
}

/**
 * Resolves the primary image URL for a given product and selected size.
 * Hierarchy:
 * 1. selectedSize.primaryImageUrl
 * 2. Variant image matching variantId === selectedSize.id in product.images or product.galleryImages
 * 3. Shared product primary image
 * 4. product.primary_image_url or product.image
 * 5. Neutral placeholder '/no-image.svg'
 */
export function getVariantPrimaryImage(
    product: ProductLike | null | undefined,
    selectedSize?: SizeLike | null,
): string {
    const fallback = product?.primary_image_url || product?.image || '/no-image.svg';

    if (!product) return '/no-image.svg';

    // 1. Explicit primary image URL on size
    if (selectedSize?.primaryImageUrl && typeof selectedSize.primaryImageUrl === 'string' && selectedSize.primaryImageUrl.trim()) {
        return selectedSize.primaryImageUrl.trim();
    }

    const sId = selectedSize?.id ? String(selectedSize.id) : null;

    // 2. Structured product.images matching variantId
    if (sId && Array.isArray(product.images) && product.images.length > 0) {
        const variantImages: ProductImageLike[] = [];
        for (const item of product.images) {
            if (typeof item === 'object' && item !== null && 'url' in item && item.url) {
                if (item.variantId && String(item.variantId) === sId) {
                    variantImages.push(item);
                }
            }
        }
        if (variantImages.length > 0) {
            const primary = variantImages.find(img => img.isPrimary) || variantImages[0];
            if (primary && primary.url) return primary.url;
        }
    }

    // 3. PDP product.galleryImages matching variantId
    if (sId && Array.isArray(product.galleryImages) && product.galleryImages.length > 0) {
        const variantImages = product.galleryImages.filter(img => img.variantId && String(img.variantId) === sId);
        if (variantImages.length > 0) {
            const primary = variantImages.find(img => img.isPrimary) || variantImages[0];
            if (primary && primary.url) return primary.url;
        }
    }

    // 4. Shared product primary image
    if (Array.isArray(product.images) && product.images.length > 0) {
        const primary = product.images.find(img => typeof img === 'object' && img !== null && img.isPrimary);
        if (primary && typeof primary === 'object' && primary.url) {
            return primary.url;
        }
        const first = product.images[0];
        if (typeof first === 'string') return first;
        if (typeof first === 'object' && first?.url) return first.url;
    }

    return fallback;
}

/**
 * Cleanly formats size labels to avoid duplicating ml descriptions.
 * E.g.
 * - label: "50 ml", ml: "50 ml" => primary: "50 ml", secondary: null
 * - label: "Travel Size", ml: "50 ml" => primary: "Travel Size", secondary: "(50 ml)"
 */
export function formatSizeLabel(label?: string | null, ml?: string | null): { primary: string; secondary: string | null } {
    const rawLabel = (label || '').trim();
    const rawMl = (ml || '').trim();

    if (!rawLabel && !rawMl) {
        return { primary: 'Default', secondary: null };
    }

    if (!rawLabel) {
        return { primary: rawMl, secondary: null };
    }

    if (!rawMl) {
        return { primary: rawLabel, secondary: null };
    }

    const labelLower = rawLabel.toLowerCase();
    const mlLower = rawMl.toLowerCase();

    if (labelLower === mlLower || labelLower.includes(mlLower)) {
        return { primary: rawLabel, secondary: null };
    }

    return { primary: rawLabel, secondary: `(${rawMl})` };
}

/** Neutral placeholder shown when no image exists or an image fails to load. */
export const VARIANT_IMAGE_PLACEHOLDER = '/no-image.svg';

/**
 * Returns the image to actually render: the target URL, or the placeholder if that
 * exact URL has already failed to load. Derived (not copied into state) so the very
 * first frame after opening or switching size already shows the right image.
 */
export function resolveDisplayImage(targetUrl: string | null | undefined, failedUrls: ReadonlySet<string>): string {
    if (!targetUrl) return VARIANT_IMAGE_PLACEHOLDER;
    return failedUrls.has(targetUrl) ? VARIANT_IMAGE_PLACEHOLDER : targetUrl;
}

/** Alt text that names the selected size, e.g. "The face shop Rice water, 100 ml". */
export function getVariantAltText(title: string, size?: SizeLike | null): string {
    const { primary } = formatSizeLabel(size?.label, size?.ml);
    return size && (size.label || size.ml) ? `${title}, ${primary}` : title;
}

export interface VariantPricingResult {
    price: number;
    strikePrice: number | null;
    discountPercent: number;
}

/**
 * Calculates consistent strike price and discount percentage across PDP and modals.
 */
export function calculateVariantPricing(
    price: number,
    discountPercent?: number | null,
    compareAtPrice?: number | null,
): VariantPricingResult {
    const discount = typeof discountPercent === 'number' && discountPercent > 0 ? discountPercent : 0;
    
    let strikePrice: number | null = null;
    if (discount > 0) {
        strikePrice = Math.ceil(price / (1 - discount / 100));
    } else if (typeof compareAtPrice === 'number' && compareAtPrice > price) {
        strikePrice = Math.ceil(compareAtPrice);
    }

    let effectiveDiscount = 0;
    if (discount > 0) {
        effectiveDiscount = Math.round(discount);
    } else if (strikePrice && strikePrice > price) {
        effectiveDiscount = Math.round(((strikePrice - price) / strikePrice) * 100);
    }

    return {
        price,
        strikePrice: strikePrice && strikePrice > price ? strikePrice : null,
        discountPercent: effectiveDiscount,
    };
}

