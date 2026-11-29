'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Animated "no address" illustration for Saved Addresses empty state.
 * Renders a lightweight, calm, GPU-accelerated inline SVG with:
 * - A soft circular map tile with faint dashed street grid
 * - A single dark map pin that gently floats with ground shadow in sync
 * - A pulsing radar wave searching outward
 * - A dashed route trailing to a faint ghost pin destination
 * 
 * Performance & Accessibility:
 * - GPU-only transforms and opacities (zero layout shifts)
 * - Under 3.5 KB bundle footprint
 * - Respects prefers-reduced-motion (disables animation)
 * - Automatically pauses when scrolled off-screen or tab is hidden
 * - Marked aria-hidden="true" and focusable="false"
 */
export default function EmptyAddressIllustration() {
    const containerRef = useRef<HTMLDivElement>(null);
    const [isPaused, setIsPaused] = useState(false);

    useEffect(() => {
        const handleVisibilityChange = () => {
            setIsPaused(document.visibilityState === 'hidden');
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        const el = containerRef.current;
        let observer: IntersectionObserver | null = null;

        if (el && typeof IntersectionObserver !== 'undefined') {
            observer = new IntersectionObserver(
                ([entry]) => {
                    setIsPaused(!entry.isIntersecting);
                },
                { threshold: 0.05 }
            );
            observer.observe(el);
        }

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (observer && el) observer.unobserve(el);
        };
    }, []);

    const playState = isPaused ? 'paused' : 'running';

    return (
        <div
            ref={containerRef}
            className="empty-address-illustration-wrap"
            aria-hidden="true"
            style={{
                width: 180,
                height: 130,
                margin: '0 auto 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                userSelect: 'none',
                pointerEvents: 'none',
            }}
        >
            <svg
                viewBox="0 0 180 130"
                width="180"
                height="130"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="empty-address-svg"
                focusable="false"
                style={{
                    maxWidth: '100%',
                    height: 'auto',
                    overflow: 'visible',
                }}
            >
                {/* 1. Base Map Tile (Soft rounded ground plane) */}
                <ellipse
                    cx="90"
                    cy="96"
                    rx="76"
                    ry="26"
                    fill="#f6f6f4"
                    stroke="#eaeae6"
                    strokeWidth="1.2"
                />

                {/* 2. Faint Dotted Street Grid */}
                <path
                    d="M 28,94 C 54,88 88,98 122,92 C 138,89 148,93 154,95"
                    stroke="#deded8"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    strokeLinecap="round"
                />
                <path
                    d="M 44,106 C 70,102 110,104 138,102"
                    stroke="#e4e4de"
                    strokeWidth="1.2"
                    strokeDasharray="2.5 2.5"
                    strokeLinecap="round"
                />
                <path
                    d="M 72,78 C 76,88 82,106 86,116"
                    stroke="#e6e6e0"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                    strokeLinecap="round"
                />

                {/* 3. Radar Searching Pulse (fades and expands) */}
                <ellipse
                    cx="72"
                    cy="97"
                    rx="14"
                    ry="5"
                    fill="none"
                    stroke="#a8a89f"
                    strokeWidth="1.4"
                    className="anim-radar"
                    style={{ animationPlayState: playState }}
                />

                {/* 4. Ground Shadow under Pin (shrinks/grows in sync with pin float) */}
                <ellipse
                    cx="72"
                    cy="97"
                    rx="12"
                    ry="4.2"
                    fill="rgba(0, 0, 0, 0.16)"
                    className="anim-shadow"
                    style={{ animationPlayState: playState }}
                />

                {/* 5. Dashed Route to Missing Destination */}
                <path
                    d="M 72,95 C 86,93 104,98 118,92 C 126,88 132,80 136,70"
                    stroke="#9e9e94"
                    strokeWidth="1.6"
                    strokeDasharray="3.5 3.5"
                    strokeLinecap="round"
                    className="anim-route"
                    style={{ animationPlayState: playState }}
                />

                {/* 6. Ghost Destination Pin (missing address outline fading in/out) */}
                <g
                    className="anim-ghost"
                    style={{ animationPlayState: playState }}
                >
                    <path
                        d="M 136,70 C 135.5,69.2 126,56 126,48 C 126,42.5 130.5,38 136,38 C 141.5,38 146,42.5 146,48 C 146,56 136.5,69.2 136,70 Z"
                        fill="none"
                        stroke="#8c8c82"
                        strokeWidth="1.4"
                        strokeDasharray="2.5 2"
                        strokeLinecap="round"
                    />
                    {/* Small dotted '?' or 'x' inside ghost pin */}
                    <path
                        d="M 134,46 L 138,50 M 138,46 L 134,50"
                        stroke="#8c8c82"
                        strokeWidth="1.2"
                        strokeLinecap="round"
                    />
                </g>

                {/* 7. Floating Main Map Pin (calm, gentle float up and down) */}
                <g
                    className="anim-pin"
                    style={{ animationPlayState: playState }}
                >
                    {/* Pin Body */}
                    <path
                        d="M 72,95 C 71.5,94 60,78 60,68 C 60,61.37 65.37,56 72,56 C 78.63,56 84,61.37 84,68 C 84,78 72.5,94 72,95 Z"
                        fill="#1a1a1a"
                    />
                    {/* Inner Center Dot */}
                    <circle cx="72" cy="68" r="4" fill="#ffffff" />
                </g>
            </svg>

            <style>{`
                /* Slow, gentle 3.2s GPU-accelerated motion loops */
                @keyframes floatPin {
                    0%, 100% {
                        transform: translateY(0);
                    }
                    50% {
                        transform: translateY(-8px);
                    }
                }

                @keyframes pulseShadow {
                    0%, 100% {
                        transform: scale(1);
                        opacity: 0.85;
                    }
                    50% {
                        transform: scale(0.72);
                        opacity: 0.35;
                    }
                }

                @keyframes radarWave {
                    0% {
                        transform: scale(0.85);
                        opacity: 0.7;
                    }
                    60% {
                        transform: scale(2.2);
                        opacity: 0.2;
                    }
                    100% {
                        transform: scale(2.8);
                        opacity: 0;
                    }
                }

                @keyframes ghostFade {
                    0%, 100% {
                        opacity: 0.3;
                    }
                    50% {
                        opacity: 0.85;
                    }
                }

                @keyframes routeShimmer {
                    0%, 100% {
                        opacity: 0.6;
                    }
                    50% {
                        opacity: 0.95;
                    }
                }

                .anim-pin {
                    transform-origin: 72px 95px;
                    animation: floatPin 3.2s ease-in-out infinite;
                }

                .anim-shadow {
                    transform-origin: 72px 97px;
                    animation: pulseShadow 3.2s ease-in-out infinite;
                }

                .anim-radar {
                    transform-origin: 72px 97px;
                    animation: radarWave 3.2s ease-out infinite;
                }

                .anim-ghost {
                    transform-origin: 136px 54px;
                    animation: ghostFade 3.2s ease-in-out infinite;
                }

                .anim-route {
                    animation: routeShimmer 3.2s ease-in-out infinite;
                }

                /* Respect prefers-reduced-motion: zero animation */
                @media (prefers-reduced-motion: reduce) {
                    .anim-pin,
                    .anim-shadow,
                    .anim-radar,
                    .anim-ghost,
                    .anim-route {
                        animation: none !important;
                    }
                    .anim-radar {
                        display: none;
                    }
                }
            `}</style>
        </div>
    );
}

