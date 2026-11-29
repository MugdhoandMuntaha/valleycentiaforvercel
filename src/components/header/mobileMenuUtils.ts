import { getSafeCallbackUrl } from '../../lib/auth-helpers.ts';
import type { NavLink } from './constants.ts';

/**
 * Fallback top-level navigation links that do not depend on dynamic category data.
 * Displayed if the category database fetch fails or returns empty.
 */
export const FALLBACK_TOP_LEVEL_LINKS: NavLink[] = [
    { name: 'Shop All', href: '/shop', hasDropdown: false },
    { name: 'Offers', href: '/shop?deal=active', hasDropdown: false },
    { name: 'About Us', href: '/about', hasDropdown: false },
];

/**
 * Normalizes a query string so it always starts with '?' when non-empty, or '' when empty.
 */
export function normalizeQueryString(search?: string | null): string {
    if (!search) return '';
    const trimmed = search.trim();
    if (!trimmed || trimmed === '?') return '';
    return trimmed.startsWith('?') ? trimmed : `?${trimmed}`;
}

/**
 * Builds a safe `/auth?callbackUrl=...` destination for the Sign In / Register button
 * so the user returns to their exact current page and query string after logging in.
 */
export function buildMobileSignInHref(pathname: string, search?: string | null): string {
    const cleanPath = (pathname || '/').trim() || '/';
    const normalizedSearch = normalizeQueryString(search);

    // If the user is already on an auth page, preserve any existing callbackUrl/redirect_url param
    if (cleanPath === '/auth' || cleanPath.startsWith('/auth/')) {
        if (normalizedSearch) {
            const params = new URLSearchParams(normalizedSearch.slice(1));
            const existing = params.get('callbackUrl') || params.get('redirect_url');
            const safeExisting = getSafeCallbackUrl(existing, '');
            if (safeExisting) {
                return `/auth?callbackUrl=${encodeURIComponent(safeExisting)}`;
            }
        }
        return '/auth';
    }

    const combined = `${cleanPath}${normalizedSearch}`;
    const safeCallback = getSafeCallbackUrl(combined, '/');
    return `/auth?callbackUrl=${encodeURIComponent(safeCallback)}`;
}

/**
 * Builds the `/shop?q=...` search URL for a submitted mobile drawer search query.
 * Returns null if the query is empty or whitespace-only.
 */
export function buildDrawerSearchSubmitHref(query: string): string | null {
    const trimmed = (query || '').trim();
    if (!trimmed) return null;
    return `/shop?q=${encodeURIComponent(trimmed)}`;
}

/**
 * Determines whether a navigation item href matches the current pathname + search.
 */
export function isNavHrefActive(itemHref: string, pathname: string, search?: string | null): boolean {
    if (!itemHref || !pathname) return false;
    const target = itemHref.trim();
    const currentPath = pathname.trim();
    const currentSearch = normalizeQueryString(search);
    const currentFull = `${currentPath}${currentSearch}`;

    // Exact full path + query match (e.g. /shop?type=shampoo, /shop?deal=active)
    if (target === currentFull) {
        return true;
    }

    // Handle /about and /about-us equivalence
    if ((target === '/about' || target === '/about-us') && (currentPath === '/about' || currentPath === '/about-us')) {
        return true;
    }

    // Handle account hub and subroute equivalence
    if (target === '/account' || target === '/profile') {
        if (currentPath === '/account' || currentPath === '/account/profile' || currentPath === '/profile') {
            return true;
        }
    }
    if (target === '/account/orders' || target === '/profile?tab=orders') {
        if (currentPath.startsWith('/account/orders') || (currentPath === '/profile' && currentSearch.includes('tab=orders'))) {
            return true;
        }
    }
    if (target === '/account/wishlist' || target === '/profile?tab=wishlist') {
        if (currentPath.startsWith('/account/wishlist') || (currentPath === '/profile' && currentSearch.includes('tab=wishlist'))) {
            return true;
        }
    }

    // Parse query parameters when both are on the same pathname (e.g. /shop)
    const [targetPath, targetRawQuery] = target.split('?');
    if (targetPath !== currentPath) {
        return false;
    }

    // If the link has no query string (e.g. "Shop All" -> "/shop"), it is only active when no filter query is set
    if (!targetRawQuery) {
        if (!currentSearch) return true;
        const currentParams = new URLSearchParams(currentSearch.slice(1));
        const filterKeys = ['type', 'deal', 'section', 'category', 'brand', 'concern', 'q', 'search', 'sort', 'filter'];
        return !filterKeys.some(k => Boolean(currentParams.get(k)));
    }

    const targetParams = new URLSearchParams(targetRawQuery);
    const currentParams = new URLSearchParams(currentSearch.slice(1));
    for (const [k, v] of targetParams.entries()) {
        if (currentParams.get(k) !== v) {
            return false;
        }
    }
    return true;
}

/**
 * Returns true if the category's own href or any of its dropdown child hrefs is currently active.
 */
export function isCategoryGroupActive(link: NavLink, pathname: string, search?: string | null): boolean {
    if (isNavHrefActive(link.href, pathname, search)) {
        return true;
    }
    if (link.dropdownItems && link.dropdownItems.length > 0) {
        return link.dropdownItems.some(child => isNavHrefActive(child.href, pathname, search));
    }
    return false;
}

/**
 * Generates a stable, accessible DOM id for a category's expandable region.
 */
export function getCategoryPanelId(name: string): string {
    const slug = (name || 'category')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return `mobile-drawer-panel-${slug || 'category'}`;
}

/**
 * Formats the "View all <category>" label inside an expanded category accordion.
 */
export function getViewAllCategoryLabel(categoryName: string): string {
    const clean = (categoryName || '').trim();
    return clean ? `View all ${clean}` : 'View all';
}

/**
 * Resolves a safe display name, secondary subtitle (email), and avatar initial
 * for a logged-in user, handling missing names or long strings gracefully.
 */
export function resolveDrawerUserSummary(
    user: { fullName?: string | null; name?: string | null; displayName?: string | null; email?: string | null } | null | undefined,
    profile?: { full_name?: string | null; display_name?: string | null; avatar_url?: string | null } | null
): { displayName: string; email: string; initial: string; avatarUrl: string | null } {
    if (!user) {
        return { displayName: 'Guest', email: '', initial: 'U', avatarUrl: null };
    }
    const rawName = (
        profile?.display_name ||
        profile?.full_name ||
        user.displayName ||
        user.fullName ||
        user.name ||
        ''
    ).trim();
    const email = (user.email || '').trim();
    const emailPrefix = email ? email.split('@')[0] : '';
    const displayName = rawName || emailPrefix || 'Member';
    const initialSource = rawName || email || 'U';
    const initial = initialSource.charAt(0).toUpperCase() || 'U';
    const avatarUrl = profile?.avatar_url ? profile.avatar_url.trim() : null;

    return {
        displayName,
        email,
        initial,
        avatarUrl: avatarUrl || null,
    };
}

/**
 * Evaluates whether a touch gesture on the drawer qualifies as a left-swipe to close.
 */
export function shouldCloseOnHorizontalSwipe(
    startX: number,
    startY: number,
    endX: number,
    endY: number
): boolean {
    const deltaX = endX - startX;
    const deltaY = endY - startY;
    return deltaX <= -60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5;
}
