import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getUserRewardSummary } from '@/lib/db/rewards.queries';
import {
    REWARD_TIERS,
    calculateTierProgress,
    getTierByPoints,
    formatMemberId,
    TierName,
    annotateTiersForCarousel,
} from '@/lib/rewardsConfig';

export async function GET(req: NextRequest) {
    try {
        const { userId } = await auth();
        const searchParams = req.nextUrl.searchParams;
        const previewTier = searchParams.get('tier');
        const previewPointsParam = searchParams.get('points');
        const previewPendingParam = searchParams.get('pending');
        const isPreview = searchParams.get('preview') === '1';

        let effectiveUserId = userId;
        const isDev = process.env.NODE_ENV === 'development';

        // Dev-only preview fallback ONLY when ?preview=1 is explicitly requested
        if (!effectiveUserId && isDev && isPreview) {
            effectiveUserId = 'preview_mugdho';
        }

        if (!effectiveUserId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        const parsePendingInput = (val: string | null): number => {
            if (val === null || isNaN(Number(val))) return 0;
            const num = Number(val);
            // If passed an amount in taka (e.g. 10279 from checkout), normalize to points: floor(amount / 100)
            return num >= 600 ? Math.floor(num / 100) : Math.max(0, Math.floor(num));
        };

        let summary;
        if (isDev && effectiveUserId === 'preview_mugdho') {
            let points = 0; // Default for new user is 0 points (Bronze)
            const pending = parsePendingInput(previewPendingParam);

            if (previewPointsParam !== null && !isNaN(Number(previewPointsParam))) {
                points = Number(previewPointsParam);
            } else if (previewTier) {
                const lower = previewTier.toLowerCase().replace(/_/g, ' ');
                if (lower.includes('silver')) points = 150;
                else if (lower.includes('gold')) points = 460;
                else if (lower.includes('diamond')) points = 1020;
                else if (lower.includes('platinum')) points = 2100;
                else if (lower.includes('vip') && !lower.includes('black')) points = 4200;
                else if (lower.includes('black') || lower.includes('centia')) points = 7500;
                else points = 45; // bronze with points
            }

            const progress = calculateTierProgress(points, REWARD_TIERS, pending);
            summary = {
                ...progress,
                memberId: formatMemberId(effectiveUserId),
                lifetimePoints: points,
                spendablePoints: points,
                pendingPoints: pending,
                expiryWarning: null,
                tiers: REWARD_TIERS,
            };
        } else {
            summary = await getUserRewardSummary(effectiveUserId);
        }

        const activeTiers =
            Array.isArray(summary.tiers) && summary.tiers.length > 0 ? summary.tiers : REWARD_TIERS;

        let pendingPoints = summary.pendingPoints;
        let hasPreviewOverride = false;
        if (isDev && previewPendingParam !== null && !isNaN(Number(previewPendingParam))) {
            pendingPoints = parsePendingInput(previewPendingParam);
            hasPreviewOverride = true;
        }

        // Allow previewing specific tier or points via query params in dev only
        if (isDev && previewPointsParam !== null && !isNaN(Number(previewPointsParam))) {
            const points = Number(previewPointsParam);
            const progress = calculateTierProgress(points, activeTiers, pendingPoints);
            summary = {
                ...summary,
                ...progress,
                lifetimePoints: points,
                spendablePoints: points,
                pendingPoints,
            };
            hasPreviewOverride = true;
        } else if (isDev && previewTier) {
            const lower = previewTier.toLowerCase().replace(/_/g, ' ');
            const matchedTier = activeTiers.find(t =>
                t.key.toLowerCase() === previewTier.toLowerCase() ||
                t.name.toLowerCase() === lower ||
                (lower.includes('black') && t.key === 'centia_black')
            );
            if (matchedTier) {
                let points = matchedTier.minPoints;
                if (matchedTier.nextTierKey) {
                    const nextT = activeTiers.find(t => t.key === matchedTier.nextTierKey);
                    if (nextT) {
                        points = Math.round(matchedTier.minPoints + (nextT.minPoints - matchedTier.minPoints) * 0.4);
                    }
                } else {
                    points = matchedTier.minPoints + 1500;
                }
                const progress = calculateTierProgress(points, activeTiers, pendingPoints);
                summary = {
                    ...summary,
                    ...progress,
                    lifetimePoints: points,
                    spendablePoints: points,
                    pendingPoints,
                };
                hasPreviewOverride = true;
            }
        }

        const finalProgress = hasPreviewOverride
            ? calculateTierProgress(summary.lifetimePoints, activeTiers, pendingPoints)
            : summary;
        const currentTier = finalProgress.currentTier;
        const nextTierConfig = finalProgress.nextTier;

        return NextResponse.json({
            success: true,
            lifetimePoints: summary.lifetimePoints,
            spendablePoints: summary.spendablePoints,
            points: summary.lifetimePoints,
            tierKey: currentTier.key,
            tier: currentTier.name,
            nextTierKey: nextTierConfig ? nextTierConfig.key : null,
            nextTier: nextTierConfig ? nextTierConfig.name : null,
            pointsIntoTier: finalProgress.pointsIntoTier,
            tierRange: finalProgress.tierRange,
            pointsToNextTier: finalProgress.pointsToNextTier,
            amountToNextTier: finalProgress.amountToNextTier,
            earnedPercent: finalProgress.earnedPercent,
            pendingPercent: finalProgress.pendingPercent,
            totalBarPercent: finalProgress.totalBarPercent,
            progressPercent: finalProgress.earnedPercent,
            isTopTier: finalProgress.isTopTier,
            willPromoteOnDelivery: finalProgress.willPromoteOnDelivery,
            nextTierAfterDelivery: finalProgress.nextTierAfterDelivery ? finalProgress.nextTierAfterDelivery.name : null,
            memberId: summary.memberId,
            pendingPoints,
            expiryWarning: summary.expiryWarning,
            currentTier,
            nextTierConfig,
            tiers:
                !hasPreviewOverride && Array.isArray(summary.tiers) && (summary.tiers[0] as any)?.status
                    ? summary.tiers
                    : annotateTiersForCarousel(summary.lifetimePoints, activeTiers),
        });
    } catch (err) {
        console.error('Error fetching rewards summary:', err);
        return NextResponse.json({ error: 'Failed to fetch rewards summary' }, { status: 500 });
    }
}
