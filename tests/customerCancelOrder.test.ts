import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    canCustomerCancelOrder,
    CANCELLATION_PRESET_REASONS,
} from '../src/lib/cancellationUtils.ts';

const ROOT = process.cwd();

test('canCustomerCancelOrder allows strictly pending orders and blocks confirmed+ statuses', () => {
    assert.deepEqual(canCustomerCancelOrder({ status: 'pending' }), {
        allowed: true,
        code: 'ok',
    });

    const lockedStatuses = ['confirmed', 'processing', 'shipped', 'in_transit', 'delivered'];
    for (const status of lockedStatuses) {
        const res = canCustomerCancelOrder({ status });
        assert.equal(res.allowed, false, `Status ${status} must not be cancellable by customer`);
        assert.equal(res.code, 'not_pending');
        assert.match(res.message || '', /already been confirmed/i);
    }

    const cancelledRes = canCustomerCancelOrder({ status: 'cancelled' });
    assert.equal(cancelledRes.allowed, false);
    assert.equal(cancelledRes.code, 'already_cancelled');
});

test('CANCELLATION_PRESET_REASONS provides selectable options', () => {
    assert.ok(Array.isArray(CANCELLATION_PRESET_REASONS));
    assert.ok(CANCELLATION_PRESET_REASONS.length >= 3);
});

test('Storefront exposes immediate Cancel button (not Request Cancellation) in profile, orders, tracking, and product views', () => {
    const profilePage = fs.readFileSync(path.join(ROOT, 'src/app/account/profile/page.tsx'), 'utf8');
    const profileCard = fs.readFileSync(path.join(ROOT, 'src/components/account/PendingOrdersCancellationCard.tsx'), 'utf8');
    const ordersList = fs.readFileSync(path.join(ROOT, 'src/app/account/orders/page.tsx'), 'utf8');
    const orderDetail = fs.readFileSync(path.join(ROOT, 'src/app/account/orders/[id]/page.tsx'), 'utf8');
    const timeline = fs.readFileSync(path.join(ROOT, 'src/components/account/DeliveryTimeline.tsx'), 'utf8');
    const invoice = fs.readFileSync(path.join(ROOT, 'src/components/account/OrderInvoice.tsx'), 'utf8');
    const trackPage = fs.readFileSync(path.join(ROOT, 'src/app/track/page.tsx'), 'utf8');
    const productPage = fs.readFileSync(path.join(ROOT, 'src/app/product/[slug]/page.tsx'), 'utf8');
    const productBanner = fs.readFileSync(path.join(ROOT, 'src/components/product/PendingProductCancelBanner.tsx'), 'utf8');
    const modal = fs.readFileSync(path.join(ROOT, 'src/components/account/CancelOrderModal.tsx'), 'utf8');

    assert.ok(profilePage.includes('PendingOrdersCancellationCard'));
    assert.ok(profileCard.includes('Cancel'));
    assert.ok(!profileCard.includes('Request Cancellation'));

    assert.ok(ordersList.includes('CancelOrderModal'));
    assert.ok(ordersList.includes('>Cancel<'));
    assert.ok(!ordersList.includes('Request Cancellation'));

    assert.ok(orderDetail.includes('CancelOrderModal'));
    assert.ok(orderDetail.includes('onRequestProductCancel'));
    assert.ok(!orderDetail.includes('OrderRewardsBox'));

    assert.ok(timeline.includes('canCustomerCancelOrder'));
    assert.ok(timeline.includes('Cancel'));
    assert.ok(!timeline.includes('Request Cancellation'));
    assert.ok(!timeline.includes('Order Activity Log'));

    assert.ok(invoice.includes('canCustomerCancelOrder'));
    assert.ok(invoice.includes('onRequestProductCancel'));
    assert.ok(invoice.includes('Cancel'));
    assert.ok(!invoice.includes('Request Cancellation'));

    assert.ok(trackPage.includes('CancelOrderModal'));
    assert.ok(trackPage.includes('canCustomerCancelOrder'));
    assert.ok(!trackPage.includes('Request Cancellation'));

    assert.ok(productPage.includes('PendingProductCancelBanner'));
    assert.ok(productBanner.includes('/api/orders/pending-by-product'));
    assert.ok(productBanner.includes('CancelOrderModal'));
    assert.ok(!productBanner.includes('Request Cancellation'));

    assert.ok(modal.includes('Why do you want to cancel this order?'));
    assert.ok(modal.includes('Cancel Order'));
    assert.ok(modal.includes('/api/orders/track/cancel'));
    assert.ok(!modal.includes('Request Cancellation'));
});

test('Immediate customer cancellation service transitions pending orders directly to cancelled and restores stock/rewards', () => {
    const svc = fs.readFileSync(path.join(ROOT, 'src/lib/services/cancellation.service.ts'), 'utf8');
    assert.ok(svc.includes('cancelPendingCustomerOrder'));
    assert.ok(svc.includes("status: 'pending'"));
    assert.ok(svc.includes("status: 'cancelled'"));
    assert.ok(svc.includes('cancelledAt: now'));
    assert.ok(svc.includes('cancellationReason: storedReason'));
    assert.ok(svc.includes('restoreStockForOrder'));
    assert.ok(svc.includes('RewardTransaction'));
    assert.ok(!svc.includes('processExpiredCancellationRequests'));
    assert.ok(!svc.includes('autoCancelMinutes'));
});

test('OMS panel exposes cancelled orders in the cancelled tab with cancellation reason and has no request/SLA queue', () => {
    const omsQueries = fs.readFileSync(path.join(ROOT, 'oms-panel/src/lib/db/omsQueries.ts'), 'utf8');
    const omsOrdersClient = fs.readFileSync(path.join(ROOT, 'oms-panel/src/app/admin/orders/OrdersCommandCenterClient.tsx'), 'utf8');
    const omsDetail = fs.readFileSync(path.join(ROOT, 'oms-panel/src/app/admin/orders/[id]/page.tsx'), 'utf8');

    assert.ok(omsQueries.includes('cancellation_reason: o.cancellationReason || null'));
    assert.ok(omsQueries.includes('cancellationReason: 1'));
    assert.ok(!omsQueries.includes('cancellation_requests'));
    assert.ok(!omsQueries.includes('approveCancellationRequestAction'));

    assert.ok(omsOrdersClient.includes("key: 'cancelled'"));
    assert.ok(omsOrdersClient.includes('order.cancellation_reason'));
    assert.ok(!omsOrdersClient.includes('Cancel Requests'));
    assert.ok(!omsOrdersClient.includes('CancellationSlaControl'));

    assert.ok(omsDetail.includes('Order Cancelled'));
    assert.ok(omsDetail.includes('order.cancellation_reason'));
    assert.ok(!omsDetail.includes('approveCancellationRequestAction'));
});
