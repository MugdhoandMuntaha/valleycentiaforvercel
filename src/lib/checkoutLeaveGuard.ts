// Pure, dependency-free checkout leave-guard logic for unconfirmed orders.

export const CHECKOUT_LEAVE_WARNING_COPY = {
    title: 'Your Order Is Not Confirmed',
    description:
        'Your order is not confirmed yet. Are you sure you want to leave this page, or would you like to complete the checkout process?',
    stayLabel: 'Complete Checkout',
    leaveLabel: 'Leave This Page',
} as const;

export interface ShouldGuardCheckoutExitParams {
    isHydrated: boolean;
    sessionHydrated: boolean;
    authLoading: boolean;
    checkoutItemCount: number;
    isPaying: boolean;
    isNavigatingAway: boolean;
    isLeaveConfirmed: boolean;
}

/**
 * Returns true only when the customer has unconfirmed items in checkout
 * and is not currently completing/leaving checkout legitimately.
 */
export function shouldGuardCheckoutExit(params: ShouldGuardCheckoutExitParams): boolean {
    if (!params.isHydrated || !params.sessionHydrated || params.authLoading) {
        return false;
    }
    if (params.checkoutItemCount <= 0) {
        return false;
    }
    if (params.isPaying || params.isNavigatingAway || params.isLeaveConfirmed) {
        return false;
    }
    return true;
}

export interface ClassifyCheckoutAnchorClickParams {
    href: string | null;
    target?: string | null;
    hasDownload?: boolean;
    metaKey?: boolean;
    ctrlKey?: boolean;
    shiftKey?: boolean;
    altKey?: boolean;
    button?: number;
    currentOrigin: string;
    currentPathname: string;
}

export interface ClassifyCheckoutAnchorClickResult {
    shouldIntercept: boolean;
    destinationHref: string | null;
    isExternal: boolean;
}

/**
 * Classifies a click on an <a> tag while on Checkout to decide whether
 * it would navigate the user away from an unconfirmed checkout session.
 */
export function classifyCheckoutAnchorClick(
    params: ClassifyCheckoutAnchorClickParams
): ClassifyCheckoutAnchorClickResult {
    const noIntercept: ClassifyCheckoutAnchorClickResult = {
        shouldIntercept: false,
        destinationHref: null,
        isExternal: false,
    };

    if (!params.href || typeof params.href !== 'string') {
        return noIntercept;
    }

    const rawHref = params.href.trim();
    if (!rawHref) {
        return noIntercept;
    }

    if (params.metaKey || params.ctrlKey || params.shiftKey || params.altKey) {
        return noIntercept;
    }
    if (params.button !== undefined && params.button !== 0) {
        return noIntercept;
    }
    if (params.target && params.target.toLowerCase() === '_blank') {
        return noIntercept;
    }
    if (params.hasDownload) {
        return noIntercept;
    }

    const lower = rawHref.toLowerCase();
    if (
        rawHref.startsWith('#') ||
        lower.startsWith('mailto:') ||
        lower.startsWith('tel:') ||
        lower.startsWith('sms:') ||
        lower.startsWith('javascript:')
    ) {
        return noIntercept;
    }

    let resolved: URL;
    try {
        resolved = new URL(rawHref, params.currentOrigin);
    } catch {
        return noIntercept;
    }

    const isExternal = resolved.origin !== params.currentOrigin;
    if (!isExternal && resolved.pathname === params.currentPathname) {
        return noIntercept;
    }

    return {
        shouldIntercept: true,
        destinationHref: isExternal
            ? resolved.href
            : `${resolved.pathname}${resolved.search}${resolved.hash}`,
        isExternal,
    };
}
