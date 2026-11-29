'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RewardTier } from '@/lib/rewardsConfig';

interface GiftBoxAnimationProps {
    tier: RewardTier;
    isOpening?: boolean;
    className?: string;
}

export default function GiftBoxAnimation({
    tier,
    isOpening = false,
    className = '',
}: GiftBoxAnimationProps) {
    const [isTabVisible, setIsTabVisible] = useState(true);
    const boxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleVisibilityChange = () => {
            setIsTabVisible(!document.hidden);
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);

    // Tier-matched ribbon and metallic accents
    const getRibbonColors = (key: string) => {
        const k = key.toLowerCase();
        if (k.includes('bronze')) {
            return {
                primary: '#d97706',
                secondary: '#b45309',
                highlight: '#fbbf24',
                gradient: 'url(#ribbon-bronze)',
            };
        }
        if (k.includes('silver')) {
            return {
                primary: '#cbd5e1',
                secondary: '#94a3b8',
                highlight: '#f1f5f9',
                gradient: 'url(#ribbon-silver)',
            };
        }
        if (k.includes('gold')) {
            return {
                primary: '#f5c518',
                secondary: '#ca8a04',
                highlight: '#fef08a',
                gradient: 'url(#ribbon-gold)',
            };
        }
        if (k.includes('diamond')) {
            return {
                primary: '#38bdf8',
                secondary: '#0284c7',
                highlight: '#e0f2fe',
                gradient: 'url(#ribbon-diamond)',
            };
        }
        if (k.includes('platinum')) {
            return {
                primary: '#e2e8f0',
                secondary: '#94a3b8',
                highlight: '#ffffff',
                gradient: 'url(#ribbon-platinum)',
            };
        }
        if (k.includes('vip') && !k.includes('black')) {
            return {
                primary: '#a855f7',
                secondary: '#7e22ce',
                highlight: '#e9d5ff',
                gradient: 'url(#ribbon-vip)',
            };
        }
        // Centia Code Black
        return {
            primary: '#94a3b8',
            secondary: '#475569',
            highlight: '#e2e8f0',
            gradient: 'url(#ribbon-black)',
        };
    };

    const ribbon = getRibbonColors(tier.key || tier.name);

    return (
        <div
            ref={boxRef}
            className={`vc-giftbox-root ${isOpening ? 'is-opening' : ''} ${className}`}
            aria-hidden="true"
            style={{
                position: 'relative',
                width: '100%',
                maxWidth: 96,
                aspectRatio: '1 / 1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                userSelect: 'none',
                animationPlayState: isTabVisible ? 'running' : 'paused',
            }}
        >
            <svg
                viewBox="0 0 120 120"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="vc-giftbox-svg"
                style={{ width: '100%', height: '100%', overflow: 'visible' }}
                focusable="false"
            >
                <defs>
                    {/* Tier Metallic Ribbon Gradients */}
                    <linearGradient id="ribbon-bronze" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fbbf24" />
                        <stop offset="50%" stopColor="#d97706" />
                        <stop offset="100%" stopColor="#92400e" />
                    </linearGradient>
                    <linearGradient id="ribbon-silver" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#f8fafc" />
                        <stop offset="50%" stopColor="#cbd5e1" />
                        <stop offset="100%" stopColor="#64748b" />
                    </linearGradient>
                    <linearGradient id="ribbon-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="50%" stopColor="#f5c518" />
                        <stop offset="100%" stopColor="#a16207" />
                    </linearGradient>
                    <linearGradient id="ribbon-diamond" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#e0f2fe" />
                        <stop offset="50%" stopColor="#38bdf8" />
                        <stop offset="100%" stopColor="#0369a1" />
                    </linearGradient>
                    <linearGradient id="ribbon-platinum" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="50%" stopColor="#e2e8f0" />
                        <stop offset="100%" stopColor="#94a3b8" />
                    </linearGradient>
                    <linearGradient id="ribbon-vip" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#f3e8ff" />
                        <stop offset="50%" stopColor="#a855f7" />
                        <stop offset="100%" stopColor="#6b21a8" />
                    </linearGradient>
                    <linearGradient id="ribbon-black" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#f1f5f9" />
                        <stop offset="50%" stopColor="#94a3b8" />
                        <stop offset="100%" stopColor="#334155" />
                    </linearGradient>

                    {/* Matte Box Body Gradient */}
                    <linearGradient id="box-body-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#1e2430" />
                        <stop offset="50%" stopColor="#151922" />
                        <stop offset="100%" stopColor="#0e1117" />
                    </linearGradient>

                    {/* Ground Shadow Filter */}
                    <radialGradient id="box-shadow-grad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="rgba(0,0,0,0.45)" />
                        <stop offset="60%" stopColor="rgba(0,0,0,0.18)" />
                        <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                    </radialGradient>
                </defs>

                {/* Ground Shadow (breathes in sync with float) */}
                <ellipse cx="60" cy="108" rx="34" ry="7" fill="url(#box-shadow-grad)" className="vc-box-shadow" />

                {/* Floating Gift Box Group */}
                <g className="vc-box-group">
                    {/* Box Body */}
                    <rect
                        x="28"
                        y="52"
                        width="64"
                        height="48"
                        rx="7"
                        fill="url(#box-body-grad)"
                        stroke="rgba(255, 255, 255, 0.14)"
                        strokeWidth="1.2"
                    />

                    {/* Vertical Body Ribbon */}
                    <rect x="54" y="52" width="12" height="48" fill={ribbon.gradient} />

                    {/* Horizontal Body Ribbon */}
                    <rect x="28" y="70" width="64" height="11" fill={ribbon.gradient} />

                    {/* Animated Lid and Bow Group */}
                    <g className="vc-box-lid-group">
                        {/* Lid Cap */}
                        <rect
                            x="24"
                            y="41"
                            width="72"
                            height="15"
                            rx="4"
                            fill="#232936"
                            stroke="rgba(255, 255, 255, 0.22)"
                            strokeWidth="1.2"
                        />

                        {/* Vertical Lid Ribbon */}
                        <rect x="54" y="41" width="12" height="15" fill={ribbon.gradient} />

                        {/* Ribbon Bow: Left Loop */}
                        <path
                            d="M 60 41 C 46 26, 34 32, 44 41 C 51 44, 57 42, 60 41 Z"
                            fill={ribbon.gradient}
                            stroke="rgba(255,255,255,0.25)"
                            strokeWidth="0.8"
                        />

                        {/* Ribbon Bow: Right Loop */}
                        <path
                            d="M 60 41 C 74 26, 86 32, 76 41 C 69 44, 63 42, 60 41 Z"
                            fill={ribbon.gradient}
                            stroke="rgba(255,255,255,0.25)"
                            strokeWidth="0.8"
                        />

                        {/* Ribbon Knot (Center) */}
                        <circle cx="60" cy="41" r="5" fill={ribbon.gradient} stroke={ribbon.highlight} strokeWidth="1" />
                    </g>

                    {/* Sparkle Stars (Idle Twinkle & Burst) */}
                    <g className="vc-box-sparkles">
                        <polygon points="60,18 62,23 67,25 62,27 60,32 58,27 53,25 58,23" fill={ribbon.highlight} className="sparkle s1" />
                        <polygon points="40,24 41.5,27.5 45,29 41.5,30.5 40,34 38.5,30.5 35,29 38.5,27.5" fill={ribbon.highlight} className="sparkle s2" />
                        <polygon points="80,24 81.5,27.5 85,29 81.5,30.5 80,34 78.5,30.5 75,29 78.5,27.5" fill={ribbon.highlight} className="sparkle s3" />
                    </g>
                </g>
            </svg>

            <style jsx>{`
                .vc-box-group {
                    animation: vcBoxFloat 3.6s ease-in-out infinite;
                    transform-origin: 60px 80px;
                }

                .vc-box-shadow {
                    animation: vcShadowPulse 3.6s ease-in-out infinite;
                    transform-origin: 60px 108px;
                }

                .vc-box-lid-group {
                    animation: vcLidIdleLift 7.2s ease-in-out infinite;
                    transform-origin: 60px 41px;
                }

                .sparkle {
                    opacity: 0;
                    transform-origin: center;
                }

                .sparkle.s1 {
                    animation: vcSparkleTwinkle 7.2s infinite;
                    animation-delay: 0.2s;
                }

                .sparkle.s2 {
                    animation: vcSparkleTwinkle 7.2s infinite;
                    animation-delay: 0.35s;
                }

                .sparkle.s3 {
                    animation: vcSparkleTwinkle 7.2s infinite;
                    animation-delay: 0.15s;
                }

                /* Open Animation on Reward Moment */
                .vc-giftbox-root.is-opening .vc-box-lid-group {
                    animation: vcOpenBurstLid 1.1s cubic-bezier(0.18, 0.89, 0.32, 1.28) forwards;
                }

                .vc-giftbox-root.is-opening .sparkle {
                    animation: vcOpenBurstSparkles 1.1s ease-out forwards;
                }

                @keyframes vcBoxFloat {
                    0%, 100% {
                        transform: translateY(0);
                    }
                    50% {
                        transform: translateY(-4px);
                    }
                }

                @keyframes vcShadowPulse {
                    0%, 100% {
                        transform: scale(1);
                        opacity: 0.7;
                    }
                    50% {
                        transform: scale(0.88);
                        opacity: 0.45;
                    }
                }

                @keyframes vcLidIdleLift {
                    0%, 75%, 100% {
                        transform: translateY(0) rotate(0deg);
                    }
                    80% {
                        transform: translateY(-5px) rotate(-3deg);
                    }
                    85% {
                        transform: translateY(-1.5px) rotate(1deg);
                    }
                    90% {
                        transform: translateY(0) rotate(0deg);
                    }
                }

                @keyframes vcSparkleTwinkle {
                    0%, 76%, 100% {
                        opacity: 0;
                        transform: scale(0.4);
                    }
                    82% {
                        opacity: 1;
                        transform: scale(1.1);
                    }
                    88% {
                        opacity: 0;
                        transform: scale(0.6);
                    }
                }

                @keyframes vcOpenBurstLid {
                    0% {
                        transform: translateY(0) rotate(0deg);
                    }
                    40% {
                        transform: translateY(-18px) rotate(-14deg);
                    }
                    70% {
                        transform: translateY(-10px) rotate(-7deg);
                    }
                    100% {
                        transform: translateY(-12px) rotate(-8deg);
                    }
                }

                @keyframes vcOpenBurstSparkles {
                    0% {
                        opacity: 0;
                        transform: translateY(10px) scale(0.2);
                    }
                    40% {
                        opacity: 1;
                        transform: translateY(-14px) scale(1.3);
                    }
                    100% {
                        opacity: 0;
                        transform: translateY(-24px) scale(0.6);
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .vc-box-group,
                    .vc-box-shadow,
                    .vc-box-lid-group,
                    .sparkle {
                        animation: none !important;
                        transform: none !important;
                        opacity: 0 !important;
                    }
                    .vc-box-shadow {
                        opacity: 0.6 !important;
                    }
                }
            `}</style>
        </div>
    );
}

