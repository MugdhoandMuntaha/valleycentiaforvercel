'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
    Search,
    User,
    X,
    ChevronDown,
    Sparkles,
    LogOut,
    Package,
    Heart,
    ArrowRight,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useAuth } from '@/lib/AuthContext';
import { useWishlist } from '@/lib/WishlistContext';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useOverlayHistory } from '@/hooks/useOverlayHistory';
import { useSearch, type SearchProduct } from '@/hooks/useSearch';
import type { NavLink } from './constants';
import {
    FALLBACK_TOP_LEVEL_LINKS,
    buildMobileSignInHref,
    buildDrawerSearchSubmitHref,
    isNavHrefActive,
    isCategoryGroupActive,
    getCategoryPanelId,
    getViewAllCategoryLabel,
    resolveDrawerUserSummary,
    shouldCloseOnHorizontalSwipe,
    normalizeQueryString,
} from './mobileMenuUtils';

export interface MobileMenuProps {
    isOpen: boolean;
    onClose: () => void;
    navLinks: NavLink[];
    navEnabled?: boolean;
    navLoading?: boolean;
    allProducts: SearchProduct[];
    triggerRef?: React.RefObject<HTMLElement | null>;
}

export default function MobileMenu({
    isOpen,
    onClose,
    navLinks,
    navEnabled = true,
    navLoading = false,
    allProducts,
    triggerRef,
}: MobileMenuProps) {
    const router = useRouter();
    const pathname = usePathname() || '/';
    const prefersReducedMotion = useReducedMotion();
    const { user, profile, role, signOut } = useAuth();
    const { wishlistCount } = useWishlist();

    const [currentSearch, setCurrentSearch] = useState<string>('');
    const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
    const [searchFocused, setSearchFocused] = useState(false);

    const drawerPanelRef = useRef<HTMLDivElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const touchStartRef = useRef<{ x: number; y: number } | null>(null);

    useBodyScrollLock(isOpen);

    const { closeForNavigation } = useOverlayHistory({
        overlayId: 'mobile-menu-drawer',
        isOpen,
        onClose,
        triggerRef,
        closeOtherOverlays: true,
    });

    const {
        searchQuery,
        setSearchQuery,
        filteredProducts,
        hasQuery,
        resetSearch,
    } = useSearch(allProducts);

    // Synchronize current location search params when drawer opens or route changes
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const updateSearch = () => {
            setCurrentSearch(window.location.search || '');
        };
        updateSearch();
        window.addEventListener('popstate', updateSearch);
        return () => window.removeEventListener('popstate', updateSearch);
    }, [pathname, isOpen]);

    // When drawer opens, move focus inside the dialog
    useEffect(() => {
        if (!isOpen) return;
        const raf = requestAnimationFrame(() => {
            closeBtnRef.current?.focus({ preventScroll: true });
        });
        return () => cancelAnimationFrame(raf);
    }, [isOpen]);

    // Escape key to close + Focus trap inside the drawer while open
    useEffect(() => {
        if (!isOpen || typeof document === 'undefined') return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose();
                return;
            }

            if (e.key === 'Tab' && drawerPanelRef.current) {
                const focusables = Array.from(
                    drawerPanelRef.current.querySelectorAll<HTMLElement>(
                        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                    )
                ).filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null);

                if (focusables.length === 0) return;

                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                const active = document.activeElement as HTMLElement | null;

                if (e.shiftKey) {
                    if (!active || active === first || !drawerPanelRef.current.contains(active)) {
                        e.preventDefault();
                        last.focus();
                    }
                } else {
                    if (!active || active === last || !drawerPanelRef.current.contains(active)) {
                        e.preventDefault();
                        first.focus();
                    }
                }
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    // Navigate cleanly from a link inside the drawer without leaving a stale overlay history entry
    const handleNavigateLink = useCallback(
        (e: React.MouseEvent<HTMLAnchorElement>, targetHref: string) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                return;
            }
            const currentFull =
                typeof window !== 'undefined'
                    ? `${window.location.pathname}${normalizeQueryString(window.location.search)}`
                    : `${pathname}${normalizeQueryString(currentSearch)}`;

            resetSearch();

            if (targetHref.trim() === currentFull) {
                // Already on the exact target URL: close drawer and pop synthetic overlay entry
                e.preventDefault();
                onClose();
                return;
            }

            // Close drawer and consume synthetic overlay history entry so `<Link replace>`
            // overwrites the synthetic overlay entry in-place with the new destination route.
            closeForNavigation();
        },
        [pathname, currentSearch, onClose, closeForNavigation, resetSearch]
    );

    const handleSearchSubmit = useCallback(
        (e: React.FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const submitHref = buildDrawerSearchSubmitHref(searchQuery);
            if (!submitHref) return;

            const currentFull =
                typeof window !== 'undefined'
                    ? `${window.location.pathname}${normalizeQueryString(window.location.search)}`
                    : `${pathname}${normalizeQueryString(currentSearch)}`;

            resetSearch();

            if (submitHref === currentFull) {
                onClose();
                return;
            }

            closeForNavigation();
            router.replace(submitHref);
        },
        [searchQuery, pathname, currentSearch, resetSearch, onClose, closeForNavigation, router]
    );

    const handleToggleCategory = useCallback((categoryName: string) => {
        setExpandedCategory(prev => (prev === categoryName ? null : categoryName));
    }, []);

    const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
        if (e.touches.length !== 1) return;
        touchStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
        };
    }, []);

    const handleTouchEnd = useCallback(
        (e: React.TouchEvent<HTMLDivElement>) => {
            if (!touchStartRef.current || e.changedTouches.length !== 1) return;
            const { x: startX, y: startY } = touchStartRef.current;
            touchStartRef.current = null;
            const endX = e.changedTouches[0].clientX;
            const endY = e.changedTouches[0].clientY;
            if (shouldCloseOnHorizontalSwipe(startX, startY, endX, endY)) {
                onClose();
            }
        },
        [onClose]
    );

    const signInHref = buildMobileSignInHref(pathname, currentSearch);
    const userSummary = resolveDrawerUserSummary(user, profile);
    const isAdminUser = role === 'admin' || user?.role === 'admin';
    const [skeletonVisible, setSkeletonVisible] = useState(true);

    useEffect(() => {
        if (!navEnabled || !navLoading || (navLinks && navLinks.length > 0)) {
            setSkeletonVisible(false);
            return;
        }
        // Cap skeleton placeholder to ~1.5s max, then disappear silently
        const timer = setTimeout(() => {
            setSkeletonVisible(false);
        }, 1500);
        return () => clearTimeout(timer);
    }, [navEnabled, navLoading, navLinks]);

    const hasLoadedLinks = navEnabled && Boolean(navLinks && navLinks.length > 0);
    const displayedLinks = hasLoadedLinks
        ? navLinks
        : (navEnabled && navLoading && skeletonVisible ? [] : FALLBACK_TOP_LEVEL_LINKS);

    const backdropTransition = prefersReducedMotion ? { duration: 0 } : { duration: 0.22 };
    const panelTransition = prefersReducedMotion
        ? { duration: 0 }
        : { type: 'tween' as const, ease: [0.16, 1, 0.3, 1] as [number, number, number, number], duration: 0.32 };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={backdropTransition}
                    className="mobile-drawer-backdrop"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1200,
                        background: 'var(--drawer-backdrop)',
                    }}
                    onClick={onClose}
                >
                    <motion.div
                        ref={drawerPanelRef}
                        id="mobile-menu-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation menu"
                        initial={prefersReducedMotion ? { opacity: 0 } : { x: '-100%' }}
                        animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { x: '-100%' }}
                        transition={panelTransition}
                        onClick={(e) => e.stopPropagation()}
                        onTouchStart={handleTouchStart}
                        onTouchEnd={handleTouchEnd}
                        className="mobile-drawer-panel"
                        style={{
                            position: 'fixed',
                            left: 0,
                            top: 0,
                            bottom: 0,
                            height: '100dvh',
                            maxHeight: '100dvh',
                            width: 'min(320px, calc(100vw - 44px))',
                            background: 'var(--drawer-bg)',
                            color: 'var(--drawer-text)',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            borderRight: '1px solid var(--drawer-border)',
                        }}
                    >
                        {/* ── Zone 1: Pinned Black Header + Search Bar ── */}
                        <div
                            style={{
                                flexShrink: 0,
                                background: 'var(--drawer-header-bg)',
                                padding: '14px 16px 14px',
                                borderBottom: '1px solid var(--drawer-border)',
                            }}
                        >
                            {/* Top Row: Blended Logo + 44x44px Close Button */}
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    marginBottom: '14px',
                                }}
                            >
                                <Link
                                    href="/"
                                    replace
                                    onClick={(e) => handleNavigateLink(e, '/')}
                                    aria-label="ValleyCentia Home"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        minHeight: '44px',
                                        padding: '4px 0',
                                        borderRadius: '6px',
                                    }}
                                >
                                    <Image
                                        src="/logo69.png"
                                        alt="ValleyCentia Logo"
                                        width={140}
                                        height={42}
                                        priority
                                        unoptimized
                                        style={{
                                            height: '32px',
                                            width: 'auto',
                                            objectFit: 'contain',
                                            display: 'block',
                                        }}
                                    />
                                </Link>
                                <button
                                    ref={closeBtnRef}
                                    type="button"
                                    onClick={onClose}
                                    aria-label="Close menu"
                                    style={{
                                        width: '44px',
                                        height: '44px',
                                        borderRadius: '50%',
                                        background: 'var(--drawer-surface)',
                                        border: '1px solid rgba(255, 255, 255, 0.32)',
                                        color: 'var(--drawer-accent)',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexShrink: 0,
                                        transition: 'background-color 0.18s ease, border-color 0.18s ease',
                                    }}
                                >
                                    <X size={20} strokeWidth={2.2} />
                                </button>
                            </div>

                            {/* Search Form */}
                            <form
                                role="search"
                                onSubmit={handleSearchSubmit}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    background: 'var(--drawer-surface)',
                                    borderRadius: '10px',
                                    border: searchFocused
                                        ? '1px solid var(--drawer-accent)'
                                        : '1px solid var(--drawer-border)',
                                    padding: '0 12px',
                                    height: '44px',
                                    transition: 'border-color 0.18s ease',
                                }}
                            >
                                <button
                                    type="submit"
                                    aria-label="Submit search"
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        padding: '4px',
                                        marginRight: '4px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--drawer-accent)',
                                        cursor: 'pointer',
                                        flexShrink: 0,
                                    }}
                                >
                                    <Search size={17} />
                                </button>
                                <input
                                    type="search"
                                    name="q"
                                    id="drawer-site-search"
                                    enterKeyHint="search"
                                    placeholder="Search products..."
                                    aria-label="Search products"
                                    autoComplete="off"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                    data-bwignore="true"
                                    data-form-type="other"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onFocus={() => setSearchFocused(true)}
                                    onBlur={() => setSearchFocused(false)}
                                    className="mobile-drawer-search-input"
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        outline: 'none',
                                        width: '100%',
                                        fontSize: '16px',
                                        color: 'var(--drawer-accent)',
                                        padding: '0 6px',
                                        fontFamily: 'var(--font-outfit), sans-serif',
                                    }}
                                />
                                {hasQuery && (
                                    <button
                                        type="button"
                                        onClick={() => resetSearch()}
                                        aria-label="Clear search"
                                        style={{
                                            background: 'rgba(255, 255, 255, 0.08)',
                                            border: 'none',
                                            color: 'var(--drawer-text-muted)',
                                            width: '24px',
                                            height: '24px',
                                            borderRadius: '50%',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            flexShrink: 0,
                                        }}
                                    >
                                        <X size={13} />
                                    </button>
                                )}
                            </form>
                        </div>

                        {/* ── Zone 2: Scrollable Navigation & Live Search Results ── */}
                        <div
                            className="mobile-drawer-scroll"
                            style={{
                                flex: 1,
                                overflowY: 'auto',
                                padding: '8px 16px 16px',
                            }}
                        >
                            {/* Live Search Results Panel */}
                            {hasQuery && (
                                <div
                                    style={{
                                        background: 'var(--drawer-surface)',
                                        border: '1px solid var(--drawer-border)',
                                        borderRadius: '12px',
                                        padding: '10px',
                                        marginBottom: '12px',
                                    }}
                                >
                                    {filteredProducts.length > 0 ? (
                                        <>
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '8px',
                                                    maxHeight: '240px',
                                                    overflowY: 'auto',
                                                }}
                                            >
                                                {filteredProducts.slice(0, 6).map((product) => (
                                                    <Link
                                                        key={product.id}
                                                        href={product.href}
                                                        replace
                                                        onClick={(e) => handleNavigateLink(e, product.href)}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '10px',
                                                            padding: '6px',
                                                            borderRadius: '8px',
                                                            textDecoration: 'none',
                                                            color: 'var(--drawer-text)',
                                                            background: 'var(--drawer-surface-elevated)',
                                                        }}
                                                    >
                                                        <div
                                                            style={{
                                                                width: '42px',
                                                                height: '42px',
                                                                borderRadius: '6px',
                                                                overflow: 'hidden',
                                                                flexShrink: 0,
                                                                position: 'relative',
                                                                background: '#1f1f23',
                                                            }}
                                                        >
                                                            <Image
                                                                src={product.image}
                                                                alt={product.name}
                                                                fill
                                                                sizes="42px"
                                                                style={{ objectFit: 'cover' }}
                                                            />
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <p
                                                                style={{
                                                                    margin: '0 0 2px 0',
                                                                    fontSize: '13px',
                                                                    fontWeight: 600,
                                                                    whiteSpace: 'nowrap',
                                                                    overflow: 'hidden',
                                                                    textOverflow: 'ellipsis',
                                                                    color: 'var(--drawer-text)',
                                                                }}
                                                            >
                                                                {product.name}
                                                            </p>
                                                            <p
                                                                style={{
                                                                    margin: 0,
                                                                    fontSize: '12px',
                                                                    fontWeight: 700,
                                                                    color: 'var(--drawer-accent)',
                                                                }}
                                                            >
                                                                ৳{product.price}
                                                            </p>
                                                        </div>
                                                    </Link>
                                                ))}
                                            </div>
                                            <Link
                                                href={buildDrawerSearchSubmitHref(searchQuery) || '/shop'}
                                                replace
                                                onClick={(e) =>
                                                    handleNavigateLink(
                                                        e,
                                                        buildDrawerSearchSubmitHref(searchQuery) || '/shop'
                                                    )
                                                }
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '6px',
                                                    marginTop: '10px',
                                                    padding: '10px 12px',
                                                    borderRadius: '8px',
                                                    borderTop: '1px solid var(--drawer-border)',
                                                    color: 'var(--drawer-accent)',
                                                    fontSize: '13px',
                                                    fontWeight: 600,
                                                    textDecoration: 'none',
                                                }}
                                            >
                                                View all results for &ldquo;{searchQuery.trim()}&rdquo;
                                                <ArrowRight size={14} />
                                            </Link>
                                        </>
                                    ) : (
                                        <p
                                            style={{
                                                margin: 0,
                                                padding: '8px 4px',
                                                fontSize: '13px',
                                                color: 'var(--drawer-text-muted)',
                                                textAlign: 'center',
                                            }}
                                        >
                                            No matching products found
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Main Navigation Landmark */}
                            <nav aria-label="Main menu">
                                {/* Loading Skeleton when categories are actively being fetched with navigation ON (capped to ~1.5s) */}
                                {navEnabled && navLoading && skeletonVisible && !hasLoadedLinks && (
                                    <div aria-busy="true" aria-label="Loading categories">
                                        {[1, 2, 3].map((idx) => (
                                            <div
                                                key={idx}
                                                style={{
                                                    height: '50px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    borderBottom: '1px solid var(--drawer-border)',
                                                    padding: '0 8px',
                                                }}
                                            >
                                                <div
                                                    className="shimmer"
                                                    style={{
                                                        width: `${100 + idx * 18}px`,
                                                        height: '14px',
                                                        borderRadius: '6px',
                                                        background: 'var(--drawer-surface-elevated)',
                                                    }}
                                                />
                                                <div
                                                    style={{
                                                        width: '16px',
                                                        height: '16px',
                                                        borderRadius: '4px',
                                                        background: 'var(--drawer-surface-elevated)',
                                                    }}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Navigation Items */}
                                {displayedLinks.map((link) => (
                                    <MobileNavItem
                                        key={link.name}
                                        link={link}
                                        isExpanded={expandedCategory === link.name}
                                        onToggle={() => handleToggleCategory(link.name)}
                                        onNavigate={handleNavigateLink}
                                        pathname={pathname}
                                        currentSearch={currentSearch}
                                        prefersReducedMotion={Boolean(prefersReducedMotion)}
                                    />
                                ))}
                            </nav>
                        </div>

                        {/* ── Zone 3: Pinned Bottom Account Footer (Safe-Area Aware) ── */}
                        <div
                            style={{
                                flexShrink: 0,
                                background: 'var(--drawer-header-bg)',
                                borderTop: '1px solid var(--drawer-border)',
                                padding: '14px 16px calc(16px + env(safe-area-inset-bottom, 0px))',
                            }}
                        >
                            {user ? (
                                <div>
                                    {/* User Identity Card */}
                                    <div
                                        style={{
                                            padding: '10px 12px',
                                            background: 'var(--drawer-surface)',
                                            borderRadius: '10px',
                                            border: '1px solid var(--drawer-border)',
                                            marginBottom: '10px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '10px',
                                        }}
                                    >
                                        <div
                                            style={{
                                                width: '36px',
                                                height: '36px',
                                                borderRadius: '50%',
                                                background: 'var(--drawer-accent)',
                                                color: 'var(--drawer-accent-contrast)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontSize: '14px',
                                                fontWeight: 800,
                                                flexShrink: 0,
                                            }}
                                        >
                                            {userSummary.initial}
                                        </div>
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <p
                                                style={{
                                                    margin: 0,
                                                    fontSize: '13px',
                                                    color: 'var(--drawer-text)',
                                                    fontWeight: 700,
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {userSummary.displayName}
                                            </p>
                                            {userSummary.email && (
                                                <p
                                                    style={{
                                                        margin: '1px 0 0 0',
                                                        fontSize: '11px',
                                                        color: 'var(--drawer-text-muted)',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {userSummary.email}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Account Links: My Account, My Orders, Wishlist */}
                                    <div
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: '1fr 1fr',
                                            gap: '6px',
                                            marginBottom: '6px',
                                        }}
                                    >
                                        <Link
                                            href="/account"
                                            replace
                                            onClick={(e) => handleNavigateLink(e, '/account')}
                                            aria-current={
                                                isNavHrefActive('/account', pathname, currentSearch)
                                                    ? 'page'
                                                    : undefined
                                            }
                                            className={`mobile-drawer-row ${
                                                isNavHrefActive('/account', pathname, currentSearch)
                                                    ? 'is-active'
                                                    : ''
                                            }`}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                minHeight: '44px',
                                                padding: '8px 10px',
                                                borderRadius: '8px',
                                                border: '1px solid var(--drawer-border-subtle)',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                                textDecoration: 'none',
                                            }}
                                        >
                                            <User size={15} style={{ color: 'var(--drawer-accent)', flexShrink: 0 }} />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                My Account
                                            </span>
                                        </Link>

                                        <Link
                                            href="/account/orders"
                                            replace
                                            onClick={(e) => handleNavigateLink(e, '/account/orders')}
                                            aria-current={
                                                isNavHrefActive('/account/orders', pathname, currentSearch)
                                                    ? 'page'
                                                    : undefined
                                            }
                                            className={`mobile-drawer-row ${
                                                isNavHrefActive('/account/orders', pathname, currentSearch)
                                                    ? 'is-active'
                                                    : ''
                                            }`}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                minHeight: '44px',
                                                padding: '8px 10px',
                                                borderRadius: '8px',
                                                border: '1px solid var(--drawer-border-subtle)',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                                textDecoration: 'none',
                                            }}
                                        >
                                            <Package size={15} style={{ color: 'var(--drawer-accent)', flexShrink: 0 }} />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                My Orders
                                            </span>
                                        </Link>
                                    </div>

                                    <div
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: isAdminUser ? '1fr 1fr' : '1fr',
                                            gap: '6px',
                                            marginBottom: '8px',
                                        }}
                                    >
                                        <Link
                                            href="/account/wishlist"
                                            replace
                                            onClick={(e) => handleNavigateLink(e, '/account/wishlist')}
                                            aria-current={
                                                isNavHrefActive('/account/wishlist', pathname, currentSearch)
                                                    ? 'page'
                                                    : undefined
                                            }
                                            className={`mobile-drawer-row ${
                                                isNavHrefActive('/account/wishlist', pathname, currentSearch)
                                                    ? 'is-active'
                                                    : ''
                                            }`}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '8px',
                                                minHeight: '44px',
                                                padding: '8px 10px',
                                                borderRadius: '8px',
                                                border: '1px solid var(--drawer-border-subtle)',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                                textDecoration: 'none',
                                            }}
                                        >
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                <Heart size={15} style={{ color: 'var(--drawer-accent)', flexShrink: 0 }} />
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    Wishlist
                                                </span>
                                            </span>
                                            {wishlistCount > 0 && (
                                                <span
                                                    style={{
                                                        background: 'var(--drawer-accent)',
                                                        color: 'var(--drawer-accent-contrast)',
                                                        fontSize: '11px',
                                                        fontWeight: 800,
                                                        padding: '1px 7px',
                                                        borderRadius: '9999px',
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    {wishlistCount}
                                                </span>
                                            )}
                                        </Link>

                                        {isAdminUser && (
                                            <Link
                                                href="/admin"
                                                replace
                                                onClick={(e) => handleNavigateLink(e, '/admin')}
                                                className="mobile-drawer-row"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '8px',
                                                    minHeight: '44px',
                                                    padding: '8px 10px',
                                                    borderRadius: '8px',
                                                    border: '1px solid var(--drawer-border-subtle)',
                                                    fontSize: '13px',
                                                    fontWeight: 600,
                                                    textDecoration: 'none',
                                                }}
                                            >
                                                <Sparkles size={15} style={{ color: 'var(--drawer-accent)', flexShrink: 0 }} />
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    Admin Panel
                                                </span>
                                            </Link>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        aria-label="Sign out"
                                        onClick={async () => {
                                            onClose();
                                            await signOut();
                                            router.refresh();
                                        }}
                                        className="mobile-drawer-row"
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '8px',
                                            width: '100%',
                                            minHeight: '44px',
                                            padding: '10px 12px',
                                            borderRadius: '8px',
                                            background: 'var(--drawer-surface)',
                                            border: '1px solid rgba(239, 68, 68, 0.35)',
                                            color: '#ef4444',
                                            fontSize: '13px',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <LogOut size={15} />
                                        Sign Out
                                    </button>
                                </div>
                            ) : (
                                <Link
                                    href={signInHref}
                                    replace
                                    onClick={(e) => handleNavigateLink(e, signInHref)}
                                    className="mobile-drawer-cta"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '10px',
                                        width: '100%',
                                        minHeight: '48px',
                                        padding: '12px 16px',
                                        borderRadius: '10px',
                                        fontSize: '14px',
                                        fontWeight: 700,
                                        letterSpacing: '0.4px',
                                        textDecoration: 'none',
                                        textTransform: 'uppercase',
                                    }}
                                >
                                    <User size={18} strokeWidth={2.3} />
                                    Sign In / Register
                                </Link>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

interface MobileNavItemProps {
    link: NavLink;
    isExpanded: boolean;
    onToggle: () => void;
    onNavigate: (e: React.MouseEvent<HTMLAnchorElement>, targetHref: string) => void;
    pathname: string;
    currentSearch: string;
    prefersReducedMotion: boolean;
}

function MobileNavItem({
    link,
    isExpanded,
    onToggle,
    onNavigate,
    pathname,
    currentSearch,
    prefersReducedMotion,
}: MobileNavItemProps) {
    const dropdownItems = link.dropdownItems;
    const hasSubcategories = Boolean(link.hasDropdown && dropdownItems && dropdownItems.length > 0);
    const panelId = getCategoryPanelId(link.name);
    const isDirectActive = isNavHrefActive(link.href, pathname, currentSearch);
    const isGroupActive = isCategoryGroupActive(link, pathname, currentSearch);

    // If the item has no subcategories, render as a direct full-row Link
    if (!hasSubcategories) {
        return (
            <div style={{ borderBottom: '1px solid var(--drawer-border)', padding: '3px 0' }}>
                <Link
                    href={link.href}
                    replace
                    onClick={(e) => onNavigate(e, link.href)}
                    aria-current={isDirectActive ? 'page' : undefined}
                    className={`mobile-drawer-row ${isDirectActive ? 'is-active' : ''}`}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minHeight: '48px',
                        padding: '11px 12px',
                        borderRadius: '8px',
                        fontSize: '15px',
                        fontWeight: 600,
                        letterSpacing: '0.2px',
                        textDecoration: 'none',
                    }}
                >
                    <span>{link.name}</span>
                </Link>
            </div>
        );
    }

    // Expandable category row: full-row <button> toggles the submenu
    return (
        <div style={{ borderBottom: '1px solid var(--drawer-border)', padding: '3px 0' }}>
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={isExpanded}
                aria-controls={panelId}
                className={`mobile-drawer-row ${isExpanded || isGroupActive ? 'is-active' : ''}`}
                style={{
                    width: '100%',
                    minHeight: '48px',
                    padding: '11px 12px',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    fontSize: '15px',
                    fontWeight: 600,
                    letterSpacing: '0.2px',
                    textAlign: 'left',
                    color: isExpanded || isGroupActive ? 'var(--drawer-accent)' : 'var(--drawer-text)',
                }}
            >
                <span>{link.name}</span>
                <ChevronDown
                    size={18}
                    style={{
                        color: 'var(--drawer-accent)',
                        flexShrink: 0,
                        transition: prefersReducedMotion ? 'none' : 'transform 0.2s ease',
                        transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                    }}
                />
            </button>

            <AnimatePresence initial={false}>
                {isExpanded && dropdownItems && (
                    <motion.div
                        id={panelId}
                        role="region"
                        aria-label={`${link.name} subcategories`}
                        initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                        animate={prefersReducedMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
                        style={{
                            overflow: 'hidden',
                            padding: '4px 0 8px 8px',
                        }}
                    >
                        <div
                            style={{
                                background: 'var(--drawer-surface)',
                                borderLeft: '2px solid var(--drawer-accent)',
                                borderRadius: '0 10px 10px 0',
                                overflow: 'hidden',
                            }}
                        >
                            {/* "View all <Category>" Link */}
                            <Link
                                href={link.href}
                                replace
                                onClick={(e) => onNavigate(e, link.href)}
                                aria-current={isDirectActive ? 'page' : undefined}
                                className={`mobile-drawer-sublink ${isDirectActive ? 'is-active' : ''}`}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    minHeight: '44px',
                                    padding: '10px 14px',
                                    fontSize: '13.5px',
                                    fontWeight: 600,
                                    color: 'var(--drawer-accent)',
                                    textDecoration: 'none',
                                    borderBottom: '1px solid var(--drawer-border)',
                                }}
                            >
                                <span>{getViewAllCategoryLabel(link.name)}</span>
                                <ArrowRight size={14} style={{ flexShrink: 0 }} />
                            </Link>

                            {/* Real Subcategory Links */}
                            {dropdownItems.map((item, idx) => {
                                const isSubActive = isNavHrefActive(item.href, pathname, currentSearch);
                                return (
                                    <Link
                                        key={`${item.name}-${idx}`}
                                        href={item.href}
                                        replace
                                        onClick={(e) => onNavigate(e, item.href)}
                                        aria-current={isSubActive ? 'page' : undefined}
                                        className={`mobile-drawer-sublink ${isSubActive ? 'is-active' : ''}`}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            minHeight: '44px',
                                            padding: '10px 14px',
                                            fontSize: '13.5px',
                                            fontWeight: isSubActive ? 600 : 500,
                                            textDecoration: 'none',
                                            borderBottom:
                                                idx < dropdownItems.length - 1
                                                    ? '1px solid var(--drawer-border-subtle)'
                                                    : 'none',
                                        }}
                                    >
                                        <span>{item.name}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
