'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Menu, X } from 'lucide-react';
import { getSearchCatalogIndex, getNavLinks, getNavigationState, getSiteSetting } from '@/lib/db/queries';
import type { NavLinkItem } from '@/lib/db/queries';
import type { SearchProduct } from '@/hooks/useSearch';
import AnnouncementBar from '@/components/header/AnnouncementBar';
import HeaderLogo from '@/components/header/HeaderLogo';
import CartIcon from '@/components/header/CartIcon';
import ProfileMenu from '@/components/header/ProfileMenu';
import DesktopNav from '@/components/header/DesktopNav';
import SearchBar from '@/components/header/SearchBar';
import MobileSearchBar from '@/components/header/MobileSearchBar';
import MobileMenu from '@/components/header/MobileMenu';
import type { NavLink } from '@/components/header/constants';

/** Convert DB nav links to the NavLink shape used by the header */
export function toNavLinks(items: NavLinkItem[]): NavLink[] {
    return items.map(item => ({
        name: item.label,
        href: item.href,
        hasDropdown: item.children.length > 0,
        highlight: item.highlight,
        dropdownItems: item.children.length > 0
            ? item.children.map(c => ({ name: c.label, href: c.href }))
            : undefined,
    }));
}

export default function Header() {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [allProducts, setAllProducts] = useState<SearchProduct[]>([]);
    const [navLinks, setNavLinks] = useState<NavLink[]>([]);
    const [navEnabled, setNavEnabled] = useState(true);
    const [navLoading, setNavLoading] = useState(true);
    const [navError, setNavError] = useState(false);
    const [headerSettings, setHeaderSettings] = useState<{ show_announcement: boolean; announcement_text: string }>({
        show_announcement: false,
        announcement_text: 'Free shipping on orders above ৳999',
    });

    const hamburgerRef = useRef<HTMLButtonElement>(null);
    const lastToggleRef = useRef<number>(0);
    const retryCountRef = useRef(0);
    const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const fetchNavDataRef = useRef<(isRetry?: boolean) => Promise<void>>(async () => {});

    const fetchNavData = useCallback(async (isRetry = false) => {
        if (!isRetry) setNavLoading(true);
        try {
            const state = await getNavigationState();
            setNavEnabled(state.enabled);
            const mapped = toNavLinks(state.items || []);
            setNavLinks(mapped);
            setNavError(false);
            retryCountRef.current = 0;
        } catch (err) {
            console.warn('[Header] Failed to fetch nav links:', err);
            setNavError(true);
            // Silent background retry with exponential backoff (up to 2 retries)
            if (retryCountRef.current < 2) {
                const delay = Math.pow(2, retryCountRef.current) * 1000;
                retryCountRef.current += 1;
                if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
                retryTimeoutRef.current = setTimeout(() => {
                    void fetchNavDataRef.current(true);
                }, delay);
            }
        } finally {
            setNavLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchNavDataRef.current = fetchNavData;
    }, [fetchNavData]);

    const handleRetryNavLinks = useCallback(() => {
        void fetchNavData(false);
    }, [fetchNavData]);

    useEffect(() => {
        let idleHandle: number | null = null;
        let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

        const loadSearchIndex = () => {
            getSearchCatalogIndex()
                .then((items) => {
                    setAllProducts(items);
                })
                .catch(() => {});
        };

        if (typeof window !== 'undefined' && typeof (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback === 'function') {
            idleHandle = (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(loadSearchIndex, { timeout: 600 });
        } else {
            fallbackTimer = setTimeout(loadSearchIndex, 150);
        }

        void fetchNavData(false);

        getSiteSetting('header_settings')
            .then(val => {
                if (val && typeof val === 'object') {
                    setHeaderSettings(val as { show_announcement: boolean; announcement_text: string });
                }
            })
            .catch(() => {});

        return () => {
            if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
            if (idleHandle !== null && typeof window !== 'undefined' && typeof (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback === 'function') {
                (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleHandle);
            }
            if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        };
    }, [fetchNavData]);

    // When drawer opens, if previous fetch had failed, retry quietly in background
    useEffect(() => {
        if (mobileMenuOpen && navError && navLinks.length === 0) {
            void fetchNavData(true);
        }
    }, [mobileMenuOpen, navError, navLinks.length, fetchNavData]);

    // Close mobile drawer automatically if viewport is resized to desktop (> 768px)
    useEffect(() => {
        if (!mobileMenuOpen || typeof window === 'undefined') return;
        const mq = window.matchMedia('(min-width: 769px)');
        const handleChange = (e: MediaQueryListEvent | MediaQueryList) => {
            if (e.matches) {
                setMobileMenuOpen(false);
            }
        };
        if (typeof mq.addEventListener === 'function') {
            mq.addEventListener('change', handleChange);
            return () => mq.removeEventListener('change', handleChange);
        }
        mq.addListener(handleChange);
        return () => mq.removeListener(handleChange);
    }, [mobileMenuOpen]);

    const handleHamburgerToggle = useCallback(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(min-width: 769px)').matches) {
            setMobileMenuOpen(false);
            return;
        }
        const now = Date.now();
        if (now - lastToggleRef.current < 220) return;
        lastToggleRef.current = now;
        setMobileMenuOpen(prev => !prev);
    }, []);

    const handleCloseMobileMenu = useCallback(() => {
        setMobileMenuOpen(false);
    }, []);

    const headerRef = useRef<HTMLElement>(null);
    const [headerHeight, setHeaderHeight] = useState<number>(0);

    useEffect(() => {
        const updateHeight = () => {
            if (headerRef.current) {
                setHeaderHeight(headerRef.current.offsetHeight);
            }
        };

        updateHeight();

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && headerRef.current) {
            ro = new ResizeObserver(updateHeight);
            ro.observe(headerRef.current);
        }

        window.addEventListener('resize', updateHeight);
        return () => {
            if (ro) ro.disconnect();
            window.removeEventListener('resize', updateHeight);
        };
    }, [headerSettings.show_announcement]);

    return (
        <>
            {/* ===== Main Fixed Header Section ===== */}
            <header
                ref={headerRef}
                className="site-header"
                style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    width: '100%',
                    zIndex: 1000,
                    background: 'black',
                    borderBottom: '1px solid #2a2a2a',
                }}
            >
                {/* ===== ROW 1: Announcement Bar ===== */}
                <AnnouncementBar
                    show={headerSettings.show_announcement}
                    text={headerSettings.announcement_text}
                />

                {/* ===== ROW 2: Main Header ===== */}
                <div
                    className="header-inner"
                    style={{
                        maxWidth: '1400px',
                        margin: '0 auto',
                        padding: '0 32px',
                        display: 'flex',
                        alignItems: 'center',
                        height: '56px',
                        gap: '24px',
                    }}
                >
                    {/* Mobile Hamburger — left side, minimum 44x44px tap target */}
                    <button
                        ref={hamburgerRef}
                        type="button"
                        onClick={handleHamburgerToggle}
                        className="mobile-menu-btn"
                        style={{
                            background: 'none',
                            border: 'none',
                            color: '#ffffff',
                            cursor: 'pointer',
                            width: '44px',
                            height: '44px',
                            padding: '10px',
                            borderRadius: '8px',
                            display: 'none',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                        }}
                        aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
                        aria-expanded={mobileMenuOpen}
                        aria-controls="mobile-menu-drawer"
                    >
                        {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                    </button>

                    {/* Logo (left side, shifted 14px to the right) */}
                    <HeaderLogo style={{ marginLeft: '14px' }} />

                    {/* Spacer */}
                    <div style={{ flex: 1 }} />

                    {/* Desktop Search Bar + Dropdown */}
                    <SearchBar allProducts={allProducts} />

                    {/* Right Icons: Profile + Cart */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <ProfileMenu />
                        <CartIcon />
                    </div>
                </div>

                {/* ===== Mobile Search Bar ===== */}
                <MobileSearchBar allProducts={allProducts} />

                {/* ===== ROW 3: Navigation Bar ===== */}
                <DesktopNav navLinks={navEnabled ? navLinks : []} />
            </header>

            {/* ===== Preserves layout flow so body starts directly under fixed header ===== */}
            <div
                aria-hidden="true"
                style={{
                    height: headerHeight > 0 ? `${headerHeight}px` : (headerSettings.show_announcement ? '148px' : '117px'),
                    visibility: 'hidden',
                    pointerEvents: 'none',
                    flexShrink: 0,
                }}
            />

            {/* ===== Mobile Menu Drawer ===== */}
            <MobileMenu
                isOpen={mobileMenuOpen}
                onClose={handleCloseMobileMenu}
                navLinks={navEnabled ? navLinks : []}
                navEnabled={navEnabled}
                navLoading={navLoading}
                allProducts={allProducts}
                triggerRef={hamburgerRef}
            />
        </>
    );
}
