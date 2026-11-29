'use client';

import { useEffect, useRef, useCallback } from 'react';
import { markOverlayNavigating } from './useBodyScrollLock';
import { markOverlayHistoryBack } from './useScrollRestoration';

interface OverlayStackItem {
    id: string;
    onClose: () => void;
    triggerElement: HTMLElement | null;
}

// Global active overlays stack for LIFO resolution across components
const overlayStack: OverlayStackItem[] = [];
let programmaticBackCount = 0;
let isListenerAttached = false;
let lastOverlayPopAt = 0;

export function hasActiveOverlay(): boolean {
    return overlayStack.length > 0;
}

export function wasOverlayPopRecentlyHandled(windowMs = 150): boolean {
    return Date.now() - lastOverlayPopAt <= windowMs;
}

export function dismissAllOverlaysForNavigation(): void {
    markOverlayNavigating();
    while (overlayStack.length > 0) {
        const item = overlayStack.pop();
        item?.onClose();
    }
}

function ensurePopstateListener() {
    if (typeof window === 'undefined' || isListenerAttached) return;

    window.addEventListener('popstate', () => {
        if (programmaticBackCount > 0) {
            programmaticBackCount--;
            lastOverlayPopAt = Date.now();
            return;
        }

        if (overlayStack.length > 0) {
            lastOverlayPopAt = Date.now();
            // User-initiated back navigation (back button or mobile swipe gesture):
            // Close the topmost active layer without leaving the page
            const top = overlayStack.pop();
            if (top) {
                top.onClose();
                if (top.triggerElement && typeof top.triggerElement.focus === 'function') {
                    requestAnimationFrame(() => {
                        try {
                            top.triggerElement?.focus({ preventScroll: true });
                        } catch {}
                    });
                }
            }
        }
    });

    isListenerAttached = true;
}

export interface UseOverlayHistoryOptions {
    overlayId: string;
    isOpen: boolean;
    onClose: () => void;
    enabled?: boolean;
    restoreFocus?: boolean;
    triggerRef?: React.RefObject<HTMLElement | null>;
    closeOtherOverlays?: boolean;
}

/**
 * Universal hook to coordinate overlay lifecycle with browser history.
 *
 * Guarantees:
 * 1. Back button/gesture closes the topmost open layer instead of leaving the page.
 * 2. Programmatic close (X button, backdrop, Escape, swipe, action) calls history.back()
 *    to prevent dead/stale history entries.
 * 3. Stacked overlays unwind one by one in reverse order (LIFO).
 * 4. Focus is automatically restored to the element that opened the overlay.
 * 5. Route changes (e.g. clicking a link in a drawer) close without leaving stale entries
 *    or cancelling in-flight link navigation.
 */
export function useOverlayHistory({
    overlayId,
    isOpen,
    onClose,
    enabled = true,
    restoreFocus = true,
    triggerRef,
    closeOtherOverlays = false,
}: UseOverlayHistoryOptions) {
    const hasPushedRef = useRef(false);
    const onCloseRef = useRef(onClose);
    const triggerRefHolder = useRef(triggerRef);
    const closeOtherRef = useRef(closeOtherOverlays);
    const triggerElementRef = useRef<HTMLElement | null>(null);
    const initialPathnameRef = useRef<string>('');

    useEffect(() => {
        onCloseRef.current = onClose;
        triggerRefHolder.current = triggerRef;
        closeOtherRef.current = closeOtherOverlays;
    }, [onClose, triggerRef, closeOtherOverlays]);

    /**
     * Dismisses the overlay for an outgoing route navigation WITHOUT calling history.back().
     * The caller should navigate with `replace` so the synthetic overlay history entry
     * is replaced in-place by the destination route, leaving zero stale history entries.
     */
    const closeForNavigation = useCallback(() => {
        markOverlayNavigating();
        if (hasPushedRef.current) {
            hasPushedRef.current = false;
            const idx = overlayStack.map(i => i.id).lastIndexOf(overlayId);
            if (idx !== -1) {
                overlayStack.splice(idx, 1);
            }
        }
        onCloseRef.current();
    }, [overlayId]);

    useEffect(() => {
        if (typeof window === 'undefined' || !enabled) return;
        ensurePopstateListener();

        // On initial mount, record pathname and sanitize any stale overlay markers from refresh
        if (!initialPathnameRef.current) {
            initialPathnameRef.current = window.location.pathname;
            if (overlayStack.length === 0 && window.history.state?.overlay && !isOpen) {
                try {
                    const cleanState = { ...window.history.state };
                    delete cleanState.overlay;
                    delete cleanState.__overlayDepth;
                    window.history.replaceState(cleanState, '', window.location.href);
                } catch {}
            }
        }

        if (isOpen) {
            if (!hasPushedRef.current) {
                hasPushedRef.current = true;
                if (restoreFocus && typeof document !== 'undefined') {
                    triggerElementRef.current =
                        triggerRefHolder.current?.current || (document.activeElement as HTMLElement | null);
                }

                let replacedExisting = false;
                if (closeOtherRef.current && overlayStack.length > 0) {
                    while (overlayStack.length > 0) {
                        const existing = overlayStack.pop();
                        if (existing && existing.id !== overlayId) {
                            existing.onClose();
                            replacedExisting = true;
                        }
                    }
                }

                const baseState = { ...(window.history.state || {}) };
                delete baseState.__vc_key;
                const state = {
                    ...baseState,
                    overlay: overlayId,
                    __overlayDepth: overlayStack.length + 1,
                };
                if (replacedExisting) {
                    window.history.replaceState(state, '', window.location.href);
                } else {
                    window.history.pushState(state, '', window.location.href);
                }

                overlayStack.push({
                    id: overlayId,
                    onClose: () => {
                        hasPushedRef.current = false;
                        onCloseRef.current();
                    },
                    triggerElement: triggerElementRef.current,
                });
            }
        } else {
            if (hasPushedRef.current) {
                hasPushedRef.current = false;
                const idx = overlayStack.map(i => i.id).lastIndexOf(overlayId);
                if (idx !== -1) {
                    const item = overlayStack.splice(idx, 1)[0];
                    programmaticBackCount++;
                    markOverlayHistoryBack();
                    window.history.back();

                    const focusTarget = triggerRefHolder.current?.current || item?.triggerElement;
                    if (restoreFocus && focusTarget && typeof focusTarget.focus === 'function') {
                        requestAnimationFrame(() => {
                            try {
                                focusTarget.focus({ preventScroll: true });
                            } catch {}
                        });
                    }
                }
            }
        }
    }, [isOpen, overlayId, enabled, restoreFocus]);

    // Safety cleanup on unmount: if route changed (e.g. link navigation inside a drawer),
    // do not invoke history.back() because the browser has already moved forward to the new route.
    useEffect(() => {
        return () => {
            if (hasPushedRef.current) {
                hasPushedRef.current = false;
                const idx = overlayStack.map(i => i.id).lastIndexOf(overlayId);
                if (idx !== -1) {
                    const item = overlayStack.splice(idx, 1)[0];
                    const routeChanged = typeof window !== 'undefined' && window.location.pathname !== initialPathnameRef.current;
                    if (!routeChanged) {
                        programmaticBackCount++;
                        markOverlayHistoryBack();
                        try {
                            window.history.back();
                        } catch {}
                    }
                    const focusTarget = triggerRefHolder.current?.current || item?.triggerElement;
                    if (restoreFocus && focusTarget && typeof focusTarget.focus === 'function') {
                        requestAnimationFrame(() => {
                            try {
                                focusTarget.focus({ preventScroll: true });
                            } catch {}
                        });
                    }
                }
            }
        };
    }, [overlayId, restoreFocus]);

    return { closeForNavigation };
}
