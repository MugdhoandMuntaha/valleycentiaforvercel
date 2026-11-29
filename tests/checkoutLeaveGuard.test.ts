import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    CHECKOUT_LEAVE_WARNING_COPY,
    shouldGuardCheckoutExit,
    classifyCheckoutAnchorClick,
} from '../src/lib/checkoutLeaveGuard.ts';

describe('Checkout Unconfirmed Order Leave-Warning Guard', () => {
    describe('shouldGuardCheckoutExit', () => {
        it('enables the leave guard only when hydrated with unconfirmed items', () => {
            assert.equal(
                shouldGuardCheckoutExit({
                    isHydrated: true,
                    sessionHydrated: true,
                    authLoading: false,
                    checkoutItemCount: 2,
                    isPaying: false,
                    isNavigatingAway: false,
                    isLeaveConfirmed: false,
                }),
                true
            );
        });

        it('disables the leave guard during loading, empty bag, active payment, confirmed order redirect, or after leave confirmation', () => {
            const base = {
                isHydrated: true,
                sessionHydrated: true,
                authLoading: false,
                checkoutItemCount: 2,
                isPaying: false,
                isNavigatingAway: false,
                isLeaveConfirmed: false,
            };

            assert.equal(shouldGuardCheckoutExit({ ...base, isHydrated: false }), false);
            assert.equal(shouldGuardCheckoutExit({ ...base, sessionHydrated: false }), false);
            assert.equal(shouldGuardCheckoutExit({ ...base, authLoading: true }), false);
            assert.equal(shouldGuardCheckoutExit({ ...base, checkoutItemCount: 0 }), false);
            assert.equal(shouldGuardCheckoutExit({ ...base, isPaying: true }), false);
            assert.equal(shouldGuardCheckoutExit({ ...base, isNavigatingAway: true }), false);
            assert.equal(shouldGuardCheckoutExit({ ...base, isLeaveConfirmed: true }), false);
        });
    });

    describe('classifyCheckoutAnchorClick', () => {
        const origin = 'https://valleycentia.com';
        const pathname = '/checkout';

        it('intercepts internal and external links that leave the checkout page', () => {
            assert.deepEqual(
                classifyCheckoutAnchorClick({
                    href: '/cart',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }),
                {
                    shouldIntercept: true,
                    destinationHref: '/cart',
                    isExternal: false,
                }
            );

            assert.deepEqual(
                classifyCheckoutAnchorClick({
                    href: '/shop?category=serums',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }),
                {
                    shouldIntercept: true,
                    destinationHref: '/shop?category=serums',
                    isExternal: false,
                }
            );

            assert.deepEqual(
                classifyCheckoutAnchorClick({
                    href: 'https://instagram.com/valleycentia',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }),
                {
                    shouldIntercept: true,
                    destinationHref: 'https://instagram.com/valleycentia',
                    isExternal: true,
                }
            );
        });

        it('does not intercept new-tab links, modifier clicks, middle clicks, non-navigational schemes, or same-page links', () => {
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: '/terms',
                    target: '_blank',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: '/cart',
                    ctrlKey: true,
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: '/cart',
                    metaKey: true,
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: '/cart',
                    button: 1,
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: '#summary',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: 'mailto:support@valleycentia.com',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
            assert.equal(
                classifyCheckoutAnchorClick({
                    href: '/checkout',
                    currentOrigin: origin,
                    currentPathname: pathname,
                }).shouldIntercept,
                false
            );
        });
    });

    describe('Warning Copy & Page/Modal Contracts', () => {
        it('provides clear warning copy for unconfirmed checkout orders', () => {
            assert.match(CHECKOUT_LEAVE_WARNING_COPY.title, /not confirmed/i);
            assert.match(CHECKOUT_LEAVE_WARNING_COPY.description, /complete the checkout/i);
            assert.match(CHECKOUT_LEAVE_WARNING_COPY.stayLabel, /complete checkout/i);
            assert.match(CHECKOUT_LEAVE_WARNING_COPY.leaveLabel, /leave/i);
        });

        it('integrates CheckoutLeaveModal, link/popstate/beforeunload guards, and overlay coordination', () => {
            const checkoutSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/checkout/page.tsx'), 'utf8');
            const modalSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/checkout/CheckoutLeaveModal.tsx'), 'utf8');
            const overlaySrc = fs.readFileSync(path.join(process.cwd(), 'src/hooks/useOverlayHistory.ts'), 'utf8');

            assert.ok(checkoutSrc.includes('<CheckoutLeaveModal'));
            assert.ok(checkoutSrc.includes("window.addEventListener('beforeunload', handleBeforeUnload)"));
            assert.ok(checkoutSrc.includes("document.addEventListener('click', handleDocumentClick, true)"));
            assert.ok(checkoutSrc.includes("window.addEventListener('popstate', handlePopState)"));
            assert.ok(checkoutSrc.includes('hasActiveOverlay() || wasOverlayPopRecentlyHandled'));
            assert.ok(checkoutSrc.includes('allowLeaveRef.current = true'));

            assert.ok(modalSrc.includes('role="alertdialog"'));
            assert.ok(modalSrc.includes('useBodyScrollLock(isOpen)'));
            assert.ok(modalSrc.includes('CHECKOUT_LEAVE_WARNING_COPY.title'));

            assert.ok(overlaySrc.includes('export function hasActiveOverlay'));
            assert.ok(overlaySrc.includes('export function wasOverlayPopRecentlyHandled'));
            assert.ok(overlaySrc.includes('export function dismissAllOverlaysForNavigation'));

            assert.ok(checkoutSrc.includes('dismissAllOverlaysForNavigation()'));
            assert.ok(checkoutSrc.includes("router.replace('/shop')"));
            assert.ok(checkoutSrc.includes("router.replace('/cart')"));
            assert.ok(/try\s*\{\s*sessionStorage\.setItem\('cod_order'/.test(checkoutSrc));

            const chatbotSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/chat/AIChatbot.tsx'), 'utf8');
            assert.ok(chatbotSrc.includes('prevPathnameRef.current !== pathname'));
            assert.ok(chatbotSrc.includes('closeForNavigation()'));
            assert.ok(chatbotSrc.includes('Unable to reach Centia AI right now. Please try again.'));
        });
    });
});
