import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    buildDeliveryTimeline,
    isLiveTrackableStatus,
} from '../src/components/account/deliveryTimelineUtils.ts';
import type { UserOrder } from '../src/lib/db/queries/types.ts';

function makeOrder(overrides: Partial<UserOrder> = {}): UserOrder {
    return {
        id: '6745a1b2c3d4e5f6a7b8c9d0',
        order_number: 'VC-3011-000111',
        status: 'pending',
        payment_status: 'pending',
        payment_method: 'cod',
        subtotal: 1200,
        shipping_cost: 60,
        discount_amount: 0,
        tax: 0,
        total: 1260,
        shipping_name: 'Test Customer',
        shipping_phone: '01711111111',
        shipping_city: 'Dhaka',
        shipping_state: 'Dhaka',
        created_at: '2026-11-30T10:00:00.000Z',
        order_items: [],
        status_history: [
            {
                status: 'pending',
                note: 'COD order placed — awaiting staff confirmation',
                created_at: '2026-11-30T10:00:00.000Z',
            },
        ],
        ...overrides,
    };
}

describe('Delivery Timeline & OMS Lifecycle Wiring', () => {
    it('renders all 7 lifecycle steps from Order Placed through Delivered', () => {
        const pendingTimeline = buildDeliveryTimeline(makeOrder({ status: 'pending' }));
        assert.deepEqual(
            pendingTimeline.steps.map((s) => s.label),
            [
                'Order Placed',
                'Pending',
                'Confirmed / Cancelled',
                'Processing',
                'Shipped',
                'In Transit',
                'Delivered',
            ]
        );
        assert.equal(pendingTimeline.steps[0].state, 'completed');
        assert.equal(pendingTimeline.steps[1].state, 'current');
        assert.equal(pendingTimeline.steps[2].state, 'upcoming');
        assert.equal(isLiveTrackableStatus('pending'), true);
    });

    it('progresses step states accurately across confirmed -> processing -> shipped -> in_transit -> delivered', () => {
        const processing = buildDeliveryTimeline(
            makeOrder({
                status: 'processing',
                status_history: [
                    { status: 'pending', note: 'Placed', created_at: '2026-11-30T10:00:00.000Z' },
                    { status: 'confirmed', note: 'Confirmed by staff', created_at: '2026-11-30T10:15:00.000Z' },
                    { status: 'processing', note: 'Packing items', created_at: '2026-11-30T10:30:00.000Z' },
                ],
            })
        );
        assert.equal(processing.steps[2].label, 'Confirmed');
        assert.equal(processing.steps[2].state, 'completed');
        assert.equal(processing.steps[3].label, 'Processing');
        assert.equal(processing.steps[3].state, 'current');
        assert.equal(processing.steps[4].state, 'upcoming');

        const inTransit = buildDeliveryTimeline(
            makeOrder({
                status: 'in_transit',
                tracking_number: 'SF-998877',
                status_history: [
                    { status: 'pending', note: 'Placed', created_at: '2026-11-30T10:00:00.000Z' },
                    { status: 'confirmed', note: 'Confirmed', created_at: '2026-11-30T10:15:00.000Z' },
                    { status: 'processing', note: 'Packed', created_at: '2026-11-30T10:30:00.000Z' },
                    { status: 'shipped', note: 'Dispatched', created_at: '2026-11-30T11:00:00.000Z' },
                    { status: 'in_transit', note: 'Courier hub transit', created_at: '2026-11-30T14:00:00.000Z' },
                ],
            })
        );
        assert.equal(inTransit.steps[4].state, 'completed');
        assert.equal(inTransit.steps[5].label, 'In Transit');
        assert.equal(inTransit.steps[5].state, 'current');
        assert.equal(inTransit.steps[6].state, 'upcoming');

        const delivered = buildDeliveryTimeline(
            makeOrder({
                status: 'delivered',
                delivered_at: '2026-12-01T16:00:00.000Z',
            })
        );
        assert.equal(delivered.steps[6].label, 'Delivered');
        assert.equal(delivered.steps[6].state, 'completed');
        assert.equal(delivered.steps[6].timestamp, '2026-12-01T16:00:00.000Z');
        assert.equal(isLiveTrackableStatus('delivered'), false);
    });

    it('handles cancellation before fulfillment and later-stage cancellation cleanly', () => {
        const earlyCancel = buildDeliveryTimeline(
            makeOrder({
                status: 'cancelled',
                cancelled_at: '2026-11-30T10:20:00.000Z',
                cancellation_reason: 'Customer requested cancellation',
                status_history: [
                    { status: 'pending', note: 'Placed', created_at: '2026-11-30T10:00:00.000Z' },
                    { status: 'cancelled', note: 'Customer requested cancellation', created_at: '2026-11-30T10:20:00.000Z' },
                ],
            })
        );
        assert.equal(earlyCancel.isCancelled, true);
        assert.equal(earlyCancel.steps[0].state, 'completed');
        assert.equal(earlyCancel.steps[1].state, 'completed');
        assert.equal(earlyCancel.steps[2].label, 'Cancelled');
        assert.equal(earlyCancel.steps[2].state, 'cancelled');
        assert.equal(earlyCancel.steps[3].state, 'skipped');
        assert.equal(earlyCancel.exceptionBanner?.tone, 'error');
        assert.equal(isLiveTrackableStatus('cancelled'), false);

        const lateCancel = buildDeliveryTimeline(
            makeOrder({
                status: 'cancelled',
                cancellation_reason: 'Out of stock during packing',
                status_history: [
                    { status: 'pending', note: 'Placed', created_at: '2026-11-30T10:00:00.000Z' },
                    { status: 'confirmed', note: 'Confirmed', created_at: '2026-11-30T10:15:00.000Z' },
                    { status: 'processing', note: 'Packing', created_at: '2026-11-30T10:30:00.000Z' },
                    { status: 'cancelled', note: 'Out of stock during packing', created_at: '2026-11-30T11:00:00.000Z' },
                ],
            })
        );
        assert.equal(lateCancel.steps[2].label, 'Confirmed');
        assert.equal(lateCancel.steps[2].state, 'completed');
        assert.equal(lateCancel.steps[3].state, 'completed');
        assert.equal(lateCancel.steps[4].state, 'skipped');
        assert.match(lateCancel.exceptionBanner?.detail || '', /Out of stock/);
    });

    it('wires backend queries, live API route, revalidate tags, /track, and OMS controls', () => {
        const queriesSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/db/queries/order.queries.ts'), 'utf8');
        const revalidateSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/revalidate/route.ts'), 'utf8');
        const liveOrderApi = fs.readFileSync(path.join(process.cwd(), 'src/app/api/orders/[id]/route.ts'), 'utf8');
        const trackPage = fs.readFileSync(path.join(process.cwd(), 'src/app/track/page.tsx'), 'utf8');
        const omsDetailPage = fs.readFileSync(path.join(process.cwd(), 'oms-panel/src/app/admin/orders/[id]/page.tsx'), 'utf8');
        const omsCommandCenter = fs.readFileSync(path.join(process.cwd(), 'oms-panel/src/app/admin/orders/OrdersCommandCenterClient.tsx'), 'utf8');
        const courierWebhook = fs.readFileSync(path.join(process.cwd(), 'oms-panel/src/app/api/webhooks/courier/[provider]/route.ts'), 'utf8');

        assert.match(queriesSrc, /courier_provider/);
        assert.match(queriesSrc, /courier_status/);
        assert.match(revalidateSrc, /orders:\s*\['\/account\/orders',\s*'\/track'\]/);
        assert.match(liveOrderApi, /getUserOrderById/);
        assert.match(liveOrderApi, /no-store/);
        assert.match(trackPage, /<DeliveryTimeline/);
        assert.match(omsDetailPage, /Delivery Lifecycle Pipeline Strip/);
        assert.match(omsDetailPage, /VALID_ORDER_TRANSITIONS/);
        assert.match(omsCommandCenter, /value="in_transit"/);
        assert.match(courierWebhook, /notifyStorefront\(\['orders'\]\)/);
    });
});
