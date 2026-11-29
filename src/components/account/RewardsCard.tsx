'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
    Shield,
    Sparkles,
    Diamond,
    Crown,
    ChevronRight,
    ChevronLeft,
    AlertCircle,
    Award,
    Gem,
    CheckCircle,
    Lock,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useRewards } from '@/hooks/useRewards';
import {
    REWARD_TIERS,
    TierName,
    TierKey,
    CarouselTier,
    annotateTiersForCarousel,
} from '@/lib/rewardsConfig';
import GiftBoxAnimation from './GiftBoxAnimation';

interface RewardsCardProps {
    userName?: string;
    overrideTier?: TierName | null;
    showNavigationButtons?: boolean;
    className?: string;
}

export default function RewardsCard({
    userName,
    overrideTier = null,
    showNavigationButtons = true,
    className = '',
}: RewardsCardProps) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, profile } = useAuth();

    const queryTier = typeof window !== 'undefined'
        ? (new URLSearchParams(window.location.search).get('tier') as TierName | null)
        : null;
    const effectiveTier = overrideTier || queryTier;
    const { summary, loading, error, mutate } = useRewards(effectiveTier);

    const isRewardsPage = pathname === '/account/rewards';
    const displayName = userName || profile?.display_name || user?.displayName || user?.fullName || 'Valued Member';
    const initials = displayName
        .split(' ')
        .map((w: string) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'VC';

    // Reward moment trigger when points increase
    const [justEarned, setJustEarned] = useState(false);
    const prevPointsRef = useRef<number | null>(null);

    useEffect(() => {
        if (summary?.lifetimePoints !== undefined) {
            if (prevPointsRef.current !== null && summary.lifetimePoints > prevPointsRef.current) {
                setJustEarned(true);
                const timer = setTimeout(() => setJustEarned(false), 2400);
                return () => clearTimeout(timer);
            }
            prevPointsRef.current = summary.lifetimePoints;
        }
    }, [summary?.lifetimePoints]);

    const getTierIcon = (nameOrKey: string, size = 16) => {
        const val = nameOrKey.toLowerCase();
        if (val.includes('bronze')) return <Shield size={size} />;
        if (val.includes('silver')) return <Shield size={size} />;
        if (val.includes('gold')) return <Sparkles size={size} />;
        if (val.includes('diamond')) return <Diamond size={size} />;
        if (val.includes('platinum')) return <Award size={size} />;
        if (val.includes('vip') && !val.includes('black')) return <Crown size={size} />;
        if (val.includes('black') || val.includes('centia')) return <Gem size={size} />;
        return <Shield size={size} />;
    };

    // 1. Data mapping & Tiers
    const lifetimePoints = summary?.lifetimePoints ?? summary?.points ?? 0;
    const tiers: CarouselTier[] = (summary?.tiers && summary.tiers.length > 0)
        ? summary.tiers
        : annotateTiersForCarousel(lifetimePoints, REWARD_TIERS);

    const currentTierIndex = Math.max(0, tiers.findIndex(t => t.isCurrent || t.status === 'active' || t.key === summary?.tierKey));
    const tierConfig = summary?.currentTier || tiers[currentTierIndex] || REWARD_TIERS[0];
    const nextTierConfig = summary?.nextTierConfig || (summary?.nextTier ? tiers.find(t => t.name === summary.nextTier) || REWARD_TIERS.find(t => t.name === summary.nextTier) : null);
    const memberId = summary?.memberId || 'VC •••• ----';
    const isTopTier = summary?.isTopTier ?? (tierConfig.key === 'centia_black');

    const tierRange = summary?.tierRange ?? (nextTierConfig ? Math.max(1, nextTierConfig.minPoints - tierConfig.minPoints) : 1);
    const pointsIntoTier = summary?.pointsIntoTier ?? Math.max(0, lifetimePoints - tierConfig.minPoints);
    const pointsToNext = summary?.pointsToNextTier ?? (nextTierConfig ? Math.max(0, nextTierConfig.minPoints - lifetimePoints) : 0);
    const amountToNext = summary?.amountToNextTier ?? (pointsToNext * 100);

    const earnedPercent = isTopTier ? 100 : (summary?.earnedPercent ?? Math.min(100, Math.max(0, Math.round((pointsIntoTier / tierRange) * 100))));
    const pendingPoints = summary?.pendingPoints ?? 0;
    const pendingPercent = isTopTier ? 0 : (summary?.pendingPercent ?? Math.min(100 - earnedPercent, Math.max(0, Math.round((pendingPoints / tierRange) * 100))));
    const totalBarPercent = Math.min(100, earnedPercent + pendingPercent);

    const willPromote = summary?.willPromoteOnDelivery ?? false;
    const nextTierAfterDelivery = summary?.nextTierAfterDelivery;
    const expiryWarning = summary?.expiryWarning;

    // 2. Carousel Active State, Scrolling Detection, and Session Memory
    const [activeIndex, setActiveIndex] = useState<number>(() => {
        if (typeof window !== 'undefined') {
            const saved = sessionStorage.getItem('vc_rewards_card_slide_idx');
            if (saved !== null && !isNaN(Number(saved))) {
                const idx = Number(saved);
                if (idx >= 0 && idx < tiers.length) return idx;
            }
        }
        return currentTierIndex;
    });

    const [isScrolling, setIsScrolling] = useState(false);
    const [liveAnnouncement, setLiveAnnouncement] = useState('');
    const trackRef = useRef<HTMLDivElement>(null);
    const hasPositionedRef = useRef(false);
    const settleTimerRef = useRef<NodeJS.Timeout | null>(null);
    const scrollEndTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Scroll to target index smoothly or instantly
    const scrollToIndex = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
        const track = trackRef.current;
        if (!track) return;
        const clampedIndex = Math.max(0, Math.min(tiers.length - 1, index));
        const slide = track.children[clampedIndex] as HTMLElement;
        if (slide) {
            slide.scrollIntoView({
                behavior,
                block: 'nearest',
                inline: 'center',
            });
        }
        setActiveIndex(clampedIndex);
        if (typeof window !== 'undefined') {
            sessionStorage.setItem('vc_rewards_card_slide_idx', String(clampedIndex));
        }

        const targetTier = tiers[clampedIndex];
        if (targetTier) {
            let msg = `${targetTier.name} tier, ${clampedIndex + 1} of ${tiers.length}`;
            if (targetTier.isCurrent) msg += ', current tier';
            else if (targetTier.status === 'unlocked') msg += ', unlocked';
            else if (targetTier.status === 'locked') msg += `, locked, ${targetTier.pointsToGo} points to unlock`;
            setLiveAnnouncement(msg);
        }
    }, [tiers]);

    // Position initial current tier instantly with no flash of Bronze
    useEffect(() => {
        const track = trackRef.current;
        if (!track || tiers.length === 0 || hasPositionedRef.current) return;

        let targetIdx = activeIndex;
        if (typeof window !== 'undefined') {
            const saved = sessionStorage.getItem('vc_rewards_card_slide_idx');
            if (saved !== null && !isNaN(Number(saved))) {
                const parsed = Number(saved);
                if (parsed >= 0 && parsed < tiers.length) targetIdx = parsed;
            } else if (currentTierIndex >= 0) {
                targetIdx = currentTierIndex;
            }
        }

        const slide = track.children[targetIdx] as HTMLElement;
        if (slide) {
            slide.scrollIntoView({
                behavior: 'instant' as ScrollBehavior,
                block: 'nearest',
                inline: 'center',
            });
        }
        setActiveIndex(targetIdx);
        hasPositionedRef.current = true;
    }, [tiers, currentTierIndex, activeIndex]);

    // Promotion / tier change: smooth scroll to new current tier
    const prevTierKeyRef = useRef<string | null>(null);
    useEffect(() => {
        if (summary?.tierKey) {
            if (prevTierKeyRef.current !== null && prevTierKeyRef.current !== summary.tierKey) {
                const newIdx = tiers.findIndex(t => t.key === summary.tierKey);
                if (newIdx >= 0) {
                    scrollToIndex(newIdx, 'smooth');
                }
            }
            prevTierKeyRef.current = summary.tierKey;
        }
    }, [summary?.tierKey, tiers, scrollToIndex]);

    // Scroll listener with debounced snap settle detection and scrolling activity pause
    const handleScroll = () => {
        const track = trackRef.current;
        if (!track) return;

        if (!isScrolling) setIsScrolling(true);
        if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
        scrollEndTimerRef.current = setTimeout(() => {
            setIsScrolling(false);
        }, 150);

        if (settleTimerRef.current) {
            clearTimeout(settleTimerRef.current);
        }

        settleTimerRef.current = setTimeout(() => {
            const trackCenter = track.scrollLeft + track.clientWidth / 2;
            let closestIdx = 0;
            let minDiff = Infinity;
            for (let i = 0; i < track.children.length; i++) {
                const child = track.children[i] as HTMLElement;
                const childCenter = child.offsetLeft + child.offsetWidth / 2;
                const diff = Math.abs(childCenter - trackCenter);
                if (diff < minDiff) {
                    minDiff = diff;
                    closestIdx = i;
                }
            }

            if (closestIdx !== activeIndex) {
                setActiveIndex(closestIdx);
                if (typeof window !== 'undefined') {
                    sessionStorage.setItem('vc_rewards_card_slide_idx', String(closestIdx));
                }
                const targetTier = tiers[closestIdx];
                if (targetTier) {
                    let msg = `${targetTier.name} tier, ${closestIdx + 1} of ${tiers.length}`;
                    if (targetTier.isCurrent) msg += ', current tier';
                    else if (targetTier.status === 'unlocked') msg += ', unlocked';
                    else if (targetTier.status === 'locked') msg += `, locked, ${targetTier.pointsToGo} points to unlock`;
                    setLiveAnnouncement(msg);
                }
            }
        }, 140);
    };

    // Desktop Pointer Drag Handlers (8px threshold)
    const pointerStateRef = useRef({
        isDown: false,
        startX: 0,
        startY: 0,
        scrollLeft: 0,
        hasMoved: false,
        pointerId: -1,
    });
    const isDraggingRef = useRef(false);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'touch') return;
        if (e.button !== 0) return;
        const track = trackRef.current;
        if (!track) return;

        pointerStateRef.current = {
            isDown: true,
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: track.scrollLeft,
            hasMoved: false,
            pointerId: e.pointerId,
        };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'touch') return;
        const state = pointerStateRef.current;
        if (!state.isDown) return;
        const track = trackRef.current;
        if (!track) return;

        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;

        if (!state.hasMoved && Math.hypot(dx, dy) > 8) {
            state.hasMoved = true;
            isDraggingRef.current = true;
            try {
                track.setPointerCapture(e.pointerId);
            } catch (_) {}
        }

        if (state.hasMoved) {
            track.scrollLeft = state.scrollLeft - dx;
        }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'touch') return;
        const state = pointerStateRef.current;
        if (!state.isDown) return;
        const track = trackRef.current;
        if (!track) return;

        if (state.hasMoved) {
            try {
                track.releasePointerCapture(e.pointerId);
            } catch (_) {}

            // Settle to nearest card with smooth ease-out
            const trackCenter = track.scrollLeft + track.clientWidth / 2;
            let closestIdx = 0;
            let minDiff = Infinity;
            for (let i = 0; i < track.children.length; i++) {
                const child = track.children[i] as HTMLElement;
                const childCenter = child.offsetLeft + child.offsetWidth / 2;
                const diff = Math.abs(childCenter - trackCenter);
                if (diff < minDiff) {
                    minDiff = diff;
                    closestIdx = i;
                }
            }
            scrollToIndex(closestIdx, 'smooth');

            setTimeout(() => {
                isDraggingRef.current = false;
            }, 100);
        } else {
            isDraggingRef.current = false;
        }

        state.isDown = false;
        state.hasMoved = false;
    };

    const handleClickCapture = (e: React.MouseEvent) => {
        if (isDraggingRef.current) {
            e.preventDefault();
            e.stopPropagation();
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (activeIndex > 0) scrollToIndex(activeIndex - 1);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (activeIndex < tiers.length - 1) scrollToIndex(activeIndex + 1);
        } else if (e.key === 'Home') {
            e.preventDefault();
            scrollToIndex(0);
        } else if (e.key === 'End') {
            e.preventDefault();
            scrollToIndex(tiers.length - 1);
        }
    };

    if (loading && !summary) {
        return (
            <div
                className={`rewards-card-skeleton ${className}`}
                style={{
                    width: '100%',
                    minHeight: 283,
                    borderRadius: 20,
                    background: 'linear-gradient(135deg, #181b20 0%, #22262e 100%)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                    padding: '24px',
                    position: 'relative',
                    overflow: 'hidden',
                    marginBottom: 24,
                }}
                aria-busy="true"
                aria-label="Loading rewards status"
            >
                <div className="skeleton-shimmer" />
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                    <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,255,255,0.08)' }} />
                    <div style={{ flex: 1 }}>
                        <div style={{ width: 140, height: 18, borderRadius: 6, background: 'rgba(255,255,255,0.08)', marginBottom: 8 }} />
                        <div style={{ width: 90, height: 12, borderRadius: 4, background: 'rgba(255,255,255,0.05)' }} />
                    </div>
                </div>
                <div style={{ width: '100%', height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.08)', marginBottom: 12 }} />
                <div style={{ width: 220, height: 12, borderRadius: 4, background: 'rgba(255,255,255,0.05)' }} />
            </div>
        );
    }

    if (error && !summary) {
        return (
            <div
                style={{
                    width: '100%',
                    padding: '20px 24px',
                    borderRadius: 16,
                    background: '#1a1a1a',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 24,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <AlertCircle size={20} color="#ff6b6b" />
                    <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)' }}>Unable to load rewards membership</span>
                </div>
                <button
                    type="button"
                    onClick={() => mutate()}
                    style={{
                        padding: '6px 14px',
                        background: 'rgba(255,255,255,0.12)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 8,
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                    }}
                >
                    Retry
                </button>
            </div>
        );
    }

    return (
        <div
            className={`rewards-carousel-wrapper ${isScrolling ? 'is-scrolling' : ''} ${className}`}
            role="region"
            aria-roledescription="carousel"
            aria-label="Reward tiers"
            onKeyDown={handleKeyDown}
            tabIndex={0}
            style={{
                position: 'relative',
                width: '100%',
                outline: 'none',
                marginBottom: 20,
            }}
        >
            {/* Screen Reader Polite Live Region */}
            <div
                className="sr-only"
                aria-live="polite"
                aria-atomic="true"
                style={{
                    position: 'absolute',
                    width: 1,
                    height: 1,
                    padding: 0,
                    margin: -1,
                    overflow: 'hidden',
                    clip: 'rect(0, 0, 0, 0)',
                    whiteSpace: 'nowrap',
                    border: 0,
                }}
            >
                {liveAnnouncement}
            </div>

            {/* Desktop Previous Arrow Button */}
            <button
                type="button"
                aria-label="Previous tier"
                disabled={activeIndex === 0}
                onClick={(e) => {
                    e.stopPropagation();
                    if (activeIndex > 0) scrollToIndex(activeIndex - 1);
                }}
                className="rewards-carousel-arrow rewards-carousel-arrow-prev"
                style={{
                    position: 'absolute',
                    left: 10,
                    top: 'calc(50% - 14px)',
                    transform: 'translateY(-50%)',
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: 'rgba(15, 23, 42, 0.75)',
                    backdropFilter: 'blur(8px)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: activeIndex === 0 ? 'not-allowed' : 'pointer',
                    zIndex: 10,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                }}
            >
                <ChevronLeft size={18} />
            </button>

            {/* Desktop Next Arrow Button */}
            <button
                type="button"
                aria-label="Next tier"
                disabled={activeIndex === tiers.length - 1}
                onClick={(e) => {
                    e.stopPropagation();
                    if (activeIndex < tiers.length - 1) scrollToIndex(activeIndex + 1);
                }}
                className="rewards-carousel-arrow rewards-carousel-arrow-next"
                style={{
                    position: 'absolute',
                    right: 10,
                    top: 'calc(50% - 14px)',
                    transform: 'translateY(-50%)',
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: 'rgba(15, 23, 42, 0.75)',
                    backdropFilter: 'blur(8px)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: activeIndex === tiers.length - 1 ? 'not-allowed' : 'pointer',
                    zIndex: 10,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                }}
            >
                <ChevronRight size={18} />
            </button>

            {/* Horizontal Scroll Track */}
            <div
                ref={trackRef}
                className="rewards-carousel-track"
                onScroll={handleScroll}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onClickCapture={handleClickCapture}
                style={{
                    display: 'flex',
                    gap: 16,
                    overflowX: 'auto',
                    scrollSnapType: 'x mandatory',
                    scrollbarWidth: 'none',
                    touchAction: 'pan-y pan-x',
                    overscrollBehaviorX: 'contain',
                    WebkitOverflowScrolling: 'touch',
                    cursor: 'grab',
                }}
            >
                {tiers.map((tier, index) => {
                    const isSelected = activeIndex === index;
                    const isDark = tier.theme.isDarkTheme;
                    const isCurrentCard = tier.isCurrent;
                    const isUnlockedCard = tier.status === 'unlocked';
                    const isLockedCard = tier.status === 'locked';

                    // Locked progress calculation
                    const progressTowardTier = tier.minPoints > 0
                        ? Math.min(100, Math.max(0, Math.round((lifetimePoints / tier.minPoints) * 100)))
                        : 100;

                    return (
                        <div
                            key={tier.key}
                            className={`rewards-tier-slide rewards-tier-${tier.key} status-${tier.status}`}
                            role="group"
                            aria-roledescription="slide"
                            aria-label={`${tier.name} tier, ${index + 1} of ${tiers.length}, ${tier.status}${isLockedCard ? `, ${tier.pointsToGo} points to unlock` : ''}`}
                            aria-current={isCurrentCard ? 'true' : undefined}
                            onClick={(e) => {
                                if (isDraggingRef.current) return;
                                if (index !== activeIndex) {
                                    e.stopPropagation();
                                    scrollToIndex(index, 'smooth');
                                }
                            }}
                            style={{
                                flex: '0 0 100%',
                                minWidth: '100%',
                                maxWidth: '100%',
                                boxSizing: 'border-box',
                                scrollSnapAlign: 'center',
                                scrollSnapStop: 'always',
                            }}
                        >
                            <section
                                className={`rewards-membership-card rewards-card-${tier.key}`}
                                style={{
                                    width: '100%',
                                    minHeight: 283,
                                    borderRadius: 20,
                                    background: tier.theme.bgGradient,
                                    border: `1px solid ${tier.theme.cardBorder}`,
                                    boxShadow: isDark
                                        ? '0 10px 30px -5px rgba(0,0,0,0.35), 0 4px 12px rgba(0,0,0,0.15)'
                                        : '0 10px 30px -5px rgba(0,0,0,0.12), 0 4px 12px rgba(0,0,0,0.06)',
                                    position: 'relative',
                                    overflow: 'hidden',
                                    color: tier.theme.textColor,
                                    fontFamily: "'Inter', sans-serif",
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    cursor: isCurrentCard && !isRewardsPage ? 'pointer' : 'default',
                                    filter: isLockedCard ? 'saturate(0.85)' : 'none',
                                    userSelect: 'none',
                                }}
                                onClick={() => {
                                    if (isCurrentCard && !isRewardsPage && !isDraggingRef.current && isSelected) {
                                        router.push('/account/rewards');
                                    }
                                }}
                            >
                                {/* Diagonal Shine Sweep — Only on Current Card when selected */}
                                {isCurrentCard && isSelected && !isScrolling && (
                                    <div className="card-shine-sweep" aria-hidden="true" />
                                )}

                                {/* Inner Content Layout with subtle fade */}
                                <div
                                    className="rewards-card-inner"
                                    style={{
                                        position: 'relative',
                                        zIndex: 1,
                                        padding: '24px 26px 20px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        justifyContent: 'space-between',
                                        height: '100%',
                                        flex: 1,
                                        opacity: isSelected ? 1 : 0.7,
                                        transform: isSelected ? 'scale(1)' : 'scale(0.995)',
                                        transition: 'opacity 180ms ease, transform 180ms ease',
                                    }}
                                >
                                    {/* Top Row: User Avatar & Info (Left) + Badge & Points (Right) */}
                                    <div
                                        className="rewards-card-header"
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 12,
                                            flexWrap: 'wrap',
                                            marginBottom: 10,
                                        }}
                                    >
                                        {/* Left: Avatar & Member Info */}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 160 }}>
                                            <div
                                                className="rewards-avatar-badge"
                                                style={{
                                                    width: 48,
                                                    height: 48,
                                                    borderRadius: '50%',
                                                    background: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                                                    backdropFilter: 'blur(8px)',
                                                    border: isDark ? '1px solid rgba(255, 255, 255, 0.18)' : '1px solid rgba(15, 23, 42, 0.12)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontSize: 17,
                                                    fontWeight: 700,
                                                    color: tier.theme.textColor,
                                                    fontFamily: "'Outfit', sans-serif",
                                                    flexShrink: 0,
                                                    boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                                                }}
                                            >
                                                {initials}
                                            </div>
                                            <div>
                                                <div
                                                    className="rewards-member-name"
                                                    style={{
                                                        fontFamily: "'Outfit', sans-serif",
                                                        fontSize: 17,
                                                        fontWeight: 700,
                                                        color: tier.theme.textColor,
                                                        letterSpacing: '-0.01em',
                                                        lineHeight: 1.2,
                                                    }}
                                                >
                                                    {displayName}
                                                </div>
                                                <div
                                                    className="rewards-member-id"
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 6,
                                                        marginTop: 3,
                                                        fontSize: 11.5,
                                                        color: tier.theme.subtextColor,
                                                    }}
                                                >
                                                    <span
                                                        className="selectable"
                                                        onClick={(e) => e.stopPropagation()}
                                                        style={{
                                                            userSelect: 'text',
                                                            letterSpacing: '0.04em',
                                                            fontFamily: 'monospace',
                                                            cursor: 'text',
                                                        }}
                                                    >
                                                        {memberId}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Right: Badge, Gift Box & Points */}
                                        <div
                                            className="rewards-header-right"
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 12,
                                            }}
                                        >
                                            {/* Gift box animation only on current card (Desktop & Tablet) */}
                                            {isCurrentCard && (
                                                <div className="rewards-giftbox-wrapper rewards-giftbox-desktop">
                                                    <GiftBoxAnimation tier={tier} isOpening={justEarned && isSelected} />
                                                </div>
                                            )}

                                            {/* Tier Badge & Points Block */}
                                            <div
                                                className="rewards-tier-badge-block"
                                                style={{
                                                    textAlign: 'right',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'flex-end',
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '4px 10px',
                                                        borderRadius: 20,
                                                        background: tier.theme.badgeBg,
                                                        backdropFilter: 'blur(6px)',
                                                        border: isDark ? `1px solid ${tier.theme.cardBorder}` : '1px solid rgba(15, 23, 42, 0.15)',
                                                        color: tier.theme.badgeText,
                                                        fontSize: 11.5,
                                                        fontWeight: 700,
                                                        letterSpacing: '0.02em',
                                                        textTransform: 'uppercase',
                                                        marginBottom: 2,
                                                    }}
                                                >
                                                    {getTierIcon(tier.name, 13)}
                                                    <span>{tier.name}</span>
                                                    {isCurrentCard && (
                                                        <span
                                                            style={{
                                                                fontSize: 9,
                                                                fontWeight: 800,
                                                                padding: '1px 5px',
                                                                borderRadius: 4,
                                                                background: isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(15, 23, 42, 0.15)',
                                                                marginLeft: 2,
                                                                letterSpacing: '0.05em',
                                                            }}
                                                        >
                                                            CURRENT
                                                        </span>
                                                    )}
                                                    {isUnlockedCard && (
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 3,
                                                                fontSize: 9,
                                                                fontWeight: 800,
                                                                padding: '1px 5px',
                                                                borderRadius: 4,
                                                                background: 'rgba(34, 197, 94, 0.2)',
                                                                color: '#4ade80',
                                                                marginLeft: 2,
                                                            }}
                                                        >
                                                            <CheckCircle size={9} /> UNLOCKED
                                                        </span>
                                                    )}
                                                    {isLockedCard && (
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 3,
                                                                fontSize: 9,
                                                                fontWeight: 800,
                                                                padding: '1px 5px',
                                                                borderRadius: 4,
                                                                background: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(15, 23, 42, 0.1)',
                                                                color: tier.theme.textColor,
                                                                marginLeft: 2,
                                                            }}
                                                        >
                                                            <Lock size={9} /> LOCKED
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Desktop Points text (hidden on mobile, rendered in card-number middle row instead) */}
                                                <div className="rewards-desktop-points" style={{ fontSize: 21, fontWeight: 800, color: tier.theme.textColor, lineHeight: 1.1 }}>
                                                    {lifetimePoints.toLocaleString()}{' '}
                                                    <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.75 }}>pts</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Mobile-Only Card-Number Style Middle Row (Large Points + Compact Gift Box) */}
                                    <div
                                        className="rewards-mobile-middle-row"
                                        style={{
                                            display: 'none',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            margin: '4px 0 8px',
                                        }}
                                    >
                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontSize: 11, color: tier.theme.subtextColor, textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>
                                                Total Points
                                            </span>
                                            <span style={{ fontSize: 22, fontWeight: 800, color: tier.theme.textColor, lineHeight: 1.1, fontFamily: "'Outfit', sans-serif" }}>
                                                {lifetimePoints.toLocaleString()} <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.8 }}>pts</span>
                                            </span>
                                        </div>

                                        {isCurrentCard && (
                                            <div className="rewards-giftbox-wrapper rewards-giftbox-mobile">
                                                <GiftBoxAnimation tier={tier} isOpening={justEarned && isSelected} />
                                            </div>
                                        )}
                                    </div>

                                    {/* Center: Progress Bar Section */}
                                    <div className="rewards-progress-section" style={{ margin: '8px 0 6px' }}>
                                        {/* State 1: Current Tier */}
                                        {isCurrentCard && (
                                            <>
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        marginBottom: 6,
                                                        fontSize: 12,
                                                    }}
                                                >
                                                    <span style={{ fontWeight: 700, color: tier.theme.textColor, display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        {tier.name}
                                                    </span>
                                                    {!isTopTier && nextTierConfig && (
                                                        <span style={{ color: tier.theme.subtextColor, fontSize: 11.5 }}>
                                                            Next: <strong style={{ color: tier.theme.textAccent, fontWeight: 700 }}>{nextTierConfig.name}</strong> ({nextTierConfig.minPoints.toLocaleString()} pts)
                                                        </span>
                                                    )}
                                                    {isTopTier && (
                                                        <span style={{ color: tier.theme.textAccent, fontSize: 11.5, fontWeight: 700 }}>
                                                            Highest Tier Unlocked
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Progress Track (Single Shared Variable --progress & --pending) */}
                                                <div
                                                    className="rewards-progress-track"
                                                    style={{
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: 10,
                                                        borderRadius: 8,
                                                        background: isDark ? 'rgba(0, 0, 0, 0.35)' : tier.theme.progressBg,
                                                        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        overflow: 'visible',
                                                        ['--progress' as any]: earnedPercent,
                                                        ['--pending' as any]: pendingPercent,
                                                    }}
                                                    role="progressbar"
                                                    aria-valuenow={earnedPercent}
                                                    aria-valuemin={0}
                                                    aria-valuemax={100}
                                                    aria-valuetext={
                                                        isTopTier
                                                            ? `${tier.name} tier, highest tier reached with ${lifetimePoints} points`
                                                            : `${earnedPercent}% progress toward ${nextTierConfig?.name || 'next tier'}, ${pointsToNext} points needed`
                                                    }
                                                >
                                                    {/* Solid Earned Fill Driven by --progress */}
                                                    <div
                                                        className="rewards-progress-fill"
                                                        style={{
                                                            width: `calc(var(--progress, 0) * 1%)`,
                                                            height: '100%',
                                                            borderRadius: pendingPercent > 0 ? '8px 0 0 8px' : 8,
                                                            background: tier.theme.progressFill,
                                                            transition: 'width 850ms cubic-bezier(0.16, 1, 0.3, 1)',
                                                            boxShadow: `0 0 10px ${tier.theme.textAccent}44`,
                                                        }}
                                                    />

                                                    {/* Striped Pending Segment */}
                                                    {pendingPercent > 0 && (
                                                        <div
                                                            className="rewards-progress-pending"
                                                            style={{
                                                                position: 'absolute',
                                                                left: `calc(var(--progress, 0) * 1%)`,
                                                                width: `calc(var(--pending, 0) * 1%)`,
                                                                height: '100%',
                                                                borderRadius: earnedPercent === 0 ? 8 : (totalBarPercent >= 100 ? '0 8px 8px 0' : 0),
                                                                background: isDark
                                                                    ? 'repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.25), rgba(255, 255, 255, 0.25) 6px, rgba(255, 255, 255, 0.08) 6px, rgba(255, 255, 255, 0.08) 12px)'
                                                                    : 'repeating-linear-gradient(45deg, rgba(15, 23, 42, 0.2), rgba(15, 23, 42, 0.2) 6px, rgba(15, 23, 42, 0.06) 6px, rgba(15, 23, 42, 0.06) 12px)',
                                                                transition: 'left 850ms cubic-bezier(0.16, 1, 0.3, 1), width 850ms cubic-bezier(0.16, 1, 0.3, 1)',
                                                            }}
                                                        />
                                                    )}

                                                    {/* Traveling Star Badge */}
                                                    {!isTopTier && (
                                                        <div
                                                            className="rewards-progress-badge"
                                                            aria-hidden="true"
                                                            style={{
                                                                position: 'absolute',
                                                                left: `clamp(11px, calc(var(--progress, 0) * 1%), calc(100% - 11px))`,
                                                                top: '50%',
                                                                width: 20,
                                                                height: 20,
                                                                borderRadius: 5,
                                                                transform: 'translate(-50%, -50%) rotate(45deg)',
                                                                background: nextTierConfig?.theme.progressFill || 'linear-gradient(135deg, #f5c518, #d4a017)',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                boxShadow: '0 2px 5px rgba(0,0,0,0.35)',
                                                                border: isDark ? '1.5px solid #ffffff' : '1.5px solid #0f172a',
                                                                zIndex: 3,
                                                                pointerEvents: 'none',
                                                                transition: 'left 850ms cubic-bezier(0.16, 1, 0.3, 1)',
                                                            }}
                                                        >
                                                            <span style={{ transform: 'rotate(-45deg)', color: '#111', fontSize: 9.5, fontWeight: 900, lineHeight: 1 }}>
                                                                ★
                                                            </span>
                                                        </div>
                                                    )}

                                                    {/* Plain Neutral End Cap */}
                                                    {!isTopTier && (
                                                        <div
                                                            className="rewards-progress-endcap"
                                                            aria-hidden="true"
                                                            style={{
                                                                position: 'absolute',
                                                                right: 0,
                                                                top: '50%',
                                                                transform: 'translateY(-50%)',
                                                                width: 7,
                                                                height: 7,
                                                                borderRadius: '50%',
                                                                background: isDark ? 'rgba(255, 255, 255, 0.35)' : 'rgba(15, 23, 42, 0.35)',
                                                                zIndex: 1,
                                                                pointerEvents: 'none',
                                                            }}
                                                        />
                                                    )}
                                                </div>

                                                {/* Progress Subtext & Pending Line */}
                                                <div
                                                    className="rewards-progress-details"
                                                    style={{
                                                        marginTop: 7,
                                                        display: 'flex',
                                                        alignItems: 'baseline',
                                                        justifyContent: 'space-between',
                                                        flexWrap: 'wrap',
                                                        gap: '4px 8px',
                                                        fontSize: 11.5,
                                                    }}
                                                >
                                                    {!isTopTier && nextTierConfig ? (
                                                        <div style={{ color: tier.theme.textColor, lineHeight: 1.4 }}>
                                                            <span style={{ fontWeight: 700 }}>
                                                                {pointsIntoTier} / {tierRange} points to {nextTierConfig.name}
                                                            </span>
                                                            <span className="rewards-desktop-amount-hint" style={{ color: tier.theme.subtextColor, marginLeft: 6 }}>
                                                                ({pointsToNext.toLocaleString()} more needed • about ৳{amountToNext.toLocaleString()})
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <div style={{ color: tier.theme.textColor, fontWeight: 600 }}>
                                                            🎉 Maximum VIP privileges and early access active.
                                                        </div>
                                                    )}

                                                    {pendingPoints > 0 && !isTopTier && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                                                            <span style={{ color: tier.theme.subtextColor, fontSize: 11, fontWeight: 600 }}>
                                                                ⏳ +{pendingPoints} pending after delivery
                                                            </span>
                                                            {willPromote && nextTierAfterDelivery && (
                                                                <span
                                                                    style={{
                                                                        padding: '1px 7px',
                                                                        borderRadius: 8,
                                                                        background: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(15, 23, 42, 0.08)',
                                                                        color: tier.theme.textColor,
                                                                        fontSize: 9.5,
                                                                        fontWeight: 700,
                                                                        border: isDark ? '1px solid rgba(255, 255, 255, 0.25)' : '1px solid rgba(15, 23, 42, 0.15)',
                                                                        whiteSpace: 'nowrap',
                                                                    }}
                                                                >
                                                                    {nextTierAfterDelivery} after delivery
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </>
                                        )}

                                        {/* State 2: Unlocked Tier (Earlier Passed Tiers) */}
                                        {isUnlockedCard && (
                                            <>
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        marginBottom: 6,
                                                        fontSize: 12,
                                                    }}
                                                >
                                                    <span style={{ fontWeight: 700, color: tier.theme.textColor, display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        <CheckCircle size={14} color="#4ade80" />
                                                        <span>{tier.name}</span>
                                                    </span>
                                                    <span style={{ color: tier.theme.subtextColor, fontSize: 11.5 }}>
                                                        Unlocked at {tier.minPoints.toLocaleString()} points
                                                        {tier.unlockedAt ? ` • ${tier.unlockedAt}` : ''}
                                                    </span>
                                                </div>

                                                {/* Full 100% Solid Progress Bar */}
                                                <div
                                                    className="rewards-progress-track"
                                                    style={{
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: 10,
                                                        borderRadius: 8,
                                                        background: isDark ? 'rgba(0, 0, 0, 0.35)' : tier.theme.progressBg,
                                                        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)',
                                                        overflow: 'hidden',
                                                    }}
                                                    role="progressbar"
                                                    aria-valuenow={100}
                                                    aria-valuemin={0}
                                                    aria-valuemax={100}
                                                    aria-valuetext={`${tier.name} tier unlocked`}
                                                >
                                                    <div
                                                        style={{
                                                            width: '100%',
                                                            height: '100%',
                                                            borderRadius: 8,
                                                            background: tier.theme.progressFill,
                                                        }}
                                                    />
                                                </div>

                                                <div style={{ marginTop: 7, fontSize: 11.5, color: tier.theme.textColor, fontWeight: 600 }}>
                                                    ✓ All {tier.name} tier privileges unlocked and active.
                                                </div>
                                            </>
                                        )}

                                        {/* State 3: Locked Tier (Later Tiers) */}
                                        {isLockedCard && (
                                            <>
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        marginBottom: 6,
                                                        fontSize: 12,
                                                    }}
                                                >
                                                    <span style={{ fontWeight: 700, color: tier.theme.textColor, display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        <Lock size={13} style={{ opacity: 0.8 }} />
                                                        <span>{tier.name}</span>
                                                    </span>
                                                    <span style={{ color: tier.theme.subtextColor, fontSize: 11.5 }}>
                                                        Unlocks at {tier.minPoints.toLocaleString()} points
                                                    </span>
                                                </div>

                                                {/* Total Progress Bar Toward This Tier */}
                                                <div
                                                    className="rewards-progress-track"
                                                    style={{
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: 10,
                                                        borderRadius: 8,
                                                        background: isDark ? 'rgba(0, 0, 0, 0.35)' : tier.theme.progressBg,
                                                        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)',
                                                        overflow: 'hidden',
                                                    }}
                                                    role="progressbar"
                                                    aria-valuenow={progressTowardTier}
                                                    aria-valuemin={0}
                                                    aria-valuemax={100}
                                                    aria-valuetext={`${progressTowardTier}% toward unlocking ${tier.name} tier`}
                                                >
                                                    <div
                                                        style={{
                                                            width: `${progressTowardTier}%`,
                                                            height: '100%',
                                                            borderRadius: 8,
                                                            background: tier.theme.progressFill,
                                                            transition: 'width 600ms ease',
                                                        }}
                                                    />
                                                </div>

                                                <div
                                                    style={{
                                                        marginTop: 7,
                                                        display: 'flex',
                                                        alignItems: 'baseline',
                                                        justifyContent: 'space-between',
                                                        flexWrap: 'wrap',
                                                        gap: '4px 8px',
                                                        fontSize: 11.5,
                                                    }}
                                                >
                                                    <div style={{ color: tier.theme.textColor, lineHeight: 1.3 }}>
                                                        <span style={{ fontWeight: 700 }}>
                                                            {lifetimePoints.toLocaleString()} / {tier.minPoints.toLocaleString()} points ({progressTowardTier}%)
                                                        </span>
                                                        <span className="rewards-desktop-amount-hint" style={{ color: tier.theme.textColor, marginLeft: 6 }}>
                                                            ({tier.pointsToGo.toLocaleString()} more needed • about ৳{tier.amountToGo.toLocaleString()} in purchases)
                                                        </span>
                                                        <span className="rewards-mobile-locked-hint" style={{ display: 'none', color: tier.theme.subtextColor, marginLeft: 4 }}>
                                                            ({tier.pointsToGo.toLocaleString()} needed)
                                                        </span>
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {/* Bottom Row Inside Card (Desktop / Tablet Only - Hidden on Mobile) */}
                                    <div
                                        className="rewards-card-desktop-footer"
                                        style={{
                                            marginTop: 14,
                                            paddingTop: 10,
                                            borderTop: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid rgba(15, 23, 42, 0.08)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            flexWrap: 'wrap',
                                            gap: 12,
                                        }}
                                    >
                                        {/* Left: Earning note / Expiry warning */}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: tier.theme.subtextColor }}>
                                            {isCurrentCard && expiryWarning ? (
                                                <>
                                                    <AlertCircle size={14} color="#fca5a5" />
                                                    <span>{expiryWarning}</span>
                                                </>
                                            ) : (
                                                <span style={{ fontSize: 11.5, opacity: 0.85 }}>
                                                    1 point per ৳100 spent on delivered orders
                                                </span>
                                            )}
                                        </div>

                                        {/* Right: Only Current Tier has interactive action buttons on Desktop */}
                                        {isCurrentCard && showNavigationButtons ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <Link
                                                    href="/account/rewards#history"
                                                    className="rewards-action-btn"
                                                    tabIndex={isSelected ? 0 : -1}
                                                    onClick={(e) => {
                                                        if (isDraggingRef.current) {
                                                            e.preventDefault();
                                                            return;
                                                        }
                                                        e.stopPropagation();
                                                    }}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                        padding: '6px 14px',
                                                        borderRadius: 10,
                                                        background: tier.theme.actionBtnBg,
                                                        border: tier.theme.actionBtnBorder,
                                                        color: tier.theme.actionBtnText,
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        textDecoration: 'none',
                                                        transition: 'all 0.2s ease',
                                                        minHeight: 34,
                                                    }}
                                                >
                                                    <span>Points History</span>
                                                    <ChevronRight size={13} />
                                                </Link>

                                                <Link
                                                    href="/account/rewards"
                                                    className="rewards-action-btn"
                                                    tabIndex={isSelected ? 0 : -1}
                                                    onClick={(e) => {
                                                        if (isDraggingRef.current) {
                                                            e.preventDefault();
                                                            return;
                                                        }
                                                        e.stopPropagation();
                                                    }}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                        padding: '6px 14px',
                                                        borderRadius: 10,
                                                        background: isDark ? 'rgba(255, 255, 255, 0.15)' : '#0f172a',
                                                        border: isDark ? '1px solid rgba(255, 255, 255, 0.25)' : '1px solid #0f172a',
                                                        color: '#ffffff',
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        textDecoration: 'none',
                                                        transition: 'all 0.2s ease',
                                                        minHeight: 34,
                                                    }}
                                                >
                                                    <span>Tier Benefits</span>
                                                    <ChevronRight size={13} />
                                                </Link>
                                            </div>
                                        ) : (
                                            <div style={{ fontSize: 11.5, color: tier.theme.subtextColor, opacity: 0.85, fontWeight: 500 }}>
                                                {isUnlockedCard && tier.benefits?.[0] ? `✓ ${tier.benefits[0]}` : ''}
                                                {isLockedCard && tier.benefits?.[0] ? `🔒 Unlocks: ${tier.benefits[0]}` : ''}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </section>
                        </div>
                    );
                })}
            </div>

            {/* Compact Pagination Dots Row (7 dots, 44px mobile tap area, selected is wider) */}
            <div
                className="rewards-carousel-dots"
                role="tablist"
                aria-label="Tier selection"
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    marginTop: 12,
                    minHeight: 24,
                }}
            >
                {tiers.map((t, idx) => {
                    const isDotActive = activeIndex === idx;
                    return (
                        <button
                            key={t.key}
                            type="button"
                            role="tab"
                            aria-selected={isDotActive}
                            aria-label={`${t.name} tier, ${idx + 1} of 7${t.isCurrent ? ' (current)' : ''}`}
                            onClick={() => scrollToIndex(idx, 'smooth')}
                            className="rewards-carousel-dot-btn"
                            style={{
                                background: 'transparent',
                                border: 'none',
                                padding: '10px 4px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                outline: 'none',
                            }}
                        >
                            <span
                                style={{
                                    display: 'block',
                                    width: isDotActive ? 22 : 8,
                                    height: 8,
                                    borderRadius: 4,
                                    background: isDotActive ? '#0f172a' : 'rgba(15, 23, 42, 0.25)',
                                    transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
                                }}
                            />
                        </button>
                    );
                })}
            </div>

            {/* Mobile-Only Action Buttons & Footnote Row (Directly below dots, for current tier only) */}
            <div className="rewards-mobile-actions-container">
                {activeIndex === currentTierIndex && showNavigationButtons && (
                    <div className="rewards-mobile-actions-row">
                        <Link
                            href="/account/rewards#history"
                            className="rewards-mobile-action-btn rewards-mobile-action-btn-secondary"
                            style={{
                                flex: 1,
                                minHeight: 44,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                borderRadius: 12,
                                background: '#ffffff',
                                border: '1.5px solid #cbd5e1',
                                color: '#0f172a',
                                fontSize: 13,
                                fontWeight: 600,
                                textDecoration: 'none',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                            }}
                        >
                            <span style={{ color: '#0f172a', fontWeight: 600 }}>Points History</span>
                            <ChevronRight size={15} color="#0f172a" />
                        </Link>
                        <Link
                            href="/account/rewards"
                            className="rewards-mobile-action-btn rewards-mobile-action-btn-primary"
                            style={{
                                flex: 1,
                                minHeight: 44,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                borderRadius: 12,
                                background: '#0f172a',
                                border: '1.5px solid #0f172a',
                                color: '#ffffff',
                                fontSize: 13,
                                fontWeight: 600,
                                textDecoration: 'none',
                                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.2)',
                            }}
                        >
                            <span style={{ color: '#ffffff', fontWeight: 600 }}>Tier Benefits</span>
                            <ChevronRight size={15} color="#ffffff" />
                        </Link>
                    </div>
                )}
                {/* Mobile Earning Note directly under actions */}
                <div className="rewards-mobile-footer-note">
                    {activeIndex === currentTierIndex && expiryWarning ? (
                        <span style={{ color: '#ef4444' }}>{expiryWarning}</span>
                    ) : (
                        <span>1 point per ৳100 spent on delivered orders</span>
                    )}
                </div>
            </div>

            {/* Scoped CSS for Credit-Card Ratio, Media Queries, Shimmer, and Gestures */}
            <style jsx>{`
                .rewards-giftbox-wrapper {
                    width: 90px;
                    height: 90px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }

                .card-shine-sweep {
                    position: absolute;
                    top: -50%;
                    left: -150%;
                    width: 70%;
                    height: 200%;
                    background: linear-gradient(
                        105deg,
                        transparent 20%,
                        rgba(255, 255, 255, 0.05) 40%,
                        rgba(255, 255, 255, 0.12) 50%,
                        rgba(255, 255, 255, 0.05) 60%,
                        transparent 80%
                    );
                    transform: rotate(25deg);
                    pointer-events: none;
                    animation: shineSweep 7s infinite ease-in-out;
                    z-index: 1;
                }

                @keyframes shineSweep {
                    0% {
                        left: -150%;
                    }
                    35% {
                        left: 150%;
                    }
                    100% {
                        left: 150%;
                    }
                }

                .rewards-carousel-track::-webkit-scrollbar {
                    display: none;
                }

                .rewards-carousel-arrow {
                    opacity: 0;
                    pointer-events: none;
                    transition: opacity 0.2s ease, transform 0.2s ease, background 0.2s ease;
                }

                .rewards-carousel-wrapper:hover .rewards-carousel-arrow,
                .rewards-carousel-wrapper:focus-within .rewards-carousel-arrow {
                    opacity: 0.9;
                    pointer-events: auto;
                }

                .rewards-carousel-arrow:hover {
                    opacity: 1 !important;
                    transform: translateY(-50%) scale(1.05) !important;
                }

                .rewards-carousel-arrow:disabled {
                    opacity: 0.2 !important;
                    cursor: not-allowed !important;
                    pointer-events: none;
                }

                .rewards-action-btn:hover {
                    opacity: 0.88;
                    transform: translateY(-1px);
                }

                .rewards-action-btn:focus-visible,
                .rewards-carousel-arrow:focus-visible,
                .rewards-carousel-dot-btn:focus-visible,
                .rewards-mobile-action-btn:focus-visible {
                    outline: 2px solid #0f172a;
                    outline-offset: 2px;
                }

                .skeleton-shimmer {
                    position: absolute;
                    top: 0;
                    left: -100%;
                    width: 100%;
                    height: 100%;
                    background: linear-gradient(
                        90deg,
                        transparent,
                        rgba(255, 255, 255, 0.04),
                        transparent
                    );
                    animation: shimmer 1.8s infinite;
                }

                @keyframes shimmer {
                    100% {
                        left: 100%;
                    }
                }

                .rewards-mobile-actions-container {
                    display: none;
                }

                /* Mobile credit-card proportions and ergonomic re-layout (≤ 640px) */
                @media (max-width: 640px) {
                    .rewards-carousel-wrapper {
                        --reward-card-ratio: 1.586;
                        --reward-card-peek: 14px;
                        --reward-card-gap: 12px;
                    }

                    .rewards-carousel-arrow {
                        display: none !important;
                    }

                    .rewards-carousel-track {
                        gap: var(--reward-card-gap, 12px) !important;
                        padding: 0 var(--reward-card-peek, 14px) !important;
                        touch-action: pan-y pan-x !important;
                        overscroll-behavior-x: contain !important;
                    }

                    .rewards-tier-slide {
                        flex: 0 0 calc(100% - var(--reward-card-peek, 14px) * 2) !important;
                        min-width: calc(100% - var(--reward-card-peek, 14px) * 2) !important;
                        max-width: calc(100% - var(--reward-card-peek, 14px) * 2) !important;
                        scroll-snap-align: center !important;
                    }

                    .rewards-tier-slide:first-child {
                        scroll-snap-align: start !important;
                    }

                    .rewards-tier-slide:last-child {
                        scroll-snap-align: end !important;
                    }

                    .rewards-membership-card {
                        min-height: unset !important;
                        height: auto !important;
                        aspect-ratio: var(--reward-card-ratio, 1.586) !important;
                        border-radius: 16px !important;
                    }

                    .rewards-card-inner {
                        padding: 12px 14px 10px !important;
                    }

                    .rewards-card-header {
                        flex-direction: row !important;
                        flex-wrap: nowrap !important;
                        align-items: center !important;
                        justify-content: space-between !important;
                        margin-bottom: 2px !important;
                    }

                    .rewards-card-header > div:first-child {
                        min-width: 0 !important;
                        flex: 1 1 auto !important;
                        overflow: hidden !important;
                        gap: 8px !important;
                    }

                    .rewards-header-right {
                        flex-shrink: 0 !important;
                    }

                    .rewards-avatar-badge {
                        width: 32px !important;
                        height: 32px !important;
                        font-size: 12px !important;
                    }

                    .rewards-member-name {
                        font-size: 13px !important;
                        white-space: nowrap !important;
                        overflow: hidden !important;
                        text-overflow: ellipsis !important;
                    }

                    .rewards-member-id {
                        font-size: 10.5px !important;
                        margin-top: 1px !important;
                    }

                    .rewards-giftbox-desktop,
                    .rewards-desktop-points,
                    .rewards-card-desktop-footer,
                    .rewards-desktop-amount-hint {
                        display: none !important;
                    }

                    .rewards-mobile-middle-row {
                        display: flex !important;
                        margin: 2px 0 4px !important;
                    }

                    .rewards-mobile-locked-hint {
                        display: inline !important;
                        font-size: 11px !important;
                    }

                    .rewards-giftbox-mobile {
                        width: 38px !important;
                        height: 38px !important;
                    }

                    .rewards-progress-section {
                        margin: 2px 0 0 !important;
                    }

                    .rewards-progress-track {
                        height: 6px !important;
                    }

                    .rewards-progress-badge {
                        width: 15px !important;
                        height: 15px !important;
                        left: clamp(8px, calc(var(--progress, 0) * 1%), calc(100% - 8px)) !important;
                    }

                    .rewards-progress-badge span {
                        font-size: 8px !important;
                    }

                    .rewards-progress-endcap {
                        width: 5px !important;
                        height: 5px !important;
                    }

                    .rewards-mobile-actions-container {
                        display: block !important;
                        width: 100%;
                        margin-top: 6px;
                    }

                    .rewards-mobile-actions-row {
                        display: flex;
                        gap: 10px;
                        width: 100%;
                    }

                    .rewards-mobile-action-btn {
                        flex: 1;
                        min-height: 44px;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 6px;
                        border-radius: 12px;
                        font-size: 13px;
                        font-weight: 600;
                        text-decoration: none;
                        transition: all 0.2s ease;
                        box-sizing: border-box;
                    }

                    .rewards-mobile-action-btn-secondary {
                        background: #ffffff;
                        border: 1px solid rgba(15, 23, 42, 0.15);
                        color: #0f172a;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                    }

                    .rewards-mobile-action-btn-primary {
                        background: #0f172a;
                        border: 1px solid #0f172a;
                        color: #ffffff;
                        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.15);
                    }

                    .rewards-mobile-footer-note {
                        display: block;
                        text-align: center;
                        font-size: 11.5px;
                        color: #64748b;
                        margin-top: 10px;
                    }
                }

                @media (max-width: 360px) {
                    .rewards-card-inner {
                        padding: 8px 10px 6px !important;
                    }
                    .rewards-avatar-badge {
                        width: 28px !important;
                        height: 28px !important;
                        font-size: 11px !important;
                    }
                    .rewards-member-name {
                        font-size: 11.5px !important;
                    }
                    .rewards-member-id {
                        font-size: 10px !important;
                    }
                    .rewards-mobile-middle-row {
                        margin: 1px 0 2px !important;
                    }
                    .rewards-mobile-middle-row span:last-child {
                        font-size: 18px !important;
                    }
                    .rewards-progress-section {
                        margin: 1px 0 0 !important;
                    }
                    .rewards-progress-track {
                        height: 5px !important;
                    }
                    .rewards-progress-details {
                        font-size: 10.5px !important;
                        margin-top: 3px !important;
                    }
                    .rewards-giftbox-mobile {
                        display: none !important;
                    }
                }

                @media (min-width: 641px) {
                    .rewards-mobile-actions-container {
                        display: none !important;
                    }
                }

                /* Pause animations during scroll and respect reduced motion */
                .rewards-carousel-wrapper.is-scrolling .card-shine-sweep {
                    animation-play-state: paused !important;
                }

                @media (prefers-reduced-motion: reduce) {
                    .card-shine-sweep {
                        display: none !important;
                        animation: none !important;
                    }
                    .rewards-progress-fill,
                    .rewards-progress-pending,
                    .rewards-progress-badge,
                    .rewards-card-inner {
                        transition: none !important;
                    }
                    .rewards-carousel-track {
                        scroll-behavior: auto !important;
                    }
                }
            `}</style>
        </div>
    );
}
