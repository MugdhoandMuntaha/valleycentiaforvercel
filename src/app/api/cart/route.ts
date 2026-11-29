import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import CartItem from '@/lib/models/CartItem';
import Product from '@/lib/models/Product';
import SiteSetting from '@/lib/models/SiteSetting';
import { normalizeSize } from '@/lib/cartUtils';
import { validateCsrfOrigin } from '@/lib/csrf';

async function getMaxCartQty(): Promise<number> {
    try {
        const setting = await SiteSetting.findOne({ key: 'max_cart_quantity' }).lean();
        const rawVal = Number((setting?.value as { value?: unknown } | undefined)?.value);
        if (Number.isFinite(rawVal) && rawVal >= 1) {
            return Math.min(100, Math.floor(rawVal));
        }
    } catch {}
    return 10;
}

interface ProductSizeDoc {
    _id: unknown;
    label?: string;
    mlValue?: string | null;
    price: number;
    stockQuantity?: number;
    isActive?: boolean;
}

interface ProductImageDoc {
    url: string;
    isPrimary?: boolean;
    variantId?: unknown;
}

interface ProductPopulatedDoc {
    _id: unknown;
    slug: string;
    name: string;
    isActive?: boolean;
    isDeleted?: boolean;
    basePrice: number;
    compareAtPrice?: number | null;
    discountPercent?: number | null;
    stockQuantity?: number;
    sizes?: ProductSizeDoc[];
    images?: ProductImageDoc[];
}

interface DbCartItemDoc {
    productId?: ProductPopulatedDoc;
    sizeId?: unknown;
    quantity: number;
}

interface ClientCartItemInput {
    id: string;
    size?: string | null;
    quantity?: number;
}

export async function GET() {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        await connectToDatabase();

        const [maxCartQty, dbItems] = await Promise.all([
            getMaxCartQty(),
            CartItem.find({ userId })
                .populate('productId')
                .lean() as unknown as Promise<DbCartItemDoc[]>,
        ]);

        const items = dbItems.map((item) => {
            if (!item.productId) return null;
            const prod = item.productId;
            if (prod.isDeleted || prod.isActive === false) return null;

            let price = prod.basePrice;
            let originalPrice = prod.compareAtPrice || undefined;
            let sizeLabel: string | undefined = undefined;
            let stockQuantity = prod.stockQuantity || 0;
            let matchedSizeId: string | null = null;

            if (item.sizeId && prod.sizes && Array.isArray(prod.sizes)) {
                const sz = prod.sizes.find((s) => String(s._id) === String(item.sizeId) && s.isActive !== false);
                if (sz) {
                    price = sz.price;
                    matchedSizeId = String(sz._id);
                    const discountPct = Number(prod.discountPercent) || 0;
                    if (discountPct > 0 && discountPct < 100) {
                        originalPrice = Math.ceil(price / (1 - discountPct / 100));
                    } else if (prod.basePrice > 0 && prod.compareAtPrice && prod.compareAtPrice > prod.basePrice) {
                        originalPrice = Math.ceil(price * (prod.compareAtPrice / prod.basePrice));
                    }
                    sizeLabel = normalizeSize(sz.label && sz.label.trim() ? sz.label : sz.mlValue || undefined);
                    stockQuantity = sz.stockQuantity || 0;
                }
            }

            let primaryImg = '/no-image.svg';
            if (prod.images && prod.images.length > 0) {
                const variantImages = matchedSizeId
                    ? prod.images.filter((img) => img.variantId && String(img.variantId) === matchedSizeId)
                    : [];
                const primary =
                    variantImages.find((img) => img.isPrimary) ||
                    variantImages[0] ||
                    prod.images.find((img) => img.isPrimary) ||
                    prod.images[0];
                primaryImg = primary.url;
            }

            const effectiveQty =
                stockQuantity > 0
                    ? Math.max(1, Math.min(item.quantity, Math.min(stockQuantity, maxCartQty)))
                    : Math.max(1, Math.min(item.quantity, maxCartQty));

            return {
                id: String(prod._id),
                slug: prod.slug,
                name: prod.name,
                image: primaryImg,
                price: Math.ceil(price),
                originalPrice: originalPrice ? Math.ceil(originalPrice) : undefined,
                size: sizeLabel,
                quantity: effectiveQty,
                stockQuantity: stockQuantity,
            };
        }).filter(Boolean);

        return NextResponse.json({ items });
    } catch (err) {
        console.error('Fetch cart error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        let body: { items?: unknown };
        try {
            body = await req.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
        }
        const clientItems: ClientCartItemInput[] = Array.isArray(body?.items) ? body.items : [];

        await connectToDatabase();

        // If client sends empty items, clear cart
        if (clientItems.length === 0) {
            await CartItem.deleteMany({ userId });
            return NextResponse.json({ success: true, count: 0 });
        }

        // Fetch active products and max cart limit
        const maxCartQty = await getMaxCartQty();
        const productIds = clientItems
            .map((i) => i?.id)
            .filter((id): id is string => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id));
        const products = productIds.length > 0
            ? (await Product.find({
                  _id: { $in: productIds },
                  isActive: true,
                  isDeleted: { $ne: true },
              }).lean() as unknown as ProductPopulatedDoc[])
            : [];
        const productMap = new Map(products.map((p) => [String(p._id), p]));

        // Consolidate/deduplicate client items by (productId, sizeId) to guarantee idempotency and avoid duplicate key errors
        const consolidated = new Map<string, { productId: unknown; sizeId: unknown; quantity: number }>();

        for (const item of clientItems) {
            if (!item || !item.id) continue;
            const prod = productMap.get(String(item.id));
            if (!prod) continue;

            let sizeId: unknown = null;
            let availableStock = prod.stockQuantity || 0;
            const normSize = normalizeSize(item.size);
            const activeSizes = (prod.sizes || []).filter((s) => s && s.isActive !== false);

            if (normSize && activeSizes.length > 0) {
                const cleanNorm = normSize.trim().toLowerCase();
                const sz = activeSizes.find((s) => {
                    if (s._id && String(s._id) === normSize) return true;
                    const sLabel = (s.label || '').trim().toLowerCase();
                    const sMl = (s.mlValue || '').trim().toLowerCase();
                    const sFull = `${sLabel} ${sMl}`.trim();
                    return (
                        (sLabel && sLabel === cleanNorm) ||
                        (sMl && sMl === cleanNorm) ||
                        (sFull && sFull === cleanNorm)
                    );
                });
                if (sz) {
                    sizeId = sz._id;
                    availableStock = sz.stockQuantity || 0;
                }
            }

            if (availableStock <= 0) {
                continue;
            }

            const itemKey = `${String(prod._id)}_${sizeId ? String(sizeId) : 'none'}`;
            const qty = Math.max(1, Number(item.quantity) || 1);
            const maxAllowed = Math.min(availableStock, maxCartQty);

            const existing = consolidated.get(itemKey);
            if (existing) {
                // If client somehow posted duplicate items, consolidate their quantity up to max stock
                existing.quantity = Math.max(1, Math.min(existing.quantity + qty, maxAllowed));
            } else {
                consolidated.set(itemKey, {
                    productId: prod._id,
                    sizeId,
                    quantity: Math.max(1, Math.min(qty, maxAllowed)),
                });
            }
        }

        const toUpsert = Array.from(consolidated.values());

        if (toUpsert.length === 0) {
            await CartItem.deleteMany({ userId });
            return NextResponse.json({ success: true, count: 0 });
        }

        // Upsert each item cleanly so concurrent POST requests cannot collide on unique index
        await CartItem.bulkWrite(
            toUpsert.map((c) => ({
                updateOne: {
                    filter: { userId, productId: c.productId, sizeId: c.sizeId },
                    update: { $set: { quantity: c.quantity } },
                    upsert: true,
                },
            }))
        );

        // Prune any items removed by this save without wiping retained items
        await CartItem.deleteMany({
            userId,
            $nor: toUpsert.map((c) => ({ productId: c.productId, sizeId: c.sizeId })),
        });

        return NextResponse.json({ success: true, count: toUpsert.length });
    } catch (err) {
        console.error('Save cart error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
