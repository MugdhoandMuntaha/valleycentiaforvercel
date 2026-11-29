import connectToDatabase from '@/lib/mongodb';
import Product from '@/lib/models/Product';
import Category from '@/lib/models/Category';
import Brand from '@/lib/models/Brand';
import { getVerifiedUserId } from '@/lib/serverSession';
import { aiSearchProducts, getProductBySlug, getProductCards } from '@/lib/db/queries/product.queries';
import { getActiveCoupons } from '@/lib/db/queries/coupon.queries';
import { getSiteSettings, getAboutContent } from '@/lib/db/queries/settings.queries';
import { getOrderByOrderNumber, getUserOrders } from '@/lib/db/queries/order.queries';
import { getUserRewardSummary } from '@/lib/db/rewards.queries';
import { calculateProductPricing } from '@/lib/db/queries/helpers';
import type { ProductCard, UserOrder } from '@/lib/db/queries/types';
import {
    detectChatIntents,
    extractBeautySignals,
    extractBudgetRange,
    extractOrderLookup,
    findIngredientKnowledge,
    hasClinicalCautionSignals,
    tryEvaluateSimpleMath,
    type ChatIntent,
    type ChatOrderCard,
    type ChatPageContext,
    type ChatProductCard,
    type ChatToolContext,
    type CouponToolInfo,
    type CurrentProductToolContext,
    type RewardsToolInfo,
    type StorePolicyToolInfo,
} from './chatbotTypes.ts';

function getEffectiveProductCardPrice(card: ProductCard): {
    price: number;
    originalPrice: number | null;
    couponPrice: number | null;
    defaultSize?: string;
} {
    const sizes = (card.sizes || []).filter(Boolean);
    const defaultSizeObj = sizes.find(s => s.is_default) || sizes[0];
    const price = Math.ceil(Number(defaultSizeObj ? defaultSizeObj.price : card.base_price) || 0);
    const couponPrice = card.coupon_price ? Math.ceil(Number(card.coupon_price)) : null;
    const originalPrice = card.compare_at_price && Number(card.compare_at_price) > price
        ? Math.ceil(Number(card.compare_at_price))
        : null;

    return {
        price,
        originalPrice,
        couponPrice,
        defaultSize: defaultSizeObj?.label,
    };
}

function toChatProductCard(card: ProductCard): ChatProductCard {
    const pricing = getEffectiveProductCardPrice(card);
    const stockQuantity = typeof card.stock_quantity === 'number'
        ? Math.max(0, card.stock_quantity)
        : (card.sizes || []).reduce((sum, s) => sum + Math.max(0, Number(s.stockQuantity) || 0), 0);

    return {
        id: card.id,
        slug: card.slug,
        name: card.name,
        subtitle: card.subtitle || card.short_description || null,
        brand: card.brand_name || null,
        category: card.category_name || null,
        price: pricing.price,
        originalPrice: pricing.originalPrice,
        couponPrice: pricing.couponPrice,
        couponCode: card.coupon_code || null,
        rating: Number(card.rating_avg || 0),
        reviewCount: Number(card.review_count || 0),
        inStock: Boolean(card.in_stock) && stockQuantity > 0,
        stockQuantity,
        image: card.primary_image_url || '/no-image.svg',
        defaultSize: pricing.defaultSize,
    };
}

function toChatOrderCard(order: UserOrder): ChatOrderCard {
    return {
        orderNumber: order.order_number,
        status: order.status,
        paymentStatus: order.payment_status,
        total: Number(order.total || 0),
        itemCount: (order.order_items || []).reduce((sum, i) => sum + Math.max(1, Number(i.quantity) || 1), 0),
        createdAt: order.created_at,
        trackingNumber: order.tracking_number || null,
        trackingUrl: order.tracking_url || null,
        estimatedDelivery: order.estimated_delivery || null,
    };
}

function filterAndSortChatProducts(
    cards: ProductCard[],
    budget: { minPrice?: number; maxPrice?: number },
    sort?: 'price-low' | 'top-rated' | 'newest'
): ChatProductCard[] {
    let mapped = cards.map(toChatProductCard);

    if (budget.minPrice !== undefined || budget.maxPrice !== undefined) {
        mapped = mapped.filter(p => {
            const effective = p.couponPrice && p.couponPrice > 0 ? p.couponPrice : p.price;
            if (budget.minPrice !== undefined && effective < budget.minPrice) return false;
            if (budget.maxPrice !== undefined && effective > budget.maxPrice) return false;
            return true;
        });
    }

    if (sort === 'price-low') {
        mapped.sort((a, b) => (a.couponPrice || a.price) - (b.couponPrice || b.price));
    } else if (sort === 'top-rated') {
        mapped.sort((a, b) => (b.rating - a.rating) || (b.reviewCount - a.reviewCount));
    } else {
        // Prefer in-stock products first while preserving search relevance order
        mapped.sort((a, b) => Number(b.inStock) - Number(a.inStock));
    }

    // Deduplicate preserving order
    const seen = new Set<string>();
    const deduped: ChatProductCard[] = [];
    for (const item of mapped) {
        if (!seen.has(item.id)) {
            seen.add(item.id);
            deduped.push(item);
        }
    }
    return deduped;
}

async function resolveStorePolicy(): Promise<StorePolicyToolInfo> {
    const [settingsRes, aboutRes] = await Promise.allSettled([getSiteSettings(), getAboutContent()]);
    const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};
    const about = aboutRes.status === 'fulfilled' ? aboutRes.value : {};

    const shippingFeeRaw = settings?.shipping_fee as Record<string, unknown> | undefined;
    const shippingDhaka = Number(shippingFeeRaw?.dhaka ?? shippingFeeRaw?.inside_dhaka ?? 80) || 80;
    const shippingOutsideDhaka = Number(shippingFeeRaw?.outside_dhaka ?? shippingFeeRaw?.outside ?? 150) || 150;

    const freeThresholdRaw = settings?.free_shipping_threshold as Record<string, unknown> | number | undefined;
    const freeShippingThreshold = typeof freeThresholdRaw === 'number'
        ? freeThresholdRaw
        : Number(freeThresholdRaw?.amount ?? freeThresholdRaw?.threshold ?? 999) || 999;

    const contactRaw = settings?.contact_info as Record<string, unknown> | undefined;
    const contactEmailSetting = settings?.contact_email as Record<string, unknown> | string | undefined;
    const contactEmail = typeof contactRaw?.email === 'string' && contactRaw.email
        ? contactRaw.email
        : (typeof contactEmailSetting === 'string'
            ? contactEmailSetting
            : (typeof contactEmailSetting?.email === 'string' ? contactEmailSetting.email : 'support@valleycentia.com'));
    const contactPhone = typeof contactRaw?.phone === 'string' && contactRaw.phone
        ? contactRaw.phone
        : '+880 1700-000000';

    const storeInfoRaw = settings?.store_info as Record<string, unknown> | undefined;
    const storeName = typeof storeInfoRaw?.name === 'string' && storeInfoRaw.name
        ? storeInfoRaw.name
        : 'Valleycentia';

    const heroAbout = about?.hero as Record<string, unknown> | undefined;
    const aboutTagline = typeof heroAbout?.subtitle === 'string'
        ? heroAbout.subtitle
        : '100% authentic skincare, haircare, and suncare curated for Bangladesh.';

    return {
        shippingDhaka,
        shippingOutsideDhaka,
        freeShippingThreshold,
        contactEmail,
        contactPhone,
        storeName,
        aboutTagline,
    };
}

async function searchCatalogBySignalsAndBudget(
    query: string,
    intents: ChatIntent[],
    budget: { minPrice?: number; maxPrice?: number }
): Promise<{ products: ChatProductCard[]; comparisonProducts: ChatProductCard[] }> {
    const signals = extractBeautySignals(query);
    let candidates: ProductCard[] = [];

    if (intents.includes('routine')) {
        // Pull curated products across routine categories
        const targetCats = signals.isHairCare
            ? ['shampoo', 'conditioner', 'hair-oil', 'hair-serum', 'hair-mask']
            : ['face-wash', 'toner', 'serum', 'moisturizer', 'sunscreen'];

        const batch = await Promise.allSettled(
            targetCats.map(category => getProductCards({ category, inStockOnly: true, limit: 3 }))
        );
        for (const r of batch) {
            if (r.status === 'fulfilled') candidates.push(...r.value);
        }
    } else if (signals.keywords.length > 0 || signals.categories.length > 0 || signals.concerns.length > 0) {
        candidates = await aiSearchProducts({
            keywords: signals.keywords,
            categories: signals.categories,
            concerns: signals.concerns,
            originalQuery: query,
        });
    }

    // Fallback when user asked purely by budget/sort ("cheapest products under 1000" or "best sellers")
    if (candidates.length === 0 && (
        intents.includes('product_search') ||
        intents.includes('comparison') ||
        intents.includes('ingredient_science')
    )) {
        candidates = await getProductCards({
            sort: signals.sort || 'top-rated',
            limit: 24,
        });
    }

    // Try finding products mentioning ingredient names when ingredient question has no direct title matches
    if (candidates.length === 0 && signals.keywords.length > 0) {
        await connectToDatabase();
        const kwRegex = signals.keywords
            .slice(0, 4)
            .map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('|');
        if (kwRegex) {
            const rawDocs = await Product.find({
                isActive: true,
                isDeleted: { $ne: true },
                $or: [
                    { ingredients: { $regex: kwRegex, $options: 'i' } },
                    { description: { $regex: kwRegex, $options: 'i' } },
                ],
            })
                .populate('brandId', 'name slug')
                .populate('categoryId', 'name slug')
                .limit(8)
                .lean();

            if (rawDocs.length > 0) {
                const { mapProductsToCards, attachCouponsToCards } = await import('@/lib/db/queries/helpers');
                candidates = await attachCouponsToCards(mapProductsToCards(rawDocs as unknown as Record<string, unknown>[]));
            }
        }
    }

    const filtered = filterAndSortChatProducts(candidates, budget, signals.sort);
    const products = filtered.slice(0, 6);

    // If comparing two named products explicitly separated by "vs" / "with" / "and", search each side individually
    let comparisonProducts: ChatProductCard[] = [];
    if (intents.includes('comparison')) {
        const vsParts = query
            .split(/\b(?:vs\.?|versus|with|and|or|compared\s+to)\b/i)
            .map(s => s.replace(/\b(?:compare|comparison|between|this\s+product|this\s+item|this)\b/gi, '').trim())
            .filter(s => s.length >= 2);
        if (vsParts.length >= 1) {
            const sideLookups = await Promise.allSettled(
                vsParts.slice(0, 3).map(async part => {
                    const partSignals = extractBeautySignals(part);
                    const found = await aiSearchProducts({
                        keywords: partSignals.keywords.length ? partSignals.keywords : [part],
                        categories: partSignals.categories,
                        concerns: partSignals.concerns,
                        originalQuery: part,
                    });
                    return found[0] ? toChatProductCard(found[0]) : null;
                })
            );
            const picked: ChatProductCard[] = [];
            const seenIds = new Set<string>();
            for (const item of sideLookups) {
                if (item.status === 'fulfilled' && item.value && !seenIds.has(item.value.id)) {
                    seenIds.add(item.value.id);
                    picked.push(item.value);
                }
            }
            comparisonProducts = picked;
        }
        if (comparisonProducts.length < 2) {
            comparisonProducts = products.slice(0, 3);
        }
    }

    return { products, comparisonProducts };
}

/**
 * Gathers live, verified storefront tool context for any user chat query.
 */
export async function gatherChatbotToolContext(
    query: string,
    pageContext: ChatPageContext = {}
): Promise<ChatToolContext> {
    const budget = extractBudgetRange(query);
    const orderLookup = extractOrderLookup(query);
    const { secondary: intents } = detectChatIntents(query, pageContext);
    const ingredientMatches = findIngredientKnowledge(query);
    const hasClinicalCaution = hasClinicalCautionSignals(query);
    const mathAnswer = tryEvaluateSimpleMath(query);

    const verifiedUserId = await getVerifiedUserId().catch(() => null);
    const isAuthenticated = Boolean(verifiedUserId);

    const needsProducts =
        intents.includes('product_search') ||
        intents.includes('routine') ||
        intents.includes('comparison') ||
        intents.includes('ingredient_science') ||
        intents.includes('general_ai');

    const [
        policyRes,
        couponsRes,
        currentProdRes,
        productsRes,
        orderRes,
        recentOrdersRes,
        rewardsRes,
    ] = await Promise.allSettled([
        resolveStorePolicy(),
        getActiveCoupons(),
        pageContext.productSlug ? getProductBySlug(pageContext.productSlug) : Promise.resolve(null),
        needsProducts ? searchCatalogBySignalsAndBudget(query, intents, budget) : Promise.resolve({ products: [], comparisonProducts: [] }),
        orderLookup.orderNumber
            ? getOrderByOrderNumber(orderLookup.orderNumber, { phone: orderLookup.phone })
            : Promise.resolve(null),
        isAuthenticated && intents.includes('my_orders')
            ? getUserOrders()
            : Promise.resolve([]),
        isAuthenticated && verifiedUserId && intents.includes('rewards')
            ? getUserRewardSummary(verifiedUserId)
            : Promise.resolve(null),
    ]);

    const storePolicy: StorePolicyToolInfo = policyRes.status === 'fulfilled'
        ? policyRes.value
        : {
            shippingDhaka: 80,
            shippingOutsideDhaka: 150,
            freeShippingThreshold: 999,
            contactEmail: 'support@valleycentia.com',
            contactPhone: '+880 1700-000000',
            storeName: 'Valleycentia',
            aboutTagline: '100% authentic skincare, haircare, and suncare curated for Bangladesh.',
        };

    const rawCoupons = couponsRes.status === 'fulfilled' ? couponsRes.value : [];
    const coupons: CouponToolInfo[] = rawCoupons.slice(0, 8).map(c => ({
        code: c.code,
        description: c.description || null,
        discountType: c.discount_type,
        discountValue: Number(c.discount_value || 0),
        minimumOrderValue: Number(c.minimum_order_value || 0),
        maxDiscountAmount: c.max_discount_amount ? Number(c.max_discount_amount) : null,
    }));

    let currentProduct: CurrentProductToolContext | null = null;
    if (currentProdRes.status === 'fulfilled' && currentProdRes.value) {
        const pd = currentProdRes.value;
        const sizes = (pd.sizes || []).filter(Boolean);
        const defSize = sizes.find(s => s.is_default) || sizes[0];
        const effectivePrice = Math.ceil(Number(defSize ? defSize.price : pd.base_price) || 0);
        const { compareAtPrice } = calculateProductPricing({
            basePrice: pd.base_price,
            compareAtPrice: pd.compare_at_price,
            discountPercent: pd.discount_percent,
            sizes: pd.sizes?.map(s => ({
                price: s.price,
                isDefault: s.is_default,
                isActive: true,
            })),
        });
        currentProduct = {
            id: pd.id,
            slug: pd.slug,
            name: pd.name,
            subtitle: pd.subtitle || pd.short_description || null,
            brand: pd.brand_name || null,
            category: pd.category_name || null,
            price: effectivePrice,
            originalPrice: compareAtPrice && compareAtPrice > effectivePrice ? Math.ceil(compareAtPrice) : null,
            couponPrice: pd.coupon_price ? Math.ceil(Number(pd.coupon_price)) : null,
            couponCode: pd.coupon_code || null,
            rating: Number(pd.rating_avg || 0),
            reviewCount: Number(pd.review_count || 0),
            inStock: Boolean(pd.in_stock),
            stockQuantity: Number(pd.stock_quantity || 0),
            description: pd.description || null,
            howToUse: pd.how_to_use || null,
            ingredients: pd.ingredients || null,
            sizes: sizes.map(s => `${s.label}${s.ml ? ` (${s.ml})` : ''} - ৳${Math.ceil(s.price)}`),
            concerns: pd.concerns || [],
        };
    }

    const searchData = productsRes.status === 'fulfilled' ? productsRes.value : { products: [], comparisonProducts: [] };

    const matchedOrderRaw = orderRes.status === 'fulfilled' ? orderRes.value : null;
    const matchedOrder = matchedOrderRaw ? toChatOrderCard(matchedOrderRaw) : null;
    const orderNeedsPhoneVerification = Boolean(orderLookup.orderNumber && !matchedOrder && !orderLookup.phone && !isAuthenticated);

    const recentOrdersRaw = recentOrdersRes.status === 'fulfilled' ? recentOrdersRes.value : [];
    const recentOrders = recentOrdersRaw.slice(0, 3).map(toChatOrderCard);

    let rewards: RewardsToolInfo | null = null;
    if (rewardsRes.status === 'fulfilled' && rewardsRes.value) {
        const rs = rewardsRes.value;
        rewards = {
            points: Number(rs.points ?? 0),
            tier: String(rs.currentTier?.name ?? 'Bronze'),
            nextTier: rs.nextTier?.name ? String(rs.nextTier.name) : null,
            pointsToNextTier: Number(rs.pointsToNextTier ?? 0),
            pendingPoints: Number(rs.pendingPoints ?? 0),
        };
    }

    // If user is comparing "this" product on PDP against another product, include currentProduct first
    let finalComparisonProducts = searchData.comparisonProducts;
    if (intents.includes('comparison') && currentProduct && currentProdRes.status === 'fulfilled' && currentProdRes.value) {
        const pd = currentProdRes.value;
        const primaryImg = pd.images?.find(i => i.isPrimary)?.url || pd.images?.[0]?.url || '/no-image.svg';
        const pdCard: ChatProductCard = {
            id: currentProduct.id,
            slug: currentProduct.slug,
            name: currentProduct.name,
            subtitle: currentProduct.subtitle,
            brand: currentProduct.brand,
            category: currentProduct.category,
            price: currentProduct.price,
            originalPrice: currentProduct.originalPrice,
            couponPrice: currentProduct.couponPrice,
            couponCode: currentProduct.couponCode,
            rating: currentProduct.rating,
            reviewCount: currentProduct.reviewCount,
            inStock: currentProduct.inStock,
            stockQuantity: currentProduct.stockQuantity,
            image: primaryImg,
        };
        if (!finalComparisonProducts.some(p => p.id === pdCard.id)) {
            finalComparisonProducts = [pdCard, ...finalComparisonProducts].slice(0, 3);
        }
    }

    // Ensure Mongoose models are referenced cleanly for Category/Brand populate safety
    void Category;
    void Brand;

    return {
        query,
        pageContext,
        isAuthenticated,
        budget,
        orderLookup,
        orderNeedsPhoneVerification,
        matchedOrder,
        recentOrders,
        currentProduct,
        products: searchData.products,
        comparisonProducts: finalComparisonProducts,
        coupons,
        storePolicy,
        rewards,
        ingredientMatches,
        hasClinicalCaution,
        mathAnswer,
    };
}
