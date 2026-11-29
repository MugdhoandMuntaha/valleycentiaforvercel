import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import Product from '@/lib/models/Product';
import Coupon from '@/lib/models/Coupon';
import ProductCoupon from '@/lib/models/ProductCoupon';
import Order from '@/lib/models/Order';
import SiteSetting from '@/lib/models/SiteSetting';
import { resolveCanonicalShippingCost } from '@/lib/paymentUtils';
import { normalizePhoneNumber } from '@/lib/phone';

export interface IncomingOrderItem {
    id: string;
    name?: string;
    image?: string;
    slug?: string;
    size?: string;
    quantity: number;
    price?: number;
}

export interface VerifiedOrderItem {
    productId: mongoose.Types.ObjectId;
    productName: string;
    productImage: string | null;
    productSlug: string | null;
    sizeLabel: string | null;
    sizeId: mongoose.Types.ObjectId | null;
    unitPrice: number;
    originalPrice: number | null;
    quantity: number;
    totalPrice: number;
    brandId?: mongoose.Types.ObjectId | null;
    categoryId?: mongoose.Types.ObjectId | null;
}

export interface VerifiedOrderCalculation {
    orderItems: VerifiedOrderItem[];
    subtotal: number;
    discountAmount: number;
    couponId: mongoose.Types.ObjectId | null;
    couponCode: string | null;
    shippingCost: number;
    tax: number;
    total: number;
    currency: string;
}

export interface ValidateOrderOptions {
    shippingCity?: string | null;
    userId?: string | null;
    guestPhone?: string | null;
    guestEmail?: string | null;
}

/**
 * Server-side Order Price and Inventory Re-validation
 *
 * Never trusts client-submitted prices, discounts, or shipping fees.
 * Fetches canonical prices from MongoDB, enforces active size/variant selection,
 * validates coupon eligibility & usage limits, honors ProductCoupon prices,
 * and calculates verified subtotal, shipping, and grand total.
 */
export async function validateAndCalculateOrder(
    items: IncomingOrderItem[],
    couponCode?: string | null,
    optionsOrShipping?: ValidateOrderOptions | number
): Promise<VerifiedOrderCalculation> {
    if (!items || !items.length) {
        throw new Error('Order must contain at least one item');
    }

    const options: ValidateOrderOptions =
        typeof optionsOrShipping === 'object' && optionsOrShipping !== null
            ? optionsOrShipping
            : {};

    await connectToDatabase();

    // 1. Fetch products from database
    const validObjectIds = items
        .map(i => i.id)
        .filter(id => mongoose.Types.ObjectId.isValid(id))
        .map(id => new mongoose.Types.ObjectId(id));

    if (validObjectIds.length !== items.length) {
        throw new Error('Invalid product identifier detected');
    }

    const products = await Product.find({
        _id: { $in: validObjectIds },
        isActive: true,
        isDeleted: { $ne: true },
    }).lean();
    const productMap = new Map<string, (typeof products)[0]>();
    products.forEach(p => productMap.set(String(p._id), p));

    // 2. Consolidate duplicate (productId, sizeId) lines, enforce variant pricing & verify canonical stock/prices
    const consolidatedMap = new Map<
        string,
        VerifiedOrderItem & {
            brandId: mongoose.Types.ObjectId | null;
            categoryId: mongoose.Types.ObjectId | null;
            availableStock: number;
        }
    >();

    for (const item of items) {
        const product = productMap.get(item.id);
        if (!product) {
            throw new Error('Product is no longer available or out of stock');
        }

        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        const activeSizes = (product.sizes || []).filter(s => s && s.isActive !== false);

        let unitPrice = Math.ceil(product.basePrice);
        let sizeId: mongoose.Types.ObjectId | null = null;
        let sizeLabel: string | null = item.size ? item.size.trim() : null;
        let availableStock = product.stockQuantity ?? 0;

        if (activeSizes.length > 0) {
            let matchedSize: (typeof activeSizes)[0] | undefined;

            if (item.size && item.size.trim()) {
                const rawSize = item.size.trim();
                const cleanSize = rawSize.toLowerCase();
                const compactSize = cleanSize.replace(/\s+/g, '');

                matchedSize = activeSizes.find(s => {
                    if (s._id && String(s._id) === rawSize) return true;
                    const sLabel = (s.label || '').trim().toLowerCase();
                    const sMl = (s.mlValue || '').trim().toLowerCase();
                    const sFull = `${sLabel} ${sMl}`.trim();

                    return (
                        (sLabel && sLabel === cleanSize) ||
                        (sMl && sMl === cleanSize) ||
                        (sMl && sMl.replace(/\s+/g, '') === compactSize) ||
                        (sFull && sFull === cleanSize)
                    );
                });

                if (!matchedSize) {
                    throw new Error(`Selected size "${item.size}" is not available for "${product.name}"`);
                }
            } else {
                // Product requires a variant; resolve default active variant
                matchedSize = activeSizes.find(s => s.isDefault) || activeSizes[0];
            }

            unitPrice = Math.ceil(matchedSize.price);
            sizeId = matchedSize._id as mongoose.Types.ObjectId;
            sizeLabel = (matchedSize.label && matchedSize.label.trim())
                ? matchedSize.label.trim()
                : (matchedSize.mlValue || item.size || null);
            availableStock = matchedSize.stockQuantity ?? 0;
        }

        const lineKey = `${String(product._id)}:${sizeId ? String(sizeId) : 'none'}`;
        const existing = consolidatedMap.get(lineKey);
        if (existing) {
            existing.quantity += qty;
            existing.totalPrice = existing.unitPrice * existing.quantity;
        } else {
            const primaryImage = product.images?.find(img => img.isPrimary)?.url
                || product.images?.[0]?.url
                || item.image
                || '/no-image.svg';

            consolidatedMap.set(lineKey, {
                productId: new mongoose.Types.ObjectId(item.id),
                productName: product.name,
                productImage: primaryImage,
                productSlug: product.slug,
                sizeLabel,
                sizeId,
                unitPrice,
                originalPrice: product.compareAtPrice ? Math.ceil(product.compareAtPrice) : null,
                quantity: qty,
                totalPrice: unitPrice * qty,
                brandId: product.brandId ? (product.brandId as mongoose.Types.ObjectId) : null,
                categoryId: product.categoryId ? (product.categoryId as mongoose.Types.ObjectId) : null,
                availableStock,
            });
        }
    }

    const verifiedOrderItems: Array<
        VerifiedOrderItem & { brandId: mongoose.Types.ObjectId | null; categoryId: mongoose.Types.ObjectId | null }
    > = [];
    let subtotal = 0;

    for (const consolidated of consolidatedMap.values()) {
        if (consolidated.availableStock < consolidated.quantity) {
            const variantDesc = consolidated.sizeLabel ? ` (${consolidated.sizeLabel})` : '';
            throw new Error(
                `Insufficient stock for "${consolidated.productName}"${variantDesc}. Only ${consolidated.availableStock} available.`
            );
        }
        subtotal += consolidated.totalPrice;
        verifiedOrderItems.push({
            productId: consolidated.productId,
            productName: consolidated.productName,
            productImage: consolidated.productImage,
            productSlug: consolidated.productSlug,
            sizeLabel: consolidated.sizeLabel,
            sizeId: consolidated.sizeId,
            unitPrice: consolidated.unitPrice,
            originalPrice: consolidated.originalPrice,
            quantity: consolidated.quantity,
            totalPrice: consolidated.totalPrice,
            brandId: consolidated.brandId,
            categoryId: consolidated.categoryId,
        });
    }

    // 3. Validate coupon if provided (usageLimit, perUserLimit, brand/category filters & ProductCoupon overrides)
    let discountAmount = 0;
    let couponId: mongoose.Types.ObjectId | null = null;
    let verifiedCouponCode: string | null = null;
    let isFreeShippingCoupon = false;

    if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
        const cleanCode = couponCode.trim().toUpperCase();
        const now = new Date();
        const coupon = await Coupon.findOne({
            code: cleanCode,
            isActive: true,
            $or: [{ startsAt: null }, { startsAt: { $lte: now } }],
        }).lean();

        if (!coupon || (coupon.expiresAt && new Date(coupon.expiresAt) < now)) {
            throw new Error(`Coupon "${cleanCode}" is invalid or has expired`);
        }

        if (coupon.usageLimit != null && (coupon.usageCount || 0) >= coupon.usageLimit) {
            throw new Error(`Coupon "${cleanCode}" has reached its usage limit`);
        }

        if (coupon.perUserLimit) {
            if (options.userId && options.userId !== 'guest') {
                const userUsageCount = await Order.countDocuments({
                    userId: options.userId,
                    couponCode: cleanCode,
                    status: { $nin: ['cancelled', 'failed'] },
                    isDeleted: { $ne: true },
                });
                if (userUsageCount >= coupon.perUserLimit) {
                    throw new Error(`You have already used coupon "${cleanCode}"`);
                }
            } else if (options.guestPhone && options.guestPhone.trim()) {
                const rawPhone = options.guestPhone.trim();
                const normPhone = normalizePhoneNumber(rawPhone);
                const phoneCandidates = Array.from(new Set([rawPhone, normPhone].filter(Boolean))) as string[];
                const guestUsageCount = await Order.countDocuments({
                    shippingPhone: { $in: phoneCandidates },
                    couponCode: cleanCode,
                    status: { $nin: ['cancelled', 'failed'] },
                    isDeleted: { $ne: true },
                });
                if (guestUsageCount >= coupon.perUserLimit) {
                    throw new Error(`You have already used coupon "${cleanCode}"`);
                }
            }
        }

        if (subtotal < (coupon.minimumOrderValue || 0)) {
            throw new Error(`Minimum order of ৳${coupon.minimumOrderValue} is required for coupon "${cleanCode}"`);
        }

        couponId = coupon._id as mongoose.Types.ObjectId;
        verifiedCouponCode = coupon.code;

        // Check ProductCoupon direct product price overrides first
        const productCoupons = await ProductCoupon.find({
            couponId: coupon._id,
            productId: { $in: validObjectIds },
        }).lean();

        if (productCoupons.length > 0) {
            const overrideMap = new Map<string, number>();
            for (const pc of productCoupons) {
                if (typeof pc.couponPrice === 'number' && pc.couponPrice >= 0) {
                    overrideMap.set(String(pc.productId), Math.ceil(pc.couponPrice));
                }
            }
            let productSavings = 0;
            for (const item of verifiedOrderItems) {
                const targetPrice = overrideMap.get(String(item.productId));
                if (targetPrice !== undefined && targetPrice < item.unitPrice) {
                    productSavings += (item.unitPrice - targetPrice) * item.quantity;
                }
            }
            discountAmount = Math.min(productSavings, subtotal);
        } else {
            const allowedBrands = new Set((coupon.applicableBrands || []).map(b => String(b)));
            const allowedCategories = new Set((coupon.applicableCategories || []).map(c => String(c)));
            const hasScopeFilter = allowedBrands.size > 0 || allowedCategories.size > 0;

            const eligibleSubtotal = hasScopeFilter
                ? verifiedOrderItems.reduce((sum, item) => {
                      const matchesBrand = item.brandId ? allowedBrands.has(String(item.brandId)) : false;
                      const matchesCat = item.categoryId ? allowedCategories.has(String(item.categoryId)) : false;
                      return matchesBrand || matchesCat ? sum + item.totalPrice : sum;
                  }, 0)
                : subtotal;

            if (coupon.discountType === 'percentage') {
                let discount = Math.round((eligibleSubtotal * coupon.discountValue) / 100);
                if (coupon.maxDiscountAmount && discount > coupon.maxDiscountAmount) {
                    discount = coupon.maxDiscountAmount;
                }
                discountAmount = Math.min(discount, subtotal);
            } else if (coupon.discountType === 'fixed_amount') {
                discountAmount = Math.min(coupon.discountValue, eligibleSubtotal);
            } else if (coupon.discountType === 'free_shipping') {
                isFreeShippingCoupon = true;
            }
        }
    }

    // 4. Resolve canonical shipping cost strictly on server
    let freeShippingThreshold = 999;
    let dhakaFee = 80;
    let outsideDhakaFee = 150;

    try {
        const [thresholdSetting, feeSetting] = await Promise.all([
            SiteSetting.findOne({ key: 'free_shipping_threshold' }).lean(),
            SiteSetting.findOne({ key: 'shipping_fee' }).lean(),
        ]);

        if (thresholdSetting?.value !== undefined && thresholdSetting.value !== null) {
            if (typeof thresholdSetting.value === 'number') {
                freeShippingThreshold = thresholdSetting.value;
            } else if (typeof thresholdSetting.value === 'object') {
                const tObj = thresholdSetting.value as { amount?: number };
                if (typeof tObj.amount === 'number') {
                    freeShippingThreshold = tObj.amount;
                }
            }
        }

        if (feeSetting?.value !== undefined && feeSetting.value !== null) {
            if (typeof feeSetting.value === 'number') {
                dhakaFee = feeSetting.value;
                outsideDhakaFee = feeSetting.value;
            } else if (typeof feeSetting.value === 'object') {
                const fObj = feeSetting.value as { dhaka?: number; outside_dhaka?: number; amount?: number };
                if (typeof fObj.dhaka === 'number') dhakaFee = fObj.dhaka;
                if (typeof fObj.outside_dhaka === 'number') outsideDhakaFee = fObj.outside_dhaka;
                if (typeof fObj.dhaka !== 'number' && typeof fObj.amount === 'number') {
                    dhakaFee = fObj.amount;
                    outsideDhakaFee = fObj.amount;
                }
            }
        }
    } catch {
        // Fallback to defaults if setting lookup fails
    }

    const shippingCost = resolveCanonicalShippingCost({
        subtotal,
        isFreeShippingCoupon,
        shippingCity: options.shippingCity,
        freeShippingThreshold,
        dhakaFee,
        outsideDhakaFee,
    });

    const tax = 0;
    const total = Math.max(0, subtotal - discountAmount + shippingCost + tax);

    // Strip internal brandId/categoryId helper properties before persisting
    const sanitizedItems: VerifiedOrderItem[] = verifiedOrderItems.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        productImage: item.productImage,
        productSlug: item.productSlug,
        sizeLabel: item.sizeLabel,
        sizeId: item.sizeId,
        unitPrice: item.unitPrice,
        originalPrice: item.originalPrice,
        quantity: item.quantity,
        totalPrice: item.totalPrice,
    }));

    return {
        orderItems: sanitizedItems,
        subtotal,
        discountAmount,
        couponId,
        couponCode: verifiedCouponCode,
        shippingCost,
        tax,
        total,
        currency: 'BDT',
    };
}
