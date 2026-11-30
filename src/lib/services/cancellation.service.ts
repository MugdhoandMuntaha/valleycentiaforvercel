import mongoose from 'mongoose';
import { revalidatePath, revalidateTag } from 'next/cache';
import connectToDatabase from '@/lib/mongodb';
import Order from '@/lib/models/Order';
import SiteSetting from '@/lib/models/SiteSetting';
import User from '@/lib/models/User';
import RewardTransaction from '@/lib/models/RewardTransaction';
import { restoreStockForOrder } from '@/lib/db/stock.service';
import {
    canCustomerRequestCancellation,
    clampCancellationWindowMinutes,
} from '@/lib/cancellationUtils';

export const CANCELLATION_SLA_SETTING_KEY = 'cancellation_sla';

export async function getCancellationAutoCancelMinutes(): Promise<number> {
    await connectToDatabase();
    try {
        const setting = await SiteSetting.findOne({ key: CANCELLATION_SLA_SETTING_KEY }).lean();
        const val = setting?.value as { autoCancelMinutes?: unknown } | undefined;
        if (val && val.autoCancelMinutes !== undefined) {
            return clampCancellationWindowMinutes(val.autoCancelMinutes);
        }
    } catch {
        // fallback cleanly below
    }
    return clampCancellationWindowMinutes(process.env.CANCELLATION_AUTO_CANCEL_MINUTES);
}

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

/**
 * Automatically cancels any pending orders whose customer cancellation request SLA deadline has elapsed.
 * Guarded atomically per order so concurrent cron/read callers never double-cancel or double-restore stock.
 */
export async function processExpiredCancellationRequests(
    extraFilter: Record<string, unknown> = {}
): Promise<{ processedCount: number; cancelledOrderNumbers: string[] }> {
    await connectToDatabase();
    const now = new Date();

    const candidates = await Order.find({
        ...extraFilter,
        isDeleted: { $ne: true },
        status: 'pending',
        'cancellationRequest.status': 'pending',
        'cancellationRequest.deadlineAt': { $lte: now },
    })
        .select('_id orderNumber')
        .limit(100)
        .lean();

    if (candidates.length === 0) {
        return { processedCount: 0, cancelledOrderNumbers: [] };
    }

    const cancelledOrderNumbers: string[] = [];

    for (const cand of candidates) {
        const claimed = await Order.findOneAndUpdate(
            {
                _id: cand._id,
                isDeleted: { $ne: true },
                status: 'pending',
                'cancellationRequest.status': 'pending',
                'cancellationRequest.deadlineAt': { $lte: now },
            },
            {
                $set: {
                    status: 'cancelled',
                    cancelledAt: now,
                    'cancellationRequest.status': 'auto_cancelled',
                    'cancellationRequest.resolvedAt': now,
                    'cancellationRequest.resolvedBy': 'system:auto-cancel-sla',
                    'cancellationRequest.resolutionNote':
                        'Automatically cancelled because OMS admin SLA time limit elapsed',
                },
            },
            { new: true }
        );

        if (!claimed) continue;

        const customerReason =
            claimed.cancellationRequest?.reason ||
            'Customer requested cancellation (auto-cancelled after OMS SLA elapsed)';

        await Order.updateOne(
            { _id: claimed._id },
            {
                $set: {
                    cancellationReason: claimed.cancellationReason || customerReason,
                },
                $push: {
                    statusHistory: {
                        status: 'cancelled',
                        note: `[Auto-Cancel SLA] Order automatically cancelled after OMS review window expired. Customer reason: ${customerReason}`,
                        createdAt: now,
                    },
                },
            }
        );

        // Atomically restore stock once if previously deducted
        const stockClaim = await Order.findOneAndUpdate(
            {
                _id: claimed._id,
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
                        orderId: claimed._id,
                        reference: `Auto-cancel SLA for #${claimed.orderNumber}`,
                        reason: 'order_cancelled',
                    }
                );
            } catch (stockErr) {
                console.error('[Cancellation Auto-Cancel] Stock restore failed:', stockErr);
            }
        }

        // Reverse any earned rewards idempotently
        if (claimed.userId) {
            try {
                const earnTx = await RewardTransaction.findOne({ orderId: String(claimed._id), type: 'earn' });
                if (earnTx) {
                    const existingRev = await RewardTransaction.findOne({
                        orderId: String(claimed._id),
                        type: 'reverse',
                    });
                    if (!existingRev) {
                        await RewardTransaction.create({
                            userId: String(claimed.userId),
                            points: -Math.abs(earnTx.points),
                            type: 'reverse',
                            orderId: String(claimed._id),
                            eligibleAmount: earnTx.eligibleAmount,
                            description: `Order #${claimed.orderNumber} auto-cancelled reversal`,
                        });
                    }
                }
            } catch (rErr) {
                console.error('[Cancellation Auto-Cancel] Reward reversal error:', rErr);
            }
        }

        cancelledOrderNumbers.push(claimed.orderNumber);
    }

    if (cancelledOrderNumbers.length > 0) {
        try {
            const revalidateTagFn = revalidateTag as unknown as (
                tag: string,
                profile?: string | { expire?: number }
            ) => void;
            revalidateTagFn('orders', { expire: 0 });
            revalidateTagFn('products', { expire: 0 });
            revalidatePath('/account/orders');
            revalidatePath('/track');
        } catch {
            // Safe ignore outside Next request context (e.g. unit tests)
        }
    }

    return {
        processedCount: cancelledOrderNumbers.length,
        cancelledOrderNumbers,
    };
}

export interface SubmitCancellationResult {
    ok: boolean;
    status: number;
    error?: string;
    autoCancelMinutes?: number;
    order?: Record<string, unknown>;
}

/**
 * Customer submits a cancellation request while the order is strictly in "pending" status.
 * Once OMS confirms an order, cancellation & cancellation requests are blocked.
 */
export async function submitCustomerCancellationRequest(params: {
    orderId?: string | null;
    orderNumber?: string | null;
    sessionUserId?: string | null;
    guestPhone?: string | null;
    reason: string;
    productId?: string | null;
    productName?: string | null;
}): Promise<SubmitCancellationResult> {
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

    // Resolve target order first
    let orderDoc = null;
    if (params.orderId && mongoose.Types.ObjectId.isValid(params.orderId)) {
        await processExpiredCancellationRequests({ _id: new mongoose.Types.ObjectId(params.orderId) });
        orderDoc = await Order.findOne({ _id: params.orderId, isDeleted: { $ne: true } }).lean();
    } else if (params.orderNumber && typeof params.orderNumber === 'string') {
        const cleanNum = params.orderNumber.trim();
        await processExpiredCancellationRequests({ orderNumber: cleanNum });
        orderDoc = await Order.findOne({ orderNumber: cleanNum, isDeleted: { $ne: true } }).lean();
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
            error: 'You do not have permission to request cancellation for this order.',
        };
    }

    const eligibility = canCustomerRequestCancellation(orderDoc);
    if (!eligibility.allowed) {
        return {
            ok: false,
            status: 409,
            error: eligibility.message || 'Order is not eligible for cancellation.',
        };
    }

    // Resolve optional product reference inside this order
    let resolvedProductId: mongoose.Types.ObjectId | null = null;
    let resolvedProductName: string | null = params.productName?.trim().slice(0, 140) || null;
    if (params.productId && mongoose.Types.ObjectId.isValid(params.productId)) {
        const matchedItem = (orderDoc.orderItems || []).find(
            (item) => String(item.productId) === String(params.productId)
        );
        if (matchedItem) {
            resolvedProductId = new mongoose.Types.ObjectId(params.productId);
            resolvedProductName = resolvedProductName || matchedItem.productName || null;
        }
    }

    const autoCancelMinutes = await getCancellationAutoCancelMinutes();
    const now = new Date();
    const deadlineAt = new Date(now.getTime() + autoCancelMinutes * 60_000);

    const historyNote = `Customer requested cancellation${
        resolvedProductName ? ` (item: ${resolvedProductName})` : ''
    }: ${cleanReason} (OMS deadline: ${autoCancelMinutes} min)`;

    const updated = await Order.findOneAndUpdate(
        {
            _id: orderDoc._id,
            isDeleted: { $ne: true },
            status: 'pending',
            $or: [
                { cancellationRequest: { $exists: false } },
                { cancellationRequest: null },
                { 'cancellationRequest.status': { $in: [null, 'none', 'rejected'] } },
            ],
        },
        {
            $set: {
                cancellationRequest: {
                    status: 'pending',
                    reason: cleanReason,
                    productId: resolvedProductId,
                    productName: resolvedProductName,
                    requestedAt: now,
                    deadlineAt,
                    resolvedAt: null,
                    resolvedBy: null,
                    resolutionNote: null,
                },
            },
            $push: {
                statusHistory: {
                    status: 'cancellation_requested',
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
            error: 'Order status changed or a cancellation request is already active. Please refresh.',
        };
    }

    try {
        const revalidateTagFn = revalidateTag as unknown as (
            tag: string,
            profile?: string | { expire?: number }
        ) => void;
        revalidateTagFn('orders', { expire: 0 });
        revalidatePath('/account/orders');
        revalidatePath(`/account/orders/${String(orderDoc._id)}`);
        revalidatePath('/track');
    } catch {
        // Ignore cleanly outside request context
    }

    return {
        ok: true,
        status: 200,
        autoCancelMinutes,
        order: updated as unknown as Record<string, unknown>,
    };
}
