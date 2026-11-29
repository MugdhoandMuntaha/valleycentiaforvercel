'use client';

import React from 'react';
import Link from 'next/link';
import { Award, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useRewards } from '@/hooks/useRewards';

interface OrderRewardsBoxProps {
    eligibleAmount: number;
    isDelivered?: boolean;
    isGuest?: boolean;
    previewMember?: boolean;
    className?: string;
}

export default function OrderRewardsBox({
    eligibleAmount,
    isDelivered = false,
    isGuest = false,
    previewMember = false,
    className = '',
}: OrderRewardsBoxProps) {
    const { user } = useAuth();
    const { summary } = useRewards();

    // Guest checkout state
    if (isGuest || (!user && !previewMember)) {
        return (
            <div
                className={`order-rewards-box ${className}`}
                style={{
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 14,
                    padding: '16px 20px',
                    fontFamily: "'Inter', sans-serif",
                    marginTop: 16,
                    marginBottom: 16,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Award size={18} color="#1a1a1a" />
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', fontFamily: "'Outfit', sans-serif" }}>
                        Valley Centia Rewards
                    </span>
                </div>
                <p style={{ fontSize: 13, color: '#666666', margin: '8px 0 0', lineHeight: 1.5 }}>
                    Log in to earn points on your next order. Every ৳100 spent earns 1 reward point towards luxury tier privileges.
                </p>
                <div style={{ marginTop: 12 }}>
                    <Link
                        href="/auth/sign-in"
                        style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: '#1a1a1a',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                        }}
                    >
                        Sign In to Start Earning <ArrowRight size={13} />
                    </Link>
                </div>
            </div>
        );
    }

    const orderPoints = Math.floor(Math.max(0, eligibleAmount) / 100);
    const currentTier = summary?.currentTier;
    const nextTier = summary?.nextTierConfig;
    const isTopTier = summary?.isTopTier ?? false;
    const tierRange = summary?.tierRange ?? (nextTier && currentTier ? Math.max(1, nextTier.minPoints - currentTier.minPoints) : 100);
    const pointsIntoTier = summary?.pointsIntoTier ?? 0;
    const earnedPercent = summary?.earnedPercent ?? 0;
    const orderPercent = isTopTier ? 0 : Math.min(100 - earnedPercent, Math.round((orderPoints / tierRange) * 100));

    return (
        <div
            className={`order-rewards-box ${className}`}
            style={{
                background: '#ffffff',
                border: '1px solid #e5e7eb',
                borderRadius: 14,
                padding: '16px 20px',
                fontFamily: "'Inter', sans-serif",
                marginTop: 16,
                marginBottom: 16,
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Award size={18} color="#1a1a1a" />
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', fontFamily: "'Outfit', sans-serif" }}>
                        Membership Rewards
                    </span>
                </div>
                <Link
                    href="/account/rewards"
                    style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#1a1a1a',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                    }}
                >
                    View Tier <ArrowRight size={12} />
                </Link>
            </div>

            <div style={{ fontSize: 13, color: '#333333', marginBottom: 12 }}>
                {isDelivered ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#10b981', fontWeight: 600 }}>
                        <ShieldCheck size={16} /> You earned <strong>{orderPoints}</strong> points on this order.
                    </span>
                ) : (
                    <span>
                        You&apos;ll earn <strong style={{ color: '#1a1a1a', fontWeight: 700 }}>{orderPoints}</strong> points when this order is delivered.
                    </span>
                )}
            </div>

            {/* Mini Progress Bar showing current earned + this order's points */}
            {!isTopTier && (
                <div>
                    <div
                        style={{
                            width: '100%',
                            height: 8,
                            borderRadius: 6,
                            background: '#f1f5f9',
                            overflow: 'hidden',
                            display: 'flex',
                        }}
                    >
                        {/* Current Earned Fill */}
                        <div
                            style={{
                                width: `${earnedPercent}%`,
                                height: '100%',
                                background: '#1a1a1a',
                                flexShrink: 0,
                            }}
                        />
                        {/* This Order Pending Segment */}
                        <div
                            style={{
                                width: `${orderPercent}%`,
                                height: '100%',
                                background: 'repeating-linear-gradient(45deg, #64748b, #64748b 3px, #cbd5e1 3px, #cbd5e1 6px)',
                                flexShrink: 0,
                            }}
                        />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11, color: '#666' }}>
                        <span>
                            {currentTier?.name || 'Bronze'} ({pointsIntoTier} / {tierRange} pts)
                        </span>
                        <span>
                            +{orderPoints} pending {nextTier ? `to ${nextTier.name}` : ''}
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
}
