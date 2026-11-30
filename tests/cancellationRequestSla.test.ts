import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    canCustomerRequestCancellation,
    clampCancellationWindowMinutes,
    formatCountdownRemaining,
    isCancellationDeadlineExpired,
    DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES,
} from '../src/lib/cancellationUtils.ts';

describe('Customer Cancellation Request & OMS Auto-Cancel SLA', () => {
    it('permits Request Cancellation strictly when order is pending and not already requested', () => {
        assert.deepEqual(
            canCustomerRequestCancellation({ status: 'pending', cancellation_request: null }),
            { allowed: true, code: 'ok' }
        );

        assert.deepEqual(
            canCustomerRequestCancellation({
                status: 'pending',
                cancellation_request: { status: 'none' },
            }),
            { allowed: true, code: 'ok' }
        );

        assert.deepEqual(
            canCustomerRequestCancellation({
                status: 'pending',
                cancellation_request: { status: 'rejected' },
            }),
            { allowed: true, code: 'ok' }
        );

        const alreadyRequested = canCustomerRequestCancellation({
            status: 'pending',
            cancellation_request: { status: 'pending' },
        });
        assert.equal(alreadyRequested.allowed, false);
        assert.equal(alreadyRequested.code, 'already_requested');
    });

    it('blocks cancellation and cancel requests once order is confirmed or beyond', () => {
        for (const lockedStatus of ['confirmed', 'processing', 'shipped', 'in_transit', 'delivered', 'cancelled', 'on_hold']) {
            const res = canCustomerRequestCancellation({ status: lockedStatus, cancellation_request: null });
            assert.equal(res.allowed, false, `Status ${lockedStatus} must block customer cancellation`);
            assert.equal(res.code, 'not_pending');
        }
    });

    it('evaluates SLA deadline expiry and countdown formatting accurately', () => {
        assert.equal(clampCancellationWindowMinutes(undefined), DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES);
        assert.equal(clampCancellationWindowMinutes(0), DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES);
        assert.equal(clampCancellationWindowMinutes(-5), DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES);
        assert.equal(clampCancellationWindowMinutes(15.6), 16);
        assert.equal(clampCancellationWindowMinutes(9999), 1440);

        const nowMs = Date.UTC(2026, 10, 30, 12, 0, 0);
        const activeDeadline = new Date(nowMs + 125_000).toISOString(); // 2m 05s
        const expiredDeadline = new Date(nowMs - 5_000).toISOString();

        assert.equal(
            isCancellationDeadlineExpired(
                { status: 'pending', cancellation_request: { status: 'pending', deadline_at: activeDeadline } },
                nowMs
            ),
            false
        );
        assert.equal(
            isCancellationDeadlineExpired(
                { status: 'pending', cancellation_request: { status: 'pending', deadline_at: expiredDeadline } },
                nowMs
            ),
            true
        );
        // Confirmed order must NOT trigger auto-cancel even if an old deadline passed
        assert.equal(
            isCancellationDeadlineExpired(
                { status: 'confirmed', cancellation_request: { status: 'pending', deadline_at: expiredDeadline } },
                nowMs
            ),
            false
        );

        assert.equal(formatCountdownRemaining(activeDeadline, nowMs).label, '2m 05s');
        assert.equal(formatCountdownRemaining(expiredDeadline, nowMs).expired, true);
    });

    it('wires Request Cancellation across profile, orders & tracking, each product, backend APIs, and OMS SLA', () => {
        const readRel = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

        const profilePage = readRel('src/app/account/profile/page.tsx');
        const profileCard = readRel('src/components/account/PendingOrdersCancellationCard.tsx');
        const ordersListPage = readRel('src/app/account/orders/page.tsx');
        const orderDetailPage = readRel('src/app/account/orders/[id]/page.tsx');
        const deliveryTimeline = readRel('src/components/account/DeliveryTimeline.tsx');
        const orderInvoice = readRel('src/components/account/OrderInvoice.tsx');
        const trackPage = readRel('src/app/track/page.tsx');
        const productPage = readRel('src/app/product/[slug]/page.tsx');
        const productBanner = readRel('src/components/product/PendingProductCancelBanner.tsx');
        const modalSrc = readRel('src/components/account/RequestCancellationModal.tsx');
        const apiCancelOrder = readRel('src/app/api/orders/[id]/cancel-request/route.ts');
        const apiCancelTrack = readRel('src/app/api/orders/track/cancel-request/route.ts');
        const apiPendingProduct = readRel('src/app/api/orders/pending-by-product/route.ts');
        const cancelService = readRel('src/lib/services/cancellation.service.ts');
        const omsInternal = readRel('oms-panel/src/lib/db/omsInternal.ts');
        const omsQueries = readRel('oms-panel/src/lib/db/omsQueries.ts');
        const omsCron = readRel('oms-panel/src/app/api/cron/cancellation-auto-cancel/route.ts');
        const omsDetail = readRel('oms-panel/src/app/admin/orders/[id]/page.tsx');
        const omsCommandCenter = readRel('oms-panel/src/app/admin/orders/OrdersCommandCenterClient.tsx');

        assert.match(profilePage, /PendingOrdersCancellationCard/);
        assert.match(profileCard, /Request Cancellation/);
        assert.match(ordersListPage, /Request Cancellation/);
        assert.match(orderDetailPage, /RequestCancellationModal/);
        assert.match(deliveryTimeline, /Request Cancellation/);
        assert.match(orderInvoice, /onRequestProductCancel/);
        assert.match(orderInvoice, /Request Cancellation/);
        assert.match(trackPage, /Request Cancellation/);
        assert.match(trackPage, /useTrackEndpoint/);
        assert.match(productPage, /PendingProductCancelBanner/);
        assert.match(productBanner, /Request Cancellation/);
        assert.match(modalSrc, /Why do you want to cancel this order\?/);
        assert.match(modalSrc, /useOverlayHistory/);

        assert.match(apiCancelOrder, /validateCsrfOrigin/);
        assert.match(apiCancelOrder, /submitCustomerCancellationRequest/);
        assert.match(apiCancelTrack, /submitCustomerCancellationRequest/);
        assert.match(apiPendingProduct, /pendingOrders/);
        assert.match(cancelService, /processExpiredCancellationRequests/);
        assert.match(cancelService, /restoreStockForOrder/);

        assert.match(omsInternal, /processExpiredCancellationRequestsInternal/);
        assert.match(omsInternal, /auto_cancelled/);
        assert.match(omsQueries, /approveCancellationRequestAction/);
        assert.match(omsQueries, /updateCancellationSlaConfigAction/);
        assert.match(omsCron, /processExpiredCancellationRequestsInternal/);
        assert.match(omsDetail, /Approve &amp; Cancel Order Now|Approve & Cancel Order Now/);
        assert.match(omsCommandCenter, /CancellationSlaControl/);
        assert.match(omsCommandCenter, /cancellation_requests/);
    });
});
