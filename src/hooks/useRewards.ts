'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { RewardTier, TierName, TierKey, CarouselTier } from '@/lib/rewardsConfig';

export interface RewardsSummary {
    memberId: string;
    lifetimePoints: number;
    spendablePoints: number;
    points: number;
    tierKey: TierKey;
    tier: TierName;
    nextTierKey: TierKey | null;
    nextTier: TierName | null;
    pointsIntoTier: number;
    tierRange: number;
    pointsToNextTier: number;
    amountToNextTier: number;
    earnedPercent: number;
    pendingPercent: number;
    totalBarPercent: number;
    progressPercent: number;
    isTopTier: boolean;
    pendingPoints: number;
    willPromoteOnDelivery: boolean;
    nextTierAfterDelivery?: string | null;
    expiryWarning?: string | null;
    currentTier: RewardTier;
    nextTierConfig?: RewardTier | null;
    tiers: CarouselTier[];
}

let cachedSummary: RewardsSummary | null = null;
let lastFetchTime = 0;
const CACHE_TTL = 15000; // 15 seconds

/**
 * Global cache invalidation utility.
 * Clears the in-memory rewards cache and notifies all mounted useRewards hooks to re-fetch immediately.
 */
export function invalidateRewardsCache() {
    cachedSummary = null;
    lastFetchTime = 0;
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('rewards:invalidate'));
    }
}

export function useRewards(
    overrideTier?: string | null,
    overridePoints?: number | string | null,
    overridePending?: number | string | null
) {
    const [summary, setSummary] = useState<RewardsSummary | null>(() => {
        if (!overrideTier && !overridePoints && overridePending === undefined && cachedSummary && Date.now() - lastFetchTime < CACHE_TTL) {
            return cachedSummary;
        }
        return null;
    });
    const [loading, setLoading] = useState<boolean>(!summary);
    const [error, setError] = useState<string | null>(null);
    const isFetchingRef = useRef(false);
    const hasSummaryRef = useRef(Boolean(summary));

    const fetchSummary = useCallback(async (forced = false) => {
        if (isFetchingRef.current) return;
        if (!forced && !overrideTier && !overridePoints && overridePending === undefined && cachedSummary && Date.now() - lastFetchTime < CACHE_TTL) {
            hasSummaryRef.current = true;
            setSummary(cachedSummary);
            setLoading(false);
            return;
        }

        try {
            isFetchingRef.current = true;
            if (!hasSummaryRef.current) setLoading(true);
            setError(null);

            const query = new URLSearchParams();
            if (overrideTier) query.set('tier', overrideTier);
            if (overridePoints !== undefined && overridePoints !== null) query.set('points', String(overridePoints));
            if (overridePending !== undefined && overridePending !== null) query.set('pending', String(overridePending));

            const res = await fetch(`/api/rewards?${query.toString()}`, {
                headers: { 'Cache-Control': 'no-cache' },
            });

            if (!res.ok) {
                throw new Error('Failed to load rewards');
            }

            const data = await res.json();
            if (data.success) {
                hasSummaryRef.current = true;
                setSummary(data);
                if (!overrideTier && !overridePoints && overridePending === undefined) {
                    cachedSummary = data;
                    lastFetchTime = Date.now();
                }
            } else {
                throw new Error(data.error || 'Failed to load rewards');
            }
        } catch (err: any) {
            setError(err?.message || 'Failed to load rewards');
        } finally {
            setLoading(false);
            isFetchingRef.current = false;
        }
    }, [overrideTier, overridePoints, overridePending]);

    // Initial fetch
    useEffect(() => {
        fetchSummary();
    }, [fetchSummary]);

    // Revalidate on window focus or explicit cache invalidation
    useEffect(() => {
        const onFocus = () => {
            fetchSummary(true);
        };
        const onInvalidate = () => {
            fetchSummary(true);
        };
        window.addEventListener('focus', onFocus);
        window.addEventListener('rewards:invalidate', onInvalidate);
        return () => {
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('rewards:invalidate', onInvalidate);
        };
    }, [fetchSummary]);

    const mutate = () => fetchSummary(true);

    return { summary, loading, error, mutate };
}
