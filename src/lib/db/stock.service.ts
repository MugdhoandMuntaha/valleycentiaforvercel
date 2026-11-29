import type mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import Product from '@/lib/models/Product';
import StockMovement from '@/lib/models/StockMovement';

export interface StockOrderOperationItem {
    productId: mongoose.Types.ObjectId | string;
    sizeId?: mongoose.Types.ObjectId | string | null;
    sizeLabel?: string | null;
    quantity: number;
    productName?: string;
}

/**
 * Atomically deducts stock for placed order items and rolls back partial decrements on failure.
 * Kept intentionally out of "use server" modules so clients cannot invoke it directly.
 */
export async function updateStockForOrder(
    orderItems: StockOrderOperationItem[],
    options?: { orderId?: mongoose.Types.ObjectId | string | null; reference?: string | null }
): Promise<void> {
    await connectToDatabase();
    const decremented: Array<{
        productId: mongoose.Types.ObjectId | string;
        sizeId: mongoose.Types.ObjectId | string | null;
        quantity: number;
    }> = [];

    try {
        for (const item of orderItems) {
            const productId = item.productId;
            const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
            const sizeId = item.sizeId || null;

            if (sizeId) {
                // Atomic update on variant stock with $elemMatch so sizeId and stockQuantity match the SAME variant
                const res = await Product.findOneAndUpdate(
                    {
                        _id: productId,
                        sizes: { $elemMatch: { _id: sizeId, stockQuantity: { $gte: quantity } } },
                    },
                    {
                        $inc: {
                            'sizes.$.stockQuantity': -quantity,
                            stockQuantity: -quantity,
                        },
                    },
                    { new: true }
                );

                if (!res) {
                    throw new Error(`Insufficient stock for item "${item.productName || 'Product'}".`);
                }

                decremented.push({ productId, sizeId, quantity });

                const activeSizes = (res.sizes || []).filter((s) => s && s.isActive !== false);
                const totalVariantStock = activeSizes.reduce(
                    (sum, s) => sum + Math.max(0, Number(s.stockQuantity) || 0),
                    0
                );
                await Product.updateOne(
                    { _id: productId },
                    { $set: { stockQuantity: totalVariantStock, inStock: totalVariantStock > 0 } }
                );

                const updatedSize = res.sizes?.find((s) => String(s._id) === String(sizeId));
                const stockAfter = updatedSize?.stockQuantity ?? 0;

                try {
                    await StockMovement.create({
                        productId,
                        variantId: sizeId,
                        orderId: options?.orderId || null,
                        change: -quantity,
                        stockAfter,
                        reason: 'order_placed',
                        reference: options?.reference || null,
                    });
                } catch (logErr) {
                    console.warn('[StockMovement] Log error:', logErr);
                }
            } else {
                // Atomic update on product stock with non-negative guard ($gte)
                const res = await Product.findOneAndUpdate(
                    {
                        _id: productId,
                        stockQuantity: { $gte: quantity },
                    },
                    {
                        $inc: { stockQuantity: -quantity },
                    },
                    { new: true }
                );

                if (!res) {
                    throw new Error(`Insufficient stock for item "${item.productName || 'Product'}".`);
                }

                decremented.push({ productId, sizeId: null, quantity });

                if ((res.stockQuantity ?? 0) <= 0) {
                    await Product.updateOne(
                        { _id: productId },
                        { $set: { inStock: false, stockQuantity: 0 } }
                    );
                }

                try {
                    await StockMovement.create({
                        productId,
                        variantId: null,
                        orderId: options?.orderId || null,
                        change: -quantity,
                        stockAfter: Math.max(0, res.stockQuantity),
                        reason: 'order_placed',
                        reference: options?.reference || null,
                    });
                } catch (logErr) {
                    console.warn('[StockMovement] Log error:', logErr);
                }
            }
        }
    } catch (err) {
        // Roll back any partially decremented items
        for (const prev of decremented) {
            try {
                if (prev.sizeId) {
                    await Product.updateOne(
                        { _id: prev.productId, 'sizes._id': prev.sizeId },
                        {
                            $inc: {
                                'sizes.$.stockQuantity': prev.quantity,
                                stockQuantity: prev.quantity,
                            },
                            $set: { inStock: true },
                        }
                    );
                } else {
                    await Product.updateOne(
                        { _id: prev.productId },
                        {
                            $inc: { stockQuantity: prev.quantity },
                            $set: { inStock: true },
                        }
                    );
                }
            } catch (rbErr) {
                console.error('[StockRollback] Failed to rollback item:', rbErr);
            }
        }
        throw err;
    }
}

/**
 * Atomically restore stock quantities when an order is cancelled or payment fails.
 */
export async function restoreStockForOrder(
    orderItems: StockOrderOperationItem[],
    options?: {
        orderId?: mongoose.Types.ObjectId | string | null;
        reference?: string | null;
        reason?: 'order_cancelled' | 'payment_failed' | 'refund';
    }
): Promise<void> {
    await connectToDatabase();
    const reason = options?.reason || 'order_cancelled';

    for (const item of orderItems) {
        const productId = item.productId;
        const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
        const sizeId = item.sizeId || null;

        if (sizeId) {
            const updated = await Product.findOneAndUpdate(
                { _id: productId, 'sizes._id': sizeId },
                {
                    $inc: {
                        'sizes.$.stockQuantity': quantity,
                        stockQuantity: quantity,
                    },
                    $set: { inStock: true },
                },
                { new: true }
            );

            if (updated) {
                const activeSizes = (updated.sizes || []).filter((s) => s && s.isActive !== false);
                const totalVariantStock = activeSizes.reduce(
                    (sum, s) => sum + Math.max(0, Number(s.stockQuantity) || 0),
                    0
                );
                await Product.updateOne(
                    { _id: productId },
                    { $set: { stockQuantity: totalVariantStock, inStock: totalVariantStock > 0 } }
                );
            }

            const updatedSize = updated?.sizes?.find((s) => String(s._id) === String(sizeId));
            const stockAfter = updatedSize?.stockQuantity ?? 0;

            try {
                await StockMovement.create({
                    productId,
                    variantId: sizeId,
                    orderId: options?.orderId || null,
                    change: quantity,
                    stockAfter,
                    reason,
                    reference: options?.reference || null,
                });
            } catch (logErr) {
                console.warn('[StockMovement] Log error:', logErr);
            }
        } else {
            const updated = await Product.findOneAndUpdate(
                { _id: productId },
                {
                    $inc: { stockQuantity: quantity },
                    $set: { inStock: true },
                },
                { new: true }
            );

            try {
                await StockMovement.create({
                    productId,
                    variantId: null,
                    orderId: options?.orderId || null,
                    change: quantity,
                    stockAfter: updated?.stockQuantity ?? 0,
                    reason,
                    reference: options?.reference || null,
                });
            } catch (logErr) {
                console.warn('[StockMovement] Log error:', logErr);
            }
        }
    }
}
