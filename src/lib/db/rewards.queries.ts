import connectToDatabase from '@/lib/mongodb';
import RewardTransaction, { IRewardTransaction } from '@/lib/models/RewardTransaction';
import Order from '@/lib/models/Order';
import User from '@/lib/models/User';
import SiteSetting from '@/lib/models/SiteSetting';
import {
    calculateTierProgress,
    formatMemberId,
    REWARD_TIERS,
    RewardTier,
    TierProgressResult,
    CarouselTier,
    annotateTiersForCarousel,
} from '@/lib/rewardsConfig';

export async function getStoredRewardsConfig(): Promise<{ tiers: RewardTier[]; pointsPer100BDT: number }> {
    try {
        const doc = await SiteSetting.findOne({ key: 'rewards_settings' }).lean();
        if (doc && (doc as any).value) {
            const val = (doc as any).value;
            return {
                tiers: Array.isArray(val.tiers) && val.tiers.length > 0 ? val.tiers : REWARD_TIERS,
                pointsPer100BDT: Number(val.pointsPer100BDT) || 1,
            };
        }
    } catch {}
    return { tiers: REWARD_TIERS, pointsPer100BDT: 1 };
}

export interface UserRewardSummary extends TierProgressResult {
    memberId: string;
    pendingPoints: number;
    lifetimePoints: number;
    spendablePoints: number;
    expiryWarning: string | null;
    tiers: CarouselTier[];
}

export interface UserRewardHistoryItem {
    id: string;
    type: 'earn' | 'reverse' | 'redeem' | 'expire' | 'adjust' | 'earned' | 'redeemed' | 'expired' | 'adjusted';
    points: number;
    description: string;
    orderId?: string | null;
    eligibleAmount?: number;
    createdAt: string;
    expiresAt?: string | null;
}

/**
 * Calculates a user's reward summary:
 * - Sums ledger points (from RewardTransaction collection).
 * - Computes lifetime points = earned - reversed.
 * - Computes pending points from in-flight orders ('pending', 'confirmed', 'processing', 'shipped', 'in_transit').
 * - Computes tier ladder progress across the 7 tiers.
 */
export async function getUserRewardSummary(userId: string): Promise<UserRewardSummary> {
    await connectToDatabase();

    // 1. Fetch user to check clerkId and mongoId
    const userDoc = await User.findOne({
        $or: [
            { clerkId: userId },
            ...(userId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: userId }] : []),
        ],
    }).lean();

    const userIdentifiers = [userId];
    if (userDoc) {
        if (userDoc.clerkId && !userIdentifiers.includes(userDoc.clerkId)) {
            userIdentifiers.push(userDoc.clerkId);
        }
        if (userDoc._id && !userIdentifiers.includes(String(userDoc._id))) {
            userIdentifiers.push(String(userDoc._id));
        }
    }

    // 2. Fetch ledger transactions for this user
    const transactions = await RewardTransaction.find({
        userId: { $in: userIdentifiers },
    }).lean() as unknown as IRewardTransaction[];

    let earnedPoints = 0;
    let reversedPoints = 0;
    let redeemedPoints = 0;
    const existingEarnedOrderIds = new Set<string>();

    for (const tx of transactions) {
        if (tx.type === 'earn') {
            earnedPoints += Math.abs(tx.points);
            if (tx.orderId) existingEarnedOrderIds.add(String(tx.orderId));
        } else if (tx.type === 'reverse') {
            reversedPoints += Math.abs(tx.points);
        } else if (tx.type === 'redeem' || tx.type === 'expire') {
            redeemedPoints += Math.abs(tx.points);
        } else if (tx.type === 'adjust') {
            if (tx.points >= 0) earnedPoints += tx.points;
            else reversedPoints += Math.abs(tx.points);
        }
    }

    // 3. Reconcile with any delivered orders that may not yet have a ledger row
    const { tiers: activeTiers, pointsPer100BDT } = await getStoredRewardsConfig();

    const deliveredOrders = await Order.find({
        userId: { $in: userIdentifiers },
        status: 'delivered',
        isDeleted: { $ne: true },
    }).select('orderNumber subtotal discountAmount total createdAt').lean();

    let unrecordedDeliveredPoints = 0;
    for (const ord of (deliveredOrders as any[])) {
        const ordId = String(ord.orderNumber || ord._id);
        if (!existingEarnedOrderIds.has(ordId) && !existingEarnedOrderIds.has(String(ord._id))) {
            const subtotal = Number(ord.subtotal || ord.total || 0);
            const discount = Number(ord.discountAmount || 0);
            const eligible = Math.max(0, subtotal - discount);
            const pts = Math.floor((eligible / 100) * pointsPer100BDT);
            unrecordedDeliveredPoints += pts;
        }
    }

    const lifetimePoints = Math.max(0, (earnedPoints + unrecordedDeliveredPoints) - reversedPoints);
    const spendablePoints = Math.max(0, lifetimePoints - redeemedPoints);

    // 4. Compute pending points from in-flight orders (never written to ledger, estimate only)
    const inFlightOrders = await Order.find({
        userId: { $in: userIdentifiers },
        status: { $in: ['pending', 'confirmed', 'processing', 'shipped', 'in_transit'] },
        isDeleted: { $ne: true },
    }).select('subtotal discountAmount total').lean();

    let pendingPoints = 0;
    for (const ord of (inFlightOrders as any[])) {
        const subtotal = Number(ord.subtotal || ord.total || 0);
        const discount = Number(ord.discountAmount || 0);
        const eligible = Math.max(0, subtotal - discount);
        pendingPoints += Math.floor((eligible / 100) * pointsPer100BDT);
    }

    // 5. Calculate tier progress with pending points consideration
    const progress = calculateTierProgress(lifetimePoints, activeTiers, pendingPoints);

    // 6. Check points expiry
    let expiryWarning: string | null = null;
    const now = new Date();
    const expiringTx = transactions.find(tx => tx.expiresAt && new Date(tx.expiresAt) > now);
    if (expiringTx && expiringTx.expiresAt) {
        const expDate = new Date(expiringTx.expiresAt);
        const formatted = expDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
        expiryWarning = `${expiringTx.points} points will expire on ${formatted}`;
    }

    // 7. Compute tier unlock dates from chronological earn transactions
    const sortedEarnTx = [...transactions]
        .filter(t => t.type === 'earn' || (t.type === 'adjust' && t.points > 0))
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const tierUnlockDates: Record<string, string> = {};
    if (userDoc?.createdAt) {
        tierUnlockDates['bronze'] = new Date(userDoc.createdAt).toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric'
        });
    }

    let runningEarned = 0;
    for (const tx of sortedEarnTx) {
        runningEarned += Math.abs(tx.points);
        for (const tier of activeTiers) {
            if (!tierUnlockDates[tier.key] && runningEarned >= tier.minPoints) {
                tierUnlockDates[tier.key] = new Date(tx.createdAt).toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric', year: 'numeric'
                });
            }
        }
    }

    const carouselTiers = annotateTiersForCarousel(lifetimePoints, activeTiers, tierUnlockDates);

    return {
        ...progress,
        memberId: formatMemberId(userId),
        lifetimePoints,
        spendablePoints,
        pendingPoints,
        expiryWarning,
        tiers: carouselTiers,
    };
}

/**
 * Returns rewards transaction history for a user.
 */
export async function getUserRewardHistory(userId: string): Promise<UserRewardHistoryItem[]> {
    await connectToDatabase();

    const userDoc = await User.findOne({
        $or: [
            { clerkId: userId },
            ...(userId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: userId }] : []),
        ],
    }).lean();

    const userIdentifiers = [userId];
    if (userDoc) {
        if (userDoc.clerkId && !userIdentifiers.includes(userDoc.clerkId)) {
            userIdentifiers.push(userDoc.clerkId);
        }
        if (userDoc._id && !userIdentifiers.includes(String(userDoc._id))) {
            userIdentifiers.push(String(userDoc._id));
        }
    }

    const transactions = await RewardTransaction.find({
        userId: { $in: userIdentifiers },
    })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean() as unknown as IRewardTransaction[];

    const items: UserRewardHistoryItem[] = transactions.map(tx => ({
        id: String(tx._id),
        type: tx.type,
        points: tx.type === 'reverse' ? -Math.abs(tx.points) : tx.points,
        description: tx.description,
        orderId: tx.orderId ? String(tx.orderId) : null,
        eligibleAmount: tx.eligibleAmount,
        createdAt: tx.createdAt ? new Date(tx.createdAt).toISOString() : new Date().toISOString(),
        expiresAt: tx.expiresAt ? new Date(tx.expiresAt).toISOString() : null,
    }));

    return items;
}

/**
 * Idempotently awards reward points when an order status becomes 'delivered'.
 * - 1 point per ৳100 of eligible amount (subtotal - discountAmount, excluding shipping).
 * - Round down per order (Math.floor).
 * - Only logged-in customers earn points (order.userId present).
 */
export async function awardDeliveredOrderPoints(orderId: string): Promise<{ awarded: number; alreadyAwarded?: boolean }> {
    await connectToDatabase();

    const order = await Order.findById(orderId).lean() as any;
    if (!order) return { awarded: 0 };

    if (!order.userId) {
        // Guest order or no logged-in user linked
        return { awarded: 0 };
    }

    // Check if points already awarded for this order
    const existing = await RewardTransaction.findOne({
        orderId: String(order._id),
        type: 'earn',
    });
    if (existing) {
        return { awarded: existing.points, alreadyAwarded: true };
    }

    const subtotal = Number(order.subtotal || order.total || 0);
    const discount = Number(order.discountAmount || 0);
    const eligibleAmount = Math.max(0, subtotal - discount);
    const { pointsPer100BDT } = await getStoredRewardsConfig();
    const points = Math.floor((eligibleAmount / 100) * pointsPer100BDT);

    if (points <= 0) {
        return { awarded: 0 };
    }

    try {
        await RewardTransaction.create({
            userId: String(order.userId),
            points,
            type: 'earn',
            orderId: String(order._id),
            eligibleAmount,
            description: `Delivered order #${order.orderNumber} reward`,
        });
        return { awarded: points };
    } catch (err: any) {
        if (err.code === 11000) {
            // Duplicate key on { orderId: 1, type: 1 } -> idempotent return
            const dup = await RewardTransaction.findOne({ orderId: String(order._id), type: 'earn' });
            return { awarded: dup ? dup.points : points, alreadyAwarded: true };
        }
        throw err;
    }
}

/**
 * Idempotently reverses reward points when an order is cancelled or refunded.
 */
export async function reverseOrderPoints(
    orderId: string,
    reason = 'Order cancelled/refunded',
    refundRatio = 1
): Promise<{ reversed: number; alreadyReversed?: boolean }> {
    await connectToDatabase();

    const order = await Order.findById(orderId).lean() as any;
    if (!order || !order.userId) return { reversed: 0 };

    const earnTx = await RewardTransaction.findOne({
        orderId: String(order._id),
        type: 'earn',
    });
    if (!earnTx) return { reversed: 0 };

    // Check if reversal already recorded
    const existingReverse = await RewardTransaction.findOne({
        orderId: String(order._id),
        type: 'reverse',
    });
    if (existingReverse) {
        return { reversed: existingReverse.points, alreadyReversed: true };
    }

    const ratio = Math.min(1, Math.max(0, refundRatio));
    const pointsToReverse = Math.round(Math.abs(earnTx.points) * ratio);
    if (pointsToReverse <= 0) return { reversed: 0 };

    try {
        await RewardTransaction.create({
            userId: String(order.userId),
            points: -pointsToReverse,
            type: 'reverse',
            orderId: String(order._id),
            eligibleAmount: Math.round(earnTx.eligibleAmount * ratio),
            description: `${reason} for order #${order.orderNumber}`,
        });
        return { reversed: pointsToReverse };
    } catch (err: any) {
        if (err.code === 11000) {
            const dup = await RewardTransaction.findOne({ orderId: String(order._id), type: 'reverse' });
            return { reversed: dup ? Math.abs(dup.points) : pointsToReverse, alreadyReversed: true };
        }
        throw err;
    }
}
