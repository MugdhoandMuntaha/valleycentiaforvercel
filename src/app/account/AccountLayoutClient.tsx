'use client';

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
    User, Package, Heart, MapPin, CreditCard, LogOut,
    ChevronLeft, Award,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useWishlist } from '@/lib/WishlistContext';
import { ProfilePageSkeleton } from '@/components/Skeletons';
import RewardsCard from '@/components/account/RewardsCard';
import { getUserOrderCount } from '@/lib/db/queries';

const emptySubscribe = () => () => {};
const resizeSubscribe = (callback: () => void) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('resize', callback);
    return () => window.removeEventListener('resize', callback);
};

interface NavItem {
    href: string;
    label: string;
    icon: React.ElementType;
    badgeCount?: number;
}

export default function AccountLayoutClient({ children }: { children: React.ReactNode }) {
    const { user, role, profile, loading, signOut } = useAuth();
    const { wishlistCount } = useWishlist();
    const pathname = usePathname();
    const router = useRouter();
    const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const isMobile = useSyncExternalStore(resizeSubscribe, () => window.innerWidth < 768, () => false);
    const isDevPreview = useSyncExternalStore(
        emptySubscribe,
        () => (process.env.NODE_ENV === 'development' ? new URLSearchParams(window.location.search).get('preview') === '1' || window.location.pathname.includes('/mock_preview') : false),
        () => false
    );

    const [orderCount, setOrderCount] = useState<number>(0);

    // Auth guard
    useEffect(() => {
        if (mounted && !loading && !user && !isDevPreview) {
            const returnUrl = encodeURIComponent(pathname || '/account/profile');
            router.push(`/auth/sign-in?callbackUrl=${returnUrl}`);
        }
    }, [user, loading, router, pathname, isDevPreview, mounted]);

    // Load order count for badge
    useEffect(() => {
        if (user?.id) {
            getUserOrderCount(user.id).then(setOrderCount).catch(() => setOrderCount(0));
        }
    }, [user?.id]);

    const activeUser = user || (isDevPreview ? {
        id: 'preview_mugdho',
        email: 'junaedalmugdho@gmail.com',
        displayName: 'Mugdho',
        fullName: 'Mugdho',
        role: 'customer' as const,
        avatarUrl: null,
        createdAt: new Date().toISOString(),
    } : null);

    if (!mounted || (!activeUser && (loading || !user))) {
        return <ProfilePageSkeleton />;
    }

    const displayName = profile?.display_name || activeUser?.displayName || activeUser?.fullName || activeUser?.email?.split('@')[0] || 'Valued Member';

    const navItems: NavItem[] = [
        { href: '/account/profile', label: 'Profile & Security', icon: User },
        { href: '/account/orders', label: 'Orders & Tracking', icon: Package, badgeCount: orderCount },
        { href: '/account/rewards', label: 'Rewards & Tiers', icon: Award },
        { href: '/account/wishlist', label: 'My Wishlist', icon: Heart, badgeCount: wishlistCount > 0 ? wishlistCount : undefined },
        { href: '/account/addresses', label: 'Saved Addresses', icon: MapPin },
        { href: '/account/payments', label: 'Digital Payments', icon: CreditCard },
    ];

    const handleSignOut = async () => {
        await signOut();
        router.push('/');
    };

    const isRootAccountPage = pathname === '/account' || pathname === '/account/';

    return (
        <div style={{ minHeight: '80vh', background: '#f8f8f5', fontFamily: "'Inter', sans-serif" }}>
            {/* Main Layout Container */}
            <main style={{ maxWidth: 1140, margin: '0 auto', padding: '24px 20px 64px' }}>
                {/* Premium Rewards Membership Card */}
                <RewardsCard userName={displayName} />

                {/* Mobile Back Link on Inner Subpages */}
                {isMobile && !isRootAccountPage && (
                    <div style={{ marginBottom: 16 }}>
                        <Link
                            href="/account"
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 6,
                                padding: '8px 14px', background: '#fff', borderRadius: 10,
                                border: '1px solid #e8e8e8', color: '#1a1a1a',
                                fontSize: 13, fontWeight: 600, textDecoration: 'none',
                            }}
                        >
                            <ChevronLeft size={16} /> Back to Account Menu
                        </Link>
                    </div>
                )}

                {/* Grid Layout: Desktop Sidebar (Left) + Content (Right) */}
                <div className="account-grid-layout" style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
                    {/* Sidebar: Visible on desktop/tablet, or hidden on mobile inner pages */}
                    {(!isMobile || isRootAccountPage) && (
                        <aside
                            className="account-sidebar"
                            style={{
                                width: isMobile ? '100%' : '280px',
                                flexShrink: 0,
                                position: isMobile ? 'static' : 'sticky',
                                top: '88px',
                                background: '#ffffff',
                                borderRadius: 16,
                                border: '1px solid #f0f0f0',
                                boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
                                padding: 12,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                            }}
                            aria-label="Account Navigation"
                        >
                            <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                {navItems.map((item) => {
                                    const Icon = item.icon;
                                    const isActive = pathname === item.href || (item.href === '/account/orders' && pathname.startsWith('/account/orders/'));
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            aria-current={isActive ? 'page' : undefined}
                                            className="account-nav-link"
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 12,
                                                padding: '12px 16px',
                                                minHeight: '48px',
                                                borderRadius: 10,
                                                textDecoration: 'none',
                                                fontFamily: "'Inter', sans-serif",
                                                fontSize: 14,
                                                fontWeight: isActive ? 700 : 500,
                                                background: isActive ? 'var(--account-nav-active-bg, #1a1a1a)' : 'transparent',
                                                color: isActive ? 'var(--account-nav-active-text, #ffffff)' : '#333333',
                                                transition: 'all 0.15s ease',
                                                outline: 'none',
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                                <Icon size={18} color={isActive ? 'var(--account-nav-active-text, #ffffff)' : '#666666'} />
                                                <span>{item.label}</span>
                                            </div>
                                            {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                                                <span
                                                    style={{
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        padding: '2px 8px',
                                                        borderRadius: 12,
                                                        background: isActive ? 'var(--account-nav-active-badge-bg, #ffffff)' : '#f0f0f0',
                                                        color: isActive ? 'var(--account-nav-active-badge-text, #111111)' : '#555555',
                                                    }}
                                                >
                                                    {item.badgeCount}
                                                </span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </nav>

                            {/* Sign Out Button (Destructive red) */}
                            <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
                                <button
                                    type="button"
                                    onClick={handleSignOut}
                                    className="account-signout-btn"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 12,
                                        width: '100%',
                                        padding: '12px 16px',
                                        minHeight: '48px',
                                        borderRadius: 10,
                                        border: '1px solid #fee2e2',
                                        background: '#fff5f5',
                                        color: '#ef4444',
                                        fontSize: 14,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        fontFamily: "'Inter', sans-serif",
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <LogOut size={18} color="#ef4444" />
                                    <span>Sign Out</span>
                                </button>
                            </div>
                        </aside>
                    )}

                    {/* Right Content Column (fills remaining width on desktop) */}
                    {(!isMobile || !isRootAccountPage) && (
                        <div
                            className="account-content-pane"
                            style={{
                                flex: 1,
                                minWidth: 0,
                                width: isMobile ? '100%' : 'auto',
                            }}
                        >
                            {children}
                        </div>
                    )}
                </div>
            </main>

            <style>{`
                .account-sidebar {
                    --account-nav-active-bg: #1a1a1a;
                    --account-nav-active-text: #ffffff;
                    --account-nav-active-badge-bg: #ffffff;
                    --account-nav-active-badge-text: #111111;
                }
                .account-nav-link:hover:not([aria-current="page"]) {
                    background: #f4f4f0 !important;
                    color: #1a1a1a !important;
                }
                .account-nav-link[aria-current="page"]:hover {
                    background: var(--account-nav-active-bg, #1a1a1a) !important;
                    color: var(--account-nav-active-text, #ffffff) !important;
                }
                .account-nav-link:focus-visible {
                    box-shadow: 0 0 0 2px #1a1a1a !important;
                }
                .account-nav-link[aria-current="page"]:focus-visible {
                    box-shadow: 0 0 0 2px #1a1a1a, 0 0 0 4px #ffffff !important;
                }
                .account-signout-btn:hover {
                    background: #fee2e2 !important;
                    border-color: #fca5a5 !important;
                }
                @media (max-width: 768px) {
                    .account-grid-layout {
                        flex-direction: column !important;
                    }
                    .account-sidebar {
                        width: 100% !important;
                        position: static !important;
                    }
                }
            `}</style>
        </div>
    );
}
