import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import User from '@/lib/models/User';
import Guest from '@/lib/models/Guest';
import { normalizePhoneNumber } from '@/lib/phone';

export interface CheckoutGuardResult {
    allowed: boolean;
    action: 'allow' | 'hold' | 'block';
    reason?: string;
}

/**
 * Cross-App Order & Suspension Guard for Storefront Checkout.
 * Checks:
 * 1. Suspended registered user in User collection
 * 2. Suspended guest phone record in Guest collection
 * 3. OMS Order Guard rules in the shared `blockedentities` collection
 */
export async function evaluateCheckoutGuard(params: {
    userId?: string | null;
    phone?: string | null;
    ip?: string | null;
}): Promise<CheckoutGuardResult> {
    await connectToDatabase();

    const { userId, phone, ip } = params;

    // 1. Registered account suspension check
    if (userId && userId !== 'guest') {
        const userOr: Record<string, unknown>[] = [{ clerkId: userId }];
        if (mongoose.Types.ObjectId.isValid(userId)) {
            userOr.push({ _id: userId });
        }
        const userDoc = await User.findOne({ $or: userOr }).select('status').lean();
        if (userDoc?.status === 'suspended') {
            return {
                allowed: false,
                action: 'block',
                reason: 'Your account has been suspended. Please contact support.',
            };
        }
    }

    const normalizedPhone = normalizePhoneNumber(phone || '');
    const trimmedPhone = (phone || '').trim();

    // 2. Guest record suspension check
    const phoneCandidates = Array.from(new Set([normalizedPhone, trimmedPhone].filter(Boolean) as string[]));
    if (phoneCandidates.length > 0) {
        const suspendedGuest = await Guest.findOne({
            phone: { $in: phoneCandidates },
            status: 'suspended',
        }).select('_id').lean();

        if (suspendedGuest) {
            return {
                allowed: false,
                action: 'block',
                reason: 'This phone number is currently restricted from placing orders. Please contact support.',
            };
        }
    }

    // 3. Shared OMS BlockedEntity blacklist/hold check (read directly to avoid duplicating OMS model files)
    try {
        const db = mongoose.connection.db;
        if (db) {
            const orConditions: Record<string, unknown>[] = [];
            if (phoneCandidates.length > 0) {
                orConditions.push({ type: 'phone', value: { $in: phoneCandidates } });
            }
            if (ip && ip.trim() && ip.trim() !== 'unknown' && ip.trim() !== '127.0.0.1') {
                orConditions.push({ type: 'ip', value: ip.trim() });
            }

            if (orConditions.length > 0) {
                const now = new Date();
                const rules = await db
                    .collection('blockedentities')
                    .find({
                        isActive: true,
                        $or: orConditions,
                        $and: [
                            {
                                $or: [
                                    { expiresAt: null },
                                    { expiresAt: { $exists: false } },
                                    { expiresAt: { $gt: now } },
                                ],
                            },
                        ],
                    })
                    .toArray();

                if (rules.length > 0) {
                    const matchedRule =
                        rules.find((r) => r.action === 'block') ||
                        rules.find((r) => r.action === 'hold') ||
                        rules[0];

                    await db
                        .collection('blockedentities')
                        .updateOne(
                            { _id: matchedRule._id },
                            { $inc: { hitCount: 1 }, $set: { lastHitAt: now } }
                        )
                        .catch(() => {});

                    if (matchedRule.action === 'block') {
                        return {
                            allowed: false,
                            action: 'block',
                            reason: 'Your order could not be placed due to security restrictions. Please contact support.',
                        };
                    }

                    if (matchedRule.action === 'hold') {
                        return {
                            allowed: true,
                            action: 'hold',
                            reason: String(matchedRule.reason || 'Flagged by OMS Order Guard for manual verification'),
                        };
                    }
                }
            }
        }
    } catch (err) {
        console.warn('[CheckoutGuard] Failed to query blockedentities:', err);
    }

    return { allowed: true, action: 'allow' };
}
