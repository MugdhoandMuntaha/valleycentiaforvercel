import { getCartItemKey, normalizeSize } from './cartUtils.ts';

export const CHECKOUT_SESSION_KEY = 'valleycentia-checkout-session';
export const POST_PAYMENT_CLEANUP_KEY = 'valleycentia-post-payment-cleanup';

export type CheckoutMode = 'cart' | 'buy_now' | 'cart_selected';

export interface CheckoutSessionItem {
    id: string;
    slug: string;
    name: string;
    image: string;
    price: number;
    originalPrice?: number;
    size?: string;
    quantity: number;
    stockQuantity?: number;
}

export interface CheckoutSessionPayload {
    mode: 'buy_now' | 'cart_selected';
    items: CheckoutSessionItem[];
    selectedCartKeys?: string[];
    returnHref?: string;
    createdAt: number;
}

export interface PostPaymentCleanup {
    mode: CheckoutMode;
    purchasedCartKeys: string[];
    eligibleAmount?: number;
    createdAt: number;
}

/**
 * Normalizes and clamps an item for isolated checkout sessions.
 */
export function sanitizeCheckoutItem(
    raw: Partial<CheckoutSessionItem> & { id: string; slug: string; name: string; image: string; price: number }
): CheckoutSessionItem {
    const maxStock = raw.stockQuantity !== undefined ? raw.stockQuantity : 10;
    const limit = Math.max(1, Math.min(maxStock, 10));
    const parsedQty = Number(raw.quantity) || 1;
    const quantity = Math.max(1, Math.min(parsedQty, limit));

    return {
        id: String(raw.id),
        slug: String(raw.slug || ''),
        name: String(raw.name || ''),
        image: String(raw.image || ''),
        price: Math.ceil(Number(raw.price) || 0),
        originalPrice: raw.originalPrice ? Math.ceil(Number(raw.originalPrice)) : undefined,
        size: normalizeSize(raw.size),
        quantity,
        stockQuantity: raw.stockQuantity,
    };
}

/**
 * Resolves the active checkout items based on URL mode and stored session state.
 * Keeps individual Buy Now and selected-cart-item checkouts isolated from the full cart.
 */
export function resolveCheckoutItems(params: {
    modeParam: string | null;
    cartItems: CheckoutSessionItem[];
    session: CheckoutSessionPayload | null;
}): {
    mode: CheckoutMode;
    items: CheckoutSessionItem[];
    selectedCartKeys: string[];
    returnHref: string;
} {
    const { modeParam, cartItems, session } = params;

    if (modeParam === 'buy_now') {
        if (session?.mode === 'buy_now' && Array.isArray(session.items) && session.items.length > 0) {
            const firstSlug = session.items[0]?.slug;
            return {
                mode: 'buy_now',
                items: session.items.map(sanitizeCheckoutItem),
                selectedCartKeys: [],
                returnHref: session.returnHref || (firstSlug ? `/product/${firstSlug}` : '/shop'),
            };
        }
        return {
            mode: 'buy_now',
            items: [],
            selectedCartKeys: [],
            returnHref: '/shop',
        };
    }

    if (modeParam === 'selected') {
        if (
            session?.mode === 'cart_selected' &&
            Array.isArray(session.selectedCartKeys) &&
            session.selectedCartKeys.length > 0
        ) {
            const keySet = new Set(session.selectedCartKeys);
            const filtered = cartItems.filter((i) => keySet.has(getCartItemKey(i.id, i.size)));
            return {
                mode: 'cart_selected',
                items: filtered,
                selectedCartKeys: filtered.map((i) => getCartItemKey(i.id, i.size)),
                returnHref: session.returnHref || '/cart',
            };
        }
        return {
            mode: 'cart_selected',
            items: [],
            selectedCartKeys: [],
            returnHref: '/cart',
        };
    }

    return {
        mode: 'cart',
        items: cartItems,
        selectedCartKeys: cartItems.map((i) => getCartItemKey(i.id, i.size)),
        returnHref: '/cart',
    };
}

/**
 * Computes which items should remain in the shopping cart after a checkout completes.
 * Direct `buy_now` never alters the existing cart; `cart` and `cart_selected` remove only purchased keys.
 */
export function computeRemainingCartItems<T extends { id: string; size?: string | null }>(
    cartItems: T[],
    mode: CheckoutMode,
    purchasedKeys: string[]
): T[] {
    if (mode === 'buy_now') {
        return cartItems;
    }
    const purchasedSet = new Set(purchasedKeys);
    return cartItems.filter((item) => !purchasedSet.has(getCartItemKey(item.id, item.size)));
}

export function saveBuyNowSession(
    item: Omit<CheckoutSessionItem, 'quantity'>,
    quantity: number,
    returnHref?: string
): CheckoutSessionPayload {
    const sanitized = sanitizeCheckoutItem({ ...item, quantity });
    const payload: CheckoutSessionPayload = {
        mode: 'buy_now',
        items: [sanitized],
        returnHref: returnHref || (sanitized.slug ? `/product/${sanitized.slug}` : '/shop'),
        createdAt: Date.now(),
    };
    if (typeof window !== 'undefined') {
        try {
            sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(payload));
        } catch {
            // ignore storage errors
        }
    }
    return payload;
}

export function saveSelectedCartSession(
    selectedItems: CheckoutSessionItem[],
    returnHref?: string
): CheckoutSessionPayload {
    const sanitized = selectedItems.map(sanitizeCheckoutItem);
    const payload: CheckoutSessionPayload = {
        mode: 'cart_selected',
        items: sanitized,
        selectedCartKeys: sanitized.map((i) => getCartItemKey(i.id, i.size)),
        returnHref: returnHref || '/cart',
        createdAt: Date.now(),
    };
    if (typeof window !== 'undefined') {
        try {
            sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(payload));
        } catch {
            // ignore storage errors
        }
    }
    return payload;
}

export function readCheckoutSession(): CheckoutSessionPayload | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = sessionStorage.getItem(CHECKOUT_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CheckoutSessionPayload;
        if (!parsed || (parsed.mode !== 'buy_now' && parsed.mode !== 'cart_selected')) {
            return null;
        }
        return {
            ...parsed,
            items: Array.isArray(parsed.items) ? parsed.items.map(sanitizeCheckoutItem) : [],
            selectedCartKeys: Array.isArray(parsed.selectedCartKeys) ? parsed.selectedCartKeys : undefined,
        };
    } catch {
        return null;
    }
}

export function updateBuyNowSessionItems(items: CheckoutSessionItem[], returnHref?: string): void {
    if (typeof window === 'undefined') return;
    try {
        if (!items || items.length === 0) {
            sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
            return;
        }
        const existing = readCheckoutSession();
        const sanitized = items.map(sanitizeCheckoutItem);
        const payload: CheckoutSessionPayload = {
            mode: 'buy_now',
            items: sanitized,
            returnHref: returnHref || existing?.returnHref || (sanitized[0]?.slug ? `/product/${sanitized[0].slug}` : '/shop'),
            createdAt: existing?.createdAt || Date.now(),
        };
        sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(payload));
    } catch {
        // ignore storage errors
    }
}

export function clearCheckoutSession(): void {
    if (typeof window === 'undefined') return;
    try {
        sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
    } catch {
        // ignore storage errors
    }
}

export function savePostPaymentCleanup(cleanup: PostPaymentCleanup): void {
    if (typeof window === 'undefined') return;
    try {
        sessionStorage.setItem(POST_PAYMENT_CLEANUP_KEY, JSON.stringify(cleanup));
    } catch {
        // ignore storage errors
    }
}

export function consumePostPaymentCleanup(): PostPaymentCleanup | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = sessionStorage.getItem(POST_PAYMENT_CLEANUP_KEY);
        if (!raw) return null;
        sessionStorage.removeItem(POST_PAYMENT_CLEANUP_KEY);
        const parsed = JSON.parse(raw) as PostPaymentCleanup;
        if (!parsed || !parsed.mode) return null;
        return {
            mode: parsed.mode,
            purchasedCartKeys: Array.isArray(parsed.purchasedCartKeys) ? parsed.purchasedCartKeys : [],
            eligibleAmount: typeof parsed.eligibleAmount === 'number' ? parsed.eligibleAmount : undefined,
            createdAt: Number(parsed.createdAt) || Date.now(),
        };
    } catch {
        return null;
    }
}
