import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    VALID_ORDER_TRANSITIONS as OMS_VALID_TRANSITIONS,
    canTransitionOrder,
} from '../oms-panel/src/lib/constants/orderTransitions.ts';
import { VALID_ORDER_TRANSITIONS as STOREFRONT_VALID_TRANSITIONS } from '../src/lib/constants/orderTransitions.ts';
import { buildDeliveryTimeline, isLiveTrackableStatus } from '../src/components/account/deliveryTimelineUtils.ts';
import { canCustomerCancelOrder } from '../src/lib/cancellationUtils.ts';
import type { UserOrder } from '../src/lib/db/queries/types.ts';

const ROOT = process.cwd();

describe('Direct Pending -> Processing OMS Transition (Unit & Acceptance)', () => {
    it('Unit: both OMS and Storefront transition matrices permit pending -> processing directly while blocking premature shipping', () => {
        assert.equal(OMS_VALID_TRANSITIONS.pending.includes('processing'), true);
        assert.equal(canTransitionOrder('pending', 'processing'), true);
        assert.equal(canTransitionOrder('pending', 'confirmed'), true);
        assert.equal(canTransitionOrder('pending', 'shipped'), false);
        assert.equal(canTransitionOrder('pending', 'delivered'), false);

        assert.equal(STOREFRONT_VALID_TRANSITIONS.pending.includes('processing'), true);
        assert.equal(STOREFRONT_VALID_TRANSITIONS.processing.includes('shipped'), true);
    });

    it('Acceptance (OMS UI & Backend): exposes direct pending -> processing actions and backend validation allows it cleanly', () => {
        const omsOrdersClient = fs.readFileSync(
            path.join(ROOT, 'oms-panel/src/app/admin/orders/OrdersCommandCenterClient.tsx'),
            'utf8'
        );
        const omsDetailPage = fs.readFileSync(
            path.join(ROOT, 'oms-panel/src/app/admin/orders/[id]/page.tsx'),
            'utf8'
        );
        const omsInternal = fs.readFileSync(
            path.join(ROOT, 'oms-panel/src/lib/db/omsInternal.ts'),
            'utf8'
        );

        // Table rows expose both dropdown transition (via VALID_ORDER_TRANSITIONS) and direct Process quick action
        assert.ok(omsOrdersClient.includes('VALID_ORDER_TRANSITIONS[order.status]'));
        assert.ok(omsOrdersClient.includes("handleInlineStatusChange(order, 'processing')"));
        assert.ok(omsOrdersClient.includes('Set Order Directly to Processing'));

        // Order detail exposes Start Processing quick button & dropdown for pending orders
        assert.ok(omsDetailPage.includes("target: 'processing', label: 'Start Processing'"));
        assert.ok(omsDetailPage.includes("handleQuickStatusAction('processing')"));
        assert.ok(omsDetailPage.includes('VALID_ORDER_TRANSITIONS[order.status]'));

        // Backend transitions & storefront cache invalidation
        assert.ok(omsInternal.includes('VALID_ORDER_TRANSITIONS[currentStatus]'));
        assert.ok(omsInternal.includes("await notifyStorefront(['orders', 'products', 'sections'])"));
    });

    it('Acceptance (Storefront Timeline & Cancellation): renders Confirmed as completed, highlights Processing, and locks customer cancel', () => {
        const orderMovedDirectlyToProcessing: UserOrder = {
            id: 'ord_direct_proc',
            order_number: 'VC-0112-889900',
            status: 'processing',
            payment_status: 'pending',
            payment_method: 'cod',
            subtotal: 1500,
            shipping_cost: 60,
            tax: 0,
            total: 1560,
            shipping_name: 'Customer Test',
            shipping_city: 'Dhaka',
            shipping_state: 'Dhaka',
            created_at: '2026-12-01T10:00:00.000Z',
            status_history: [
                {
                    status: 'pending',
                    note: 'COD order placed',
                    created_at: '2026-12-01T10:00:00.000Z',
                },
                {
                    status: 'processing',
                    note: 'Moved directly from pending to processing by OMS staff',
                    created_at: '2026-12-01T10:05:00.000Z',
                },
            ],
            order_items: [],
        };

        const timeline = buildDeliveryTimeline(orderMovedDirectlyToProcessing);
        assert.equal(timeline.isCancelled, false);
        assert.equal(timeline.isTerminal, false);
        assert.equal(isLiveTrackableStatus('processing'), true);

        const stepStates = Object.fromEntries(timeline.steps.map((s) => [s.key, { label: s.label, state: s.state }]));
        assert.deepEqual(stepStates.placed, { label: 'Order Placed', state: 'completed' });
        assert.deepEqual(stepStates.pending, { label: 'Pending', state: 'completed' });
        assert.deepEqual(stepStates.decision, { label: 'Confirmed', state: 'completed' });
        assert.deepEqual(stepStates.processing, { label: 'Processing', state: 'current' });
        assert.deepEqual(stepStates.shipped, { label: 'Shipped', state: 'upcoming' });

        // Once moved from pending -> processing, customer cancellation is strictly locked
        const cancelCheck = canCustomerCancelOrder(orderMovedDirectlyToProcessing);
        assert.equal(cancelCheck.allowed, false);
        assert.equal(cancelCheck.code, 'not_pending');
    });
});
