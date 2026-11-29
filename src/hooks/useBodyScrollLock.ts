'use client';

import { useEffect, useRef } from 'react';

// Global flag set briefly when an overlay closes due to forward route navigation,
// so unlocking body scroll does not overwrite the new page's top scroll position.
let skipNextScrollRestore = false;

// Global reference counter for stacked overlays (e.g., modal + confirm dialog).
// Body scroll remains locked until all active overlays are closed.
let lockCount = 0;
let savedOriginals: {
    htmlOverflow: string;
    bodyOverflow: string;
    bodyPaddingRight: string;
    position: string;
    top: string;
    width: string;
    scrollY: number;
    lockedHref: string;
} | null = null;

let activeWheelListener: ((e: WheelEvent) => void) | null = null;
let activeTouchMoveListener: ((e: TouchEvent) => void) | null = null;
let activeKeyDownListener: ((e: KeyboardEvent) => void) | null = null;

export function getActiveBodyLockCount(): number {
    return lockCount;
}

export function markOverlayNavigating() {
    skipNextScrollRestore = true;
    if (typeof window !== 'undefined') {
        setTimeout(() => {
            skipNextScrollRestore = false;
        }, 150);
    }
}

function isScrollableElement(el: HTMLElement | null): boolean {
    while (el && el !== document.body && el !== document.documentElement) {
        const style = window.getComputedStyle(el);
        const overflowY = style.overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
            return true;
        }
        el = el.parentElement;
    }
    return false;
}

/**
 * Lock body scroll when `locked` is true without altering scroll position.
 * Preserves window.scrollY so opening modals or mobile drawers never resets the scroll offset.
 * Reference-counted so stacked overlays (modal over modal/sheet) remain safely locked.
 * Fully compatible with iOS Safari (avoids bounce/jump) and desktop browsers.
 */
export function useBodyScrollLock(locked: boolean) {
    const isLockedRef = useRef(false);

    useEffect(() => {
        if (!locked || typeof window === 'undefined') return;

        isLockedRef.current = true;
        lockCount += 1;

        // If this is the primary (first) lock in the stack, record original styles and lock body & html
        if (lockCount === 1) {
            skipNextScrollRestore = false;

            const scrollY = window.scrollY || window.pageYOffset || 0;
            const lockedHref = `${window.location.pathname}${window.location.search}`;

            const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
            const html = document.documentElement;
            const body = document.body;

            const originalHtmlOverflow = html.style.overflow;
            const originalBodyOverflow = body.style.overflow;
            const originalBodyPaddingRight = body.style.paddingRight;
            const originalBodyPosition = body.style.position;
            const originalBodyTop = body.style.top;
            const originalBodyWidth = body.style.width;

            savedOriginals = {
                htmlOverflow: originalHtmlOverflow,
                bodyOverflow: originalBodyOverflow,
                bodyPaddingRight: originalBodyPaddingRight,
                position: originalBodyPosition,
                top: originalBodyTop,
                width: originalBodyWidth,
                scrollY,
                lockedHref,
            };

            const isIOS = typeof navigator !== 'undefined' && (
                /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
            );

            // Lock root scroller on desktop and iOS
            html.style.overflow = 'hidden';

            if (isIOS) {
                body.style.position = 'fixed';
                body.style.top = `-${scrollY}px`;
                body.style.width = '100%';
                body.style.overflow = 'hidden';
            } else {
                body.style.overflow = 'hidden';
                if (scrollbarWidth > 0) {
                    body.style.paddingRight = `${scrollbarWidth}px`;
                    // Prevent layout shift on fixed headers
                    document.querySelectorAll<HTMLElement>('.site-header').forEach((headerEl) => {
                        headerEl.style.paddingRight = `${scrollbarWidth}px`;
                    });
                }
            }

            // Non-passive wheel and touchmove handlers to block backdrop bleed through
            activeWheelListener = (e: WheelEvent) => {
                const target = e.target as HTMLElement | null;
                let el = target;
                let canScroll = false;
                while (el && el !== document.body && el !== document.documentElement) {
                    const style = window.getComputedStyle(el);
                    const overflowY = style.overflowY;
                    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
                        const isAtTop = el.scrollTop <= 0 && e.deltaY < 0;
                        const isAtBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && e.deltaY > 0;
                        if (!isAtTop && !isAtBottom) {
                            canScroll = true;
                        }
                        break;
                    }
                    el = el.parentElement;
                }
                if (!canScroll) {
                    e.preventDefault();
                }
            };

            activeTouchMoveListener = (e: TouchEvent) => {
                const target = e.target as HTMLElement | null;
                if (!isScrollableElement(target)) {
                    e.preventDefault();
                }
            };

            const SCROLL_KEYS = new Set([' ', 'PageUp', 'PageDown', 'End', 'Home', 'ArrowUp', 'ArrowDown']);
            activeKeyDownListener = (e: KeyboardEvent) => {
                if (!SCROLL_KEYS.has(e.key)) return;
                const active = document.activeElement as HTMLElement | null;
                if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
                    return;
                }
                if (!isScrollableElement(active)) {
                    e.preventDefault();
                }
            };

            window.addEventListener('wheel', activeWheelListener, { passive: false });
            window.addEventListener('touchmove', activeTouchMoveListener, { passive: false });
            window.addEventListener('keydown', activeKeyDownListener, { passive: false });
        }

        return () => {
            if (!isLockedRef.current) return;
            isLockedRef.current = false;
            lockCount = Math.max(0, lockCount - 1);

            // Only release lock when the last overlay in the stack closes
            if (lockCount === 0 && savedOriginals) {
                const {
                    htmlOverflow,
                    bodyOverflow,
                    bodyPaddingRight,
                    position,
                    top,
                    width,
                    scrollY,
                    lockedHref,
                } = savedOriginals;
                savedOriginals = null;

                // Remove global listeners
                if (activeWheelListener) {
                    window.removeEventListener('wheel', activeWheelListener);
                    activeWheelListener = null;
                }
                if (activeTouchMoveListener) {
                    window.removeEventListener('touchmove', activeTouchMoveListener);
                    activeTouchMoveListener = null;
                }
                if (activeKeyDownListener) {
                    window.removeEventListener('keydown', activeKeyDownListener);
                    activeKeyDownListener = null;
                }

                // Restore fixed headers padding
                document.querySelectorAll<HTMLElement>('.site-header').forEach((headerEl) => {
                    headerEl.style.paddingRight = '';
                });

                const html = document.documentElement;
                const body = document.body;

                html.style.overflow = htmlOverflow;

                const currentHref = `${window.location.pathname}${window.location.search}`;
                const shouldRestore = !skipNextScrollRestore && currentHref === lockedHref;
                skipNextScrollRestore = false;

                const isIOS = typeof navigator !== 'undefined' && (
                    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
                );

                if (isIOS) {
                    body.style.position = position;
                    body.style.top = top;
                    body.style.width = width;
                    body.style.overflow = bodyOverflow;
                    if (shouldRestore) {
                        window.scrollTo({
                            top: scrollY,
                            left: 0,
                            behavior: 'instant' as ScrollBehavior,
                        });
                    }
                } else {
                    body.style.overflow = bodyOverflow;
                    body.style.paddingRight = bodyPaddingRight;

                    if (shouldRestore && window.scrollY !== scrollY) {
                        window.scrollTo({
                            top: scrollY,
                            left: 0,
                            behavior: 'instant' as ScrollBehavior,
                        });
                    }
                }
            }
        };
    }, [locked]);
}
