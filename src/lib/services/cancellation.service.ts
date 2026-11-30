import mongoose from 'mongoose';
import { revalidatePath, revalidateTag } from 'next/cache';
import connectToDatabase from '@/lib/mongodb';
import Order from '@/lib/models/Order';
import User from '@/lib/models/User';
import RewardTransaction from '@/lib/models/RewardTransaction';
import { restoreStockForOrder } from '@/lib/db/stock.service';
import { canCustomerCancelOrder } from '@/lib/cancellationUtils';

async function resolveIdentifiers(sessionUserId: string): Promise<string[]> {
    const identifiers = new Set<string>([sessionUserId]);
    const userOr: Record<string, unknown>[] = [{ clerkId: sessionUserId }];
    if (mongoose.Types.ObjectId.isValid(sessionUserId)) {
        userOr.push({ _id: sessionUserId });
    }
    const userDoc = await User.findOne({ $or: userOr }).select('_id clerkId').lean();
    if (userDoc) {
        identifiers.add(String(userDoc._id));
        if (userDoc.clerkId) identifiers.add(String(userDoc.clerkId));
    }
    return Array.from(identifiers);
}

export interface CancelCustomerOrderResult {
    ok: boolean;
    status: number;
    error?: string;
    order?: Record<string, unknown>;
}

/**
 * Immediately cancels a customer's order while it is strictly in "pending" status.
 * Once OMS confirms an order (status !== 'pending'), cancellation is rejected with 409 Conflict.
 */
export async function cancelPendingCustomerOrder(params: {
    orderId?: string | null;
    orderNumber?: string | null;
    sessionUserId?: string | null;
    guestPhone?: string | null;
    reason: string;
    productId?: string | null;
    productName?: string | null;
}): Promise<CancelCustomerOrderResult> {
    const cleanReason = typeof params.reason === 'string' ? params.reason.trim() : '';
    if (cleanReason.length < 5) {
        return {
            ok: false,
            status: 400,
            error: 'Please explain why you want to cancel this order (minimum 5 characters).',
        };
    }
    if (cleanReason.length > 500) {
        return {
            ok: false,
            status: 400,
            error: 'Cancellation reason must be 500 characters or fewer.',
        };
    }

    await connectToDatabase();

    let orderDoc = null;
    if (params.orderId && mongoose.Types.ObjectId.isValid(params.orderId)) {
        orderDoc = await Order.findOne({ _id: params.orderId, isDeleted: { $ne: true } }).lean();
    } else if (params.orderNumber && typeof params.orderNumber === 'string') {
        orderDoc = await Order.findOne({
            orderNumber: params.orderNumber.trim(),
            isDeleted: { $ne: true },
        }).lean();
    } else {
        return { ok: false, status: 400, error: 'Order identifier is required.' };
    }

    if (!orderDoc) {
        return { ok: false, status: 404, error: 'Order not found.' };
    }

    // Strict ownership verification: session user OR verified guest phone suffix
    const identifiers = params.sessionUserId ? await resolveIdentifiers(params.sessionUserId) : [];
    const matchesUser = Boolean(orderDoc.userId && identifiers.includes(String(orderDoc.userId)));

    const providedDigits = (params.guestPhone || '').replace(/\D/g, '');
    const orderDigits = (orderDoc.shippingPhone || '').replace(/\D/g, '');
    const matchesGuest = Boolean(
        !orderDoc.userId &&
            providedDigits.length >= 8 &&
            orderDigits.length >= 8 &&
            orderDigits.endsWith(providedDigits.slice(-8))
    );

    if (!matchesUser && !matchesGuest) {
        return {
            ok: false,
            status: 403,
            error: 'You do not have permission to cancel this order.',
        };
    }

    const eligibility = canCustomerCancelOrder(orderDoc);
    if (!eligibility.allowed) {
        return {
            ok: false,
            status: 409,
            error: eligibility.message || 'This order can no longer be cancelled.',
        };
    }

    // Resolve optional product reference inside this order
    let resolvedProductName: string | null = params.productName?.trim().slice(0, 140) || null;
    if (params.productId && mongoose.Types.ObjectId.isValid(params.productId)) {
        const matchedItem = (orderDoc.orderItems || []).find(
            (item) => String(item.productId) === String(params.productId)
        );
        if (matchedItem) {
            resolvedProductName = resolvedProductName || matchedItem.productName || null;
        }
    }

    const now = new Date();
    const storedReason = resolvedProductName
        ? `${cleanReason} (Product: ${resolvedProductName})`
        : cleanReason;
    const historyNote = `Cancelled by customer${
        resolvedProductName ? ` (from product: ${resolvedProductName})` : ''
    }: ${cleanReason}`;

    // Atomically transition from "pending" -> "cancelled" so concurrent OMS confirmation races fail closed
    const updated = await Order.findOneAndUpdate(
        {
            _id: orderDoc._id,
            isDeleted: { $ne: true },
            status: 'pending',
        },
        {
            $set: {
                status: 'cancelled',
                cancelledAt: now,
                cancellationReason: storedReason,
            },
            $push: {
                statusHistory: {
                    status: 'cancelled',
                    note: historyNote,
                    createdAt: now,
                },
            },
        },
        { new: true }
    ).lean();

    if (!updated) {
        return {
            ok: false,
            status: 409,
            error: 'This order has already been confirmed or modified and can no longer be cancelled.',
        };
    }

    // Atomically restore stock once if previously deducted
    const stockClaim = await Order.findOneAndUpdate(
        {
            _id: updated._id,
            stockDeducted: true,
            stockRestored: { $ne: true },
        },
        { $set: { stockRestored: true } },
        { new: false }
    );

    if (stockClaim && Array.isArray(stockClaim.orderItems) && stockClaim.orderItems.length > 0) {
        try {
            await restoreStockForOrder(
                stockClaim.orderItems.map((it) => ({
                    productId: it.productId,
                    sizeId: it.sizeId || null,
                    sizeLabel: it.sizeLabel || null,
                    quantity: it.quantity,
                    productName: it.productName,
                })),
                {
                    orderId: updated._id,
                    reference: `Customer cancelled order #${updated.orderNumber}`,
                    reason: 'order_cancelled',
                }
            );
        } catch (stockErr) {
            console.error('[Customer Cancel] Stock restore failed:', stockErr);
        }
    }

    // Reverse any earned rewards idempotently
    if (updated.userId) {
        try {
            const earnTx = await RewardTransaction.findOne({ orderId: String(updated._id), type: 'earn' });
            if (earnTx) {
                const existingRev = await RewardTransaction.findOne({
                    orderId: String(updated._id),
                    type: 'reverse',
                });
                if (!existingRev) {
                    await RewardTransaction.create({
                        userId: String(updated.userId),
                        points: -Math.abs(earnTx.points),
                        type: 'reverse',
                        orderId: String(updated._id),
                        eligibleAmount: earnTx.eligibleAmount,
                        description: `Order #${updated.orderNumber} customer cancellation reversal`,
                    });
                }
            }
        } catch (rErr) {
            console.error('[Customer Cancel] Reward reversal error:', rErr);
        }
    }

    try {
        const revalidateTagFn = revalidateTag as unknown as (
            tag: string,
            profile?: string | { expire?: number }
        ) => void;
        revalidateTagFn('orders', { expire: 0 });
        revalidateTagFn('products', { expire: 0 });
        revalidatePath('/account/orders');
        revalidatePath(`/account/orders/${String(orderDoc._id)}`);
        revalidatePath('/track');
    } catch {
        // Ignore cleanly outside request context
    }

    return {
        ok: true,
        status: 200,
        order: updated as unknown as Record<string, unknown>,
    };
}
