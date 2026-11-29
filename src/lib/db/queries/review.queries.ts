"use server";

import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import Review from '@/lib/models/Review';
import User from '@/lib/models/User';
import Order from '@/lib/models/Order';
import Address from '@/lib/models/Address';
import { isUserAdmin } from '@/lib/authUtils';
import { recalculateProductRating } from './helpers';
import type { ReviewData } from './types';

/**
 * Securely derives user session from Clerk authentication on the server.
 * Never trusts client-supplied identifiers alone.
 */
async function getSessionUser(testAuthUser?: { userId: string; role?: string; email?: string }): Promise<{ userId: string; role?: string; email?: string } | null> {
    const isTestRuntime = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);
    if (isTestRuntime && testAuthUser && testAuthUser.userId) {
        return testAuthUser;
    }
    try {
        const { auth, currentUser } = await import('@clerk/nextjs/server');
        const session = await auth();
        if (session && session.userId) {
            let email: string | undefined;
            let role: string | undefined;
            try {
                const clerkUser = await currentUser();
                email = clerkUser?.primaryEmailAddress?.emailAddress;
                role = (clerkUser?.publicMetadata?.role as string) || undefined;
            } catch {}
            return { userId: session.userId, role, email };
        }
    } catch {
        // Fallback for non-Clerk or isolated environments
    }
    return null;
}

async function resolveAuthorIdentifiers(sessionUserId: string): Promise<{
    user: { _id?: unknown; role?: string; status?: string; email?: string; clerkId?: string | null; fullName?: string | null; displayName?: string | null; phone?: string | null } | null;
    authorIds: string[];
}> {
    const isMongoId = mongoose.Types.ObjectId.isValid(sessionUserId);
    const queryOr: Record<string, unknown>[] = [{ clerkId: sessionUserId }, { email: sessionUserId }];
    if (isMongoId) {
        queryOr.push({ _id: sessionUserId });
    }
    const user = await User.findOne({ $or: queryOr })
        .select('role status email clerkId fullName displayName phone')
        .lean();
    const authorIds = [sessionUserId];
    if (user) {
        if (user.clerkId && !authorIds.includes(user.clerkId)) authorIds.push(user.clerkId);
        if (user._id && !authorIds.includes(String(user._id))) authorIds.push(String(user._id));
    }
    return { user, authorIds };
}

export async function getProductReviews(productId: string): Promise<ReviewData[]> {
    await connectToDatabase();
    // Exclude soft-deleted or unapproved reviews
    const reviews = await Review.find({
        productId,
        isApproved: true,
        isDeleted: { $ne: true },
        status: { $nin: ['deleted', 'hidden'] },
    })
        .sort({ createdAt: -1 })
        .lean();

    // Batch lookup missing reviewer names & locations in bulk queries (avoids N+1 per review)
    const missingNameUserIds = new Set<string>();
    const missingLocationUserIds = new Set<string>();
    for (const r of reviews) {
        const uid = r.userId ? String(r.userId) : '';
        if (!uid) continue;
        if (!(r as any).userName && !(r as any).user_name) missingNameUserIds.add(uid);
        if (!(r as any).location) missingLocationUserIds.add(uid);
    }

    const allMissingIds = Array.from(new Set([...missingNameUserIds, ...missingLocationUserIds]));
    const userNameMap = new Map<string, string>();
    const locationMap = new Map<string, string>();

    if (allMissingIds.length > 0) {
        try {
            const mongoIds = allMissingIds.filter(id => mongoose.Types.ObjectId.isValid(id));
            const [users, addresses, orders] = await Promise.all([
                User.find({
                    $or: [
                        { clerkId: { $in: allMissingIds } },
                        { email: { $in: allMissingIds } },
                        ...(mongoIds.length > 0 ? [{ _id: { $in: mongoIds } }] : []),
                    ],
                }).select('clerkId email displayName fullName').lean(),
                missingLocationUserIds.size > 0
                    ? Address.find({ userId: { $in: Array.from(missingLocationUserIds) } })
                          .sort({ isDefault: -1 })
                          .select('userId city state')
                          .lean()
                    : Promise.resolve([]),
                Order.find({ userId: { $in: allMissingIds } })
                    .select('userId shippingName billingName shippingCity')
                    .lean(),
            ]);

            for (const u of users) {
                const name = u.displayName || u.fullName || null;
                if (!name) continue;
                if (u.clerkId) userNameMap.set(u.clerkId, name);
                if (u.email) userNameMap.set(u.email, name);
                if (u._id) userNameMap.set(String(u._id), name);
            }
            for (const addr of addresses) {
                const loc = addr.city || addr.state || null;
                if (loc && addr.userId && !locationMap.has(String(addr.userId))) {
                    locationMap.set(String(addr.userId), loc);
                }
            }
            for (const ord of orders) {
                const uid = ord.userId ? String(ord.userId) : '';
                if (!uid) continue;
                const ordName = ord.shippingName || ord.billingName || null;
                if (ordName && !userNameMap.has(uid)) userNameMap.set(uid, ordName);
                if (ord.shippingCity && !locationMap.has(uid)) locationMap.set(uid, ord.shippingCity);
            }
        } catch (batchErr) {
            console.error('Error batch-loading reviewer info:', batchErr);
        }
    }

    const result: ReviewData[] = [];
    for (const review of reviews) {
        const uid = review.userId ? String(review.userId) : '';
        let reviewerName = (review as any).userName || (review as any).user_name || (uid ? userNameMap.get(uid) : null) || null;
        const reviewerLocation = (review as any).location || (uid ? locationMap.get(uid) : null) || null;

        // Rare fallback: Clerk API only if still missing a name for a Clerk userId
        if (!reviewerName && uid.startsWith('user_')) {
            try {
                const { clerkClient } = await import('@clerk/nextjs/server');
                const client = await clerkClient();
                const clerkUser = await client.users.getUser(uid);
                if (clerkUser) {
                    const fullName = `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim();
                    reviewerName = fullName || clerkUser.username || clerkUser.firstName || null;
                }
            } catch {
                // Clerk API fallback optional
            }
        }

        const updatesToPersist: Record<string, unknown> = {};
        if (reviewerName && !(review as any).userName) updatesToPersist.userName = reviewerName;
        if (reviewerLocation && !(review as any).location) updatesToPersist.location = reviewerLocation;
        if (Object.keys(updatesToPersist).length > 0) {
            Review.findByIdAndUpdate(review._id, updatesToPersist).catch(() => {});
        }

        result.push({
            id: String(review._id),
            product_id: String(review.productId),
            user_id: String(review.userId),
            rating: review.rating,
            title: review.title,
            body: review.body,
            is_verified: review.isVerified,
            helpful_count: review.helpfulCount,
            created_at: review.createdAt.toISOString(),
            user_name: reviewerName || 'Customer',
            location: reviewerLocation || null,
            images: (review.images || []).map((img: any) => ({
                url: img.url,
                altText: img.altText || null,
                sortOrder: img.sortOrder || 0,
            })),
        });
    }

    return result;
}

export async function submitReview(data: {
    productId?: string;
    product_id?: string;
    userId?: string;
    user_id?: string;
    userName?: string | null;
    user_name?: string | null;
    orderItemId?: string;
    rating: number;
    title?: string;
    body: string;
    location?: string | null;
    images?: { url: string; altText?: string | null; sortOrder?: number }[];
    testAuthUser?: { userId: string; role?: string; email?: string };
}): Promise<{ error: string | null; reviewId?: string; isVerified?: boolean; status?: number }> {
    await connectToDatabase();
    try {
        // Enforce server session - unauthenticated or anonymous posting is prohibited
        const sessionUser = await getSessionUser(data.testAuthUser);
        if (!sessionUser || !sessionUser.userId || sessionUser.userId === 'dev-guest-user') {
            return { error: 'Authentication required. Please log in to write a review.', status: 401 };
        }

        const userId = sessionUser.userId;
        const productId = data.productId || data.product_id || '';
        if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
            return { error: 'Valid Product ID is required', status: 400 };
        }

        const ratingNum = Number(data.rating);
        if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
            return { error: 'Rating must be an integer between 1 and 5.', status: 400 };
        }

        const cleanBody = typeof data.body === 'string' ? data.body.trim() : '';
        if (!cleanBody || cleanBody.length > 5000) {
            return { error: 'Review body must be between 1 and 5000 characters.', status: 400 };
        }

        if (data.images && data.images.length > 5) {
            return { error: 'You can upload a maximum of 5 images per review.', status: 400 };
        }

        // Fetch user from DB to resolve user identifiers and verify verified name
        const user = await User.findOne({
            $or: [
                { clerkId: userId },
                ...(mongoose.Types.ObjectId.isValid(userId) ? [{ _id: userId }] : [])
            ]
        }).select('clerkId email fullName displayName phone status').lean();

        if (user?.status === 'suspended') {
            return { error: 'Your account has been suspended.', status: 403 };
        }

        const userIdentifiers = [userId];
        if (user) {
            if (user.clerkId) userIdentifiers.push(user.clerkId);
            if (user._id) userIdentifiers.push(String(user._id));
        }

        // Enforce one review per user per product
        const existingReview = await Review.findOne({
            productId,
            userId: { $in: userIdentifiers },
            isDeleted: { $ne: true },
            status: { $nin: ['deleted'] },
        });

        if (existingReview) {
            return { error: 'You have already reviewed this product. You can edit your existing review instead.' };
        }

        const productMatch: Record<string, unknown>[] = [{ 'orderItems.productId': productId }];
        if (mongoose.Types.ObjectId.isValid(productId)) {
            productMatch.push({ 'orderItems.productId': new mongoose.Types.ObjectId(productId) });
        }

        const userMatch: Record<string, unknown>[] = [{ userId: { $in: userIdentifiers } }];
        if (user?.email) {
            userMatch.push({ guestEmail: user.email.toLowerCase() });
        }
        if (user?.phone) {
            userMatch.push({ guestPhone: user.phone });
        }

        const orderFilter: Record<string, unknown> = {
            $and: [
                { $or: userMatch },
                { $or: productMatch },
                { status: { $in: ['confirmed', 'processing', 'shipped', 'in_transit', 'delivered'] } },
                ...(data.orderItemId && mongoose.Types.ObjectId.isValid(data.orderItemId)
                    ? [{ 'orderItems._id': new mongoose.Types.ObjectId(data.orderItemId) }]
                    : []),
            ],
        };

        const hasPurchased = await Order.exists(orderFilter);
        const isVerified = Boolean(hasPurchased);

        let reviewerLocation = data.location?.trim() || null;
        if (!reviewerLocation) {
            try {
                const addr = await Address.findOne({ userId }).sort({ isDefault: -1 }).select('city state').lean();
                if (addr?.city || addr?.state) {
                    reviewerLocation = addr.city || addr.state;
                }
            } catch {}
        }

        const reviewerDisplayName = user?.fullName || user?.displayName || data.userName || data.user_name || "Customer";
        const createdReview = await Review.create({
            productId,
            userId,
            userName: reviewerDisplayName,
            location: reviewerLocation,
            orderItemId: data.orderItemId || null,
            rating: ratingNum,
            title: data.title?.trim() || null,
            body: cleanBody,
            isVerified,
            isApproved: true,
            status: 'active',
            isDeleted: false,
            images: data.images || [],
        });

        // Recalculate product rating
        await recalculateProductRating(productId);

        return { error: null, reviewId: String(createdReview._id), isVerified };
    } catch (err) {
        console.error('Error submitting review:', err);
        return { error: err instanceof Error ? err.message : 'Failed to submit review' };
    }
}

export async function voteHelpfulReview({
    reviewId,
    testAuthUser,
}: {
    reviewId: string;
    testAuthUser?: { userId: string; role?: string; email?: string };
}): Promise<{ error: string | null; helpfulCount?: number; status?: number }> {
    await connectToDatabase();
    try {
        const sessionUser = await getSessionUser(testAuthUser);
        if (!sessionUser || !sessionUser.userId || sessionUser.userId === 'dev-guest-user') {
            return { error: 'Authentication required to vote on reviews.', status: 401 };
        }

        if (!reviewId || !mongoose.Types.ObjectId.isValid(reviewId)) {
            return { error: 'Invalid review ID', status: 400 };
        }

        const existing = await Review.findById(reviewId).select('userId isDeleted status helpfulVoterIds').lean();
        if (!existing || existing.isDeleted || existing.status === 'deleted') {
            return { error: 'Review not found', status: 404 };
        }
        const { authorIds } = await resolveAuthorIdentifiers(sessionUser.userId);
        if (authorIds.includes(String(existing.userId))) {
            return { error: 'You cannot vote on your own review.', status: 400 };
        }

        const review = await Review.findOneAndUpdate(
            {
                _id: reviewId,
                isDeleted: { $ne: true },
                status: { $ne: 'deleted' },
                helpfulVoterIds: { $ne: sessionUser.userId },
            },
            {
                $addToSet: { helpfulVoterIds: sessionUser.userId },
                $inc: { helpfulCount: 1 },
            },
            { new: true }
        ).select('helpfulCount');

        if (!review) {
            return { error: 'You have already marked this review as helpful.', status: 409 };
        }
        return { error: null, helpfulCount: review.helpfulCount };
    } catch (err) {
        console.error('Error voting review helpful:', err);
        return { error: err instanceof Error ? err.message : 'Failed to register helpful vote' };
    }
}

/**
 * Safe Review Deletion & Soft-Delete Authorization System
 *
 * Requirements:
 * 1. Author can delete their own review only.
 * 2. Store admins/moderators can remove any review.
 * 3. Unauthorized customers cannot delete others' reviews (403).
 * 4. Unauthenticated users cannot delete (401).
 * 5. Derives user securely from server session/token (never trusts raw client userId).
 * 6. Soft delete keeps audit trail (who, when, why).
 * 7. Storage cleanup removes unlinked review images from disk.
 * 8. Product average rating & count are recalculated immediately.
 */
async function cleanupReviewUploadFiles(images: Array<{ url?: string | null }>): Promise<void> {
    for (const img of images) {
        if (img?.url && img.url.startsWith('/uploads/')) {
            try {
                const fileName = path.basename(img.url);
                const diskPath = path.join(process.cwd(), 'public', 'uploads', fileName);
                if (fs.existsSync(diskPath)) {
                    await fs.promises.unlink(diskPath);
                }
            } catch (unlinkErr) {
                console.error('Error deleting review image file from storage:', unlinkErr);
            }
        }
    }
}

export async function deleteReview(params: {
    reviewId: string;
    userId?: string;
    reason?: string;
    testAuthUser?: { userId: string; role?: string; email?: string };
}): Promise<{ error: string | null; status?: number }> {
    await connectToDatabase();
    try {
        // 1. Authenticate user from session
        const sessionUser = await getSessionUser(params.testAuthUser);
        if (!sessionUser || !sessionUser.userId) {
            return { error: 'Authentication required. Please sign in to remove a review.', status: 401 };
        }

        if (!params.reviewId || !mongoose.Types.ObjectId.isValid(params.reviewId)) {
            return { error: 'Invalid review ID', status: 400 };
        }

        const sessionUserId = sessionUser.userId;

        // 2. Fetch target review
        const review = await Review.findById(params.reviewId);
        if (!review || review.isDeleted || review.status === 'deleted') {
            return { error: 'Review not found', status: 404 };
        }

        // 3. Determine permissions
        // Resolve author IDs: sessionUserId, clerkId, and Mongo _id
        const isMongoId = mongoose.Types.ObjectId.isValid(sessionUserId);
        const queryOr: any[] = [{ clerkId: sessionUserId }, { email: sessionUserId }];
        if (isMongoId) {
            queryOr.push({ _id: sessionUserId });
        }
        const user = await User.findOne({ $or: queryOr }).select('role status email clerkId').lean();
        if (user?.status === 'suspended') {
            return { error: 'Your account has been suspended.', status: 403 };
        }
        const authorIds = [sessionUserId];
        if (user) {
            if (user.clerkId) authorIds.push(user.clerkId);
            if (user._id) authorIds.push(String(user._id));
        }

        const isAuthor = authorIds.includes(String(review.userId));
        let isAdmin = false;

        // Check if role is admin via session or DB
        if (sessionUser.role === 'admin' || sessionUser.role === 'superadmin') {
            isAdmin = true;
        } else if (isUserAdmin({ userId: sessionUserId, email: sessionUser.email, role: sessionUser.role })) {
            isAdmin = true;
        } else if (user && (user.role === 'admin' || (user.role as string) === 'superadmin' || isUserAdmin({ userId: sessionUserId, email: user.email, role: user.role }))) {
            isAdmin = true;
        }

        if (!isAuthor && !isAdmin) {
            return { error: 'Forbidden: You do not have permission to delete this review.', status: 403 };
        }

        // 4. Soft Delete: preserve audit trail
        const removedImages = [...(review.images || [])];
        review.isDeleted = true;
        review.status = 'deleted';
        review.deletedAt = new Date();
        review.deletedBy = sessionUserId;
        review.deletionReason = params.reason || (isAdmin && !isAuthor ? 'Removed by store moderator' : 'Removed by author');
        review.images = [] as any;

        await review.save();

        // 5. Clean up associated image files from local disk storage after DB commit
        await cleanupReviewUploadFiles(removedImages);

        // 6. Recalculate product rating & review count
        await recalculateProductRating(String(review.productId));

        return { error: null, status: 200 };
    } catch (err) {
        console.error('Error deleting review:', err);
        return { error: err instanceof Error ? err.message : 'Failed to delete review', status: 500 };
    }
}

/**
 * Edit existing review with server-side author verification
 */
export async function updateReview(data: {
    reviewId: string;
    userId?: string;
    rating: number;
    title?: string;
    body: string;
    location?: string | null;
    images?: { url: string; altText?: string | null; sortOrder?: number }[];
    testAuthUser?: { userId: string; role?: string; email?: string };
}): Promise<{ error: string | null; status?: number }> {
    await connectToDatabase();
    try {
        const sessionUser = await getSessionUser(data.testAuthUser);
        if (!sessionUser || !sessionUser.userId) {
            return { error: 'Authentication required. Please sign in to edit your review.', status: 401 };
        }

        if (!data.reviewId || !mongoose.Types.ObjectId.isValid(data.reviewId)) {
            return { error: 'Invalid review ID', status: 400 };
        }

        const ratingNum = Number(data.rating);
        if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
            return { error: 'Rating must be an integer between 1 and 5.', status: 400 };
        }

        const cleanBody = typeof data.body === 'string' ? data.body.trim() : '';
        if (!cleanBody || cleanBody.length > 5000) {
            return { error: 'Review body must be between 1 and 5000 characters.', status: 400 };
        }

        const review = await Review.findById(data.reviewId);
        if (!review || review.isDeleted || review.status === 'deleted') {
            return { error: 'Review not found', status: 404 };
        }

        // A user can edit ONLY their own review (supports both Clerk ID and legacy Mongo _id)
        const { user: authorUser, authorIds } = await resolveAuthorIdentifiers(sessionUser.userId);
        if (authorUser?.status === 'suspended') {
            return { error: 'Your account has been suspended.', status: 403 };
        }
        if (!authorIds.includes(String(review.userId))) {
            return { error: 'Forbidden: You can only edit your own review.', status: 403 };
        }

        if (data.images && data.images.length > 5) {
            return { error: 'You can upload a maximum of 5 images per review.', status: 400 };
        }

        const newImages = data.images || [];
        const newUrls = new Set(newImages.map(img => img.url));
        const oldImages = review.images || [];
        const removedImages = data.images !== undefined ? oldImages.filter(img => !newUrls.has(img.url)) : [];

        review.rating = ratingNum;
        review.title = data.title?.trim() || null;
        review.body = cleanBody;
        if (data.location !== undefined) {
            review.location = data.location?.trim() || null;
        }
        if (data.images !== undefined) {
            review.images = (newImages as any);
        }
        await review.save();

        // Delete removed images from storage only after DB save succeeds
        if (removedImages.length > 0) {
            await cleanupReviewUploadFiles(removedImages);
        }

        await recalculateProductRating(String(review.productId));

        return { error: null, status: 200 };
    } catch (err) {
        console.error('Error updating review:', err);
        return { error: err instanceof Error ? err.message : 'Failed to update review', status: 500 };
    }
}

/**
 * Report review to admin moderation queue
 */
export async function reportReview(params: {
    reviewId: string;
    reason: 'spam' | 'offensive' | 'fake' | 'irrelevant';
    details?: string;
    testAuthUser?: { userId: string };
}): Promise<{ error: string | null; status?: number }> {
    await connectToDatabase();
    try {
        const sessionUser = await getSessionUser(params.testAuthUser);
        if (!sessionUser || !sessionUser.userId) {
            return { error: 'Authentication required. Please sign in to report a review.', status: 401 };
        }

        const validReasons = ['spam', 'offensive', 'fake', 'irrelevant'];
        if (!validReasons.includes(params.reason)) {
            return { error: 'Invalid report reason. Allowed reasons: spam, offensive, fake, irrelevant.', status: 400 };
        }

        if (!params.reviewId || !mongoose.Types.ObjectId.isValid(params.reviewId)) {
            return { error: 'Invalid review ID', status: 400 };
        }

        const review = await Review.findById(params.reviewId);
        if (!review || review.isDeleted || review.status === 'deleted') {
            return { error: 'Review not found.', status: 404 };
        }

        // Author cannot report their own review
        const { authorIds } = await resolveAuthorIdentifiers(sessionUser.userId);
        if (authorIds.includes(String(review.userId))) {
            return { error: 'You cannot report your own review.', status: 400 };
        }

        // Check if user already reported this review
        const alreadyReported = (review.reports || []).some(r => r.userId === sessionUser.userId);
        if (!alreadyReported) {
            review.reports.push({
                userId: sessionUser.userId,
                reason: params.reason,
                details: params.details?.trim() || null,
                createdAt: new Date(),
            } as any);
            review.reportCount = review.reports.length;
            review.isReported = true;
            await review.save();
        }

        return { error: null, status: 200 };
    } catch (err) {
        console.error('Error reporting review:', err);
        return { error: err instanceof Error ? err.message : 'Failed to submit review report', status: 500 };
    }
}
