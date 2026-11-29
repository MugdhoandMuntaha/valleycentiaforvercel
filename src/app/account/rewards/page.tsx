'use client';

import React, { useState, useEffect } from 'react';
import { Shield, Sparkles, Diamond, Crown, Award, CheckCircle, Clock, ArrowUpRight } from 'lucide-react';
import { useRewards } from '@/hooks/useRewards';
import { REWARD_TIERS, TierName } from '@/lib/rewardsConfig';

interface HistoryItem {
    id?: string;
    _id?: string;
    points: number;
    type: 'earned' | 'redeemed' | 'expired' | 'adjusted';
    description: string;
    orderId?: string;
    eligibleAmount?: number;
    createdAt: string;
}

export default function RewardsPage() {
    const { summary } = useRewards();
    const [history, setHistory] = useState<HistoryItem[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(true);

    useEffect(() => {
        fetch('/api/rewards/history')
            .then(res => res.json())
            .then(data => {
                if (data.success && Array.isArray(data.history)) {
                    setHistory(data.history);
                }
            })
            .catch(() => {})
            .finally(() => setLoadingHistory(false));
    }, []);

    const userPoints = summary?.points ?? 0;
    const currentTierName = summary?.tier ?? 'Bronze';

    const getTierIcon = (name: TierName) => {
        switch (name) {
            case 'Bronze': return <Shield size={18} />;
            case 'Silver': return <Shield size={18} />;
            case 'Gold': return <Sparkles size={18} />;
            case 'Diamond': return <Diamond size={18} />;
            case 'Platinum': return <Award size={18} />;
            case 'VIP': return <Crown size={18} />;
            case 'Centia Code Black': return <Crown size={18} />;
            default: return <Shield size={18} />;
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: "'Inter', sans-serif" }}>
            {/* Tier Ladder & Benefits Guide */}
            <section
                id="tiers"
                style={{
                    background: '#ffffff',
                    borderRadius: 16,
                    border: '1px solid #f0f0f0',
                    boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
                    padding: '24px 24px 28px',
                }}
                aria-label="Tier Ladder and Benefits"
            >
                <div style={{ marginBottom: 20 }}>
                    <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 20, fontWeight: 700, color: '#1a1a1a', margin: '0 0 6px' }}>
                        Membership Tiers & Privileges
                    </h2>
                    <p style={{ fontSize: 13, color: '#666666', margin: 0 }}>
                        Earn 1 point for every ৳100 spent on delivered orders. Climb through 7 luxury tiers as your points accumulate.
                    </p>
                </div>

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                        gap: 16,
                    }}
                >
                    {REWARD_TIERS.map((tier) => {
                        const isCurrent = tier.name === currentTierName;
                        const isUnlocked = userPoints >= tier.minPoints;

                        return (
                            <div
                                key={tier.name}
                                style={{
                                    borderRadius: 14,
                                    border: isCurrent
                                        ? `2px solid ${tier.theme.textAccent}`
                                        : '1px solid #e8e8e8',
                                    background: isCurrent ? '#fcfcfc' : '#ffffff',
                                    padding: '18px 16px',
                                    position: 'relative',
                                    boxShadow: isCurrent ? '0 4px 16px rgba(0,0,0,0.06)' : 'none',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                }}
                            >
                                <div>
                                    {/* Header Row */}
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <div
                                                style={{
                                                    width: 32,
                                                    height: 32,
                                                    borderRadius: 8,
                                                    background: tier.theme.bgGradient,
                                                    color: tier.theme.textAccent,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                }}
                                            >
                                                {getTierIcon(tier.name)}
                                            </div>
                                            <div>
                                                <h3 style={{ fontSize: 15, fontWeight: 700, color: '#1a1a1a', margin: 0, fontFamily: "'Outfit', sans-serif" }}>
                                                    {tier.name}
                                                </h3>
                                                <span style={{ fontSize: 11, color: '#888', fontWeight: 600 }}>
                                                    {tier.minPoints === 0 ? 'Entry Level' : `${tier.minPoints.toLocaleString()} points`}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Status Badge */}
                                        {isCurrent ? (
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    padding: '3px 9px',
                                                    borderRadius: 12,
                                                    background: '#1a1a1a',
                                                    color: '#ffffff',
                                                }}
                                            >
                                                Current Tier
                                            </span>
                                        ) : isUnlocked ? (
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                    padding: '3px 8px',
                                                    borderRadius: 12,
                                                    background: '#e6f4ea',
                                                    color: '#137333',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 4,
                                                }}
                                            >
                                                <CheckCircle size={12} /> Unlocked
                                            </span>
                                        ) : (
                                            <span style={{ fontSize: 11, color: '#999', fontWeight: 500 }}>
                                                {(tier.minPoints - userPoints).toLocaleString()} pts away
                                            </span>
                                        )}
                                    </div>

                                    {/* Benefits List */}
                                    <ul style={{ margin: '12px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        {tier.benefits.map((benefit, idx) => (
                                            <li
                                                key={idx}
                                                style={{
                                                    fontSize: 12,
                                                    color: '#444444',
                                                    display: 'flex',
                                                    alignItems: 'flex-start',
                                                    gap: 6,
                                                    lineHeight: 1.4,
                                                }}
                                            >
                                                <span style={{ color: tier.theme.textAccent, fontWeight: 800, marginTop: 1 }}>•</span>
                                                <span>{benefit}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Points History Ledger */}
            <section
                id="history"
                style={{
                    background: '#ffffff',
                    borderRadius: 16,
                    border: '1px solid #f0f0f0',
                    boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
                    padding: '24px',
                }}
                aria-label="Points History and Ledger"
            >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                    <div>
                        <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 18, fontWeight: 700, color: '#1a1a1a', margin: '0 0 4px' }}>
                            Points History
                        </h2>
                        <p style={{ fontSize: 13, color: '#666666', margin: 0 }}>
                            Ledger of points earned from completed orders and promotions.
                        </p>
                    </div>
                </div>

                {loadingHistory ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {Array.from({ length: 3 }).map((_, i) => (
                            <div key={i} style={{ height: 48, borderRadius: 10, background: '#f5f5f5' }} />
                        ))}
                    </div>
                ) : history.length === 0 ? (
                    <div style={{ padding: '36px 20px', textAlign: 'center', color: '#888' }}>
                        <Clock size={32} style={{ margin: '0 auto 10px', opacity: 0.4 }} />
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#333' }}>No Points History Yet</div>
                        <p style={{ fontSize: 12, margin: '6px 0 0' }}>
                            Your delivered orders will automatically earn 1 point for every ৳100 spent.
                        </p>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                        {history.map((tx, idx) => (
                            <div
                                key={tx.id || tx._id || `${tx.createdAt}-${idx}`}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '12px 0',
                                    borderBottom: '1px solid #f4f4f4',
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1a1a1a' }}>
                                        {tx.description}
                                    </div>
                                    <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>
                                        {new Date(tx.createdAt).toLocaleDateString('en-US', {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric',
                                        })}
                                        {tx.eligibleAmount && ` • Eligible: ৳${tx.eligibleAmount.toLocaleString()}`}
                                    </div>
                                </div>
                                <div
                                    style={{
                                        fontSize: 14,
                                        fontWeight: 700,
                                        color: tx.points >= 0 ? '#10b981' : '#ef4444',
                                    }}
                                >
                                    {tx.points >= 0 ? `+${tx.points}` : tx.points} pts
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
