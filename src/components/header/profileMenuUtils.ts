import { buildMobileSignInHref } from './mobileMenuUtils.ts';

export interface HeaderUserLike {
    email?: string | null;
    name?: string | null;
    fullName?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
    image?: string | null;
    role?: string | null;
}

export interface HeaderProfileLike {
    full_name?: string | null;
    display_name?: string | null;
    avatar_url?: string | null;
    role?: string | null;
}

/**
 * Resolves the single uppercase character initial for the signed-in header avatar.
 */
export function resolveHeaderAvatarInitial(
    user?: HeaderUserLike | null,
    profile?: HeaderProfileLike | null
): string {
    const raw = (
        profile?.display_name ||
        profile?.full_name ||
        user?.displayName ||
        user?.fullName ||
        user?.name ||
        user?.email ||
        'U'
    ).trim();
    return (raw.charAt(0) || 'U').toUpperCase();
}

/**
 * Resolves the accessible aria-label for the signed-in header profile link.
 * Always returns "My profile" without exposing an email address in the header DOM.
 */
export function resolveHeaderProfileAriaLabel(
    user?: HeaderUserLike | null,
    profile?: HeaderProfileLike | null
): string {
    void user;
    void profile;
    return 'My profile';
}

/**
 * Returns true when the current pathname is the user profile / account page.
 */
export function isProfileRouteActive(pathname: string): boolean {
    const clean = (pathname || '/').trim() || '/';
    return (
        clean === '/profile' ||
        clean.startsWith('/profile/') ||
        clean === '/account' ||
        clean.startsWith('/account/')
    );
}

/**
 * Returns true when the current pathname is inside the admin dashboard.
 */
export function isAdminRouteActive(pathname: string): boolean {
    const clean = (pathname || '/').trim() || '/';
    return clean === '/admin' || clean.startsWith('/admin/');
}

/**
 * Returns true when the signed-in user has admin privileges.
 */
export function isHeaderUserAdmin(
    role?: string | null,
    user?: HeaderUserLike | null,
    profile?: HeaderProfileLike | null
): boolean {
    const isAdminRole = (r?: string | null) => r === 'admin' || r === 'superadmin';
    return isAdminRole(role) || isAdminRole(user?.role) || isAdminRole(profile?.role);
}

/**
 * Builds the logged-out sign-in link href with a validated same-origin callbackUrl.
 */
export function buildHeaderSignInHref(pathname: string, currentSearch = ''): string {
    return buildMobileSignInHref(pathname, currentSearch);
}

