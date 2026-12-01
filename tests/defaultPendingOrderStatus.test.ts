import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VALID_ORDER_TRANSITIONS } from '../oms-panel/src/lib/constants/orderTransitions.ts';

describe('Default Pending Order Status & OMS Team Workflow', () => {
    it('creates COD and captured online orders in "pending" status for OMS staff verification', () => {
        const orderServicePath = path.join(process.cwd(), 'src/lib/services/order.service.ts');
        const content = fs.readFileSync(orderServicePath, 'utf8');

        const codSectionStart = content.indexOf('static async createCodOrder');
        const codSectionEnd = content.indexOf('static async initiateOnlinePayment');
        const codSection = content.slice(codSectionStart, codSectionEnd);

        assert.ok(
            codSection.includes("status: 'pending'") || codSection.includes("guard.action === 'hold' ? 'on_hold' : 'pending'"),
            'COD order creation must default status to pending (or on_hold when flagged by Order Guard)'
        );
        assert.equal(codSection.includes("status: 'confirmed'"), false, 'COD order creation must not auto-confirm orders');

        const confirmSectionStart = content.indexOf('static async confirmOnlinePayment');
        const confirmSectionEnd = content.indexOf('static async updateOrderStatus');
        const confirmSection = content.slice(confirmSectionStart, confirmSectionEnd);

        assert.ok(
            confirmSection.includes("existingOrder.paymentStatus === 'captured'"),
            'confirmOnlinePayment idempotency must check paymentStatus === captured'
        );
        assert.equal(
            confirmSection.includes("status: 'confirmed'"),
            false,
            'confirmOnlinePayment must keep fulfillment status pending for OMS staff review'
        );

        const reconPath = path.join(process.cwd(), 'src/lib/services/reconciliation.service.ts');
        const reconContent = fs.readFileSync(reconPath, 'utf8');
        assert.ok(
            reconContent.includes("paymentStatus: 'pending'"),
            'PaymentReconciliationService must filter pending online orders by paymentStatus: pending'
        );
    });

    it('OMS state machine allows Pending -> Confirmed/Processing/Hold/Scheduled/Cancelled before courier shipping', () => {
        assert.deepEqual(VALID_ORDER_TRANSITIONS['pending'], [
            'confirmed',
            'processing',
            'on_hold',
            'scheduled',
            'cancelled',
        ]);
        assert.equal(VALID_ORDER_TRANSITIONS['pending']?.includes('processing'), true);
        assert.equal(VALID_ORDER_TRANSITIONS['pending']?.includes('shipped'), false);
    });

    it('omsQueries attributes staff handling on status changes and enforces confirmed status before bookCourier', () => {
        const queriesPath = path.join(process.cwd(), 'oms-panel/src/lib/db/omsQueries.ts');
        const internalPath = path.join(process.cwd(), 'oms-panel/src/lib/db/omsInternal.ts');
        const content = fs.readFileSync(queriesPath, 'utf8');
        const internalContent = fs.readFileSync(internalPath, 'utf8');

        assert.ok(content.includes("status: 'pending'"), 'Manual order creation starts as pending');
        assert.ok(content.includes('updateOrderStatusInternal'), 'updateOrderStatus delegates to updateOrderStatusInternal');
        assert.ok(internalContent.includes('updateDoc.$inc = { handledCount: 1 }'), 'updateOrderStatusInternal increments handledCount for staff actions');
        assert.ok(
            content.includes("status: { $in: ['confirmed', 'processing'] }") ||
                content.includes("!['confirmed', 'processing'].includes(order.status)"),
            'bookCourier must require order to be confirmed or processing first'
        );
    });

    it('OMS Orders table and detail page expose inline pending -> confirmed controls and gate courier dispatch UI', () => {
        const clientPath = path.join(process.cwd(), 'oms-panel/src/app/admin/orders/OrdersCommandCenterClient.tsx');
        const clientContent = fs.readFileSync(clientPath, 'utf8');
        assert.ok(clientContent.includes('handleInlineStatusChange'), 'Orders table must support inline status transitions');
        assert.ok(clientContent.includes("handleInlineStatusChange(order, 'confirmed')"), 'Pending rows must expose 1-click Confirm action');
        assert.ok(clientContent.includes("handleInlineStatusChange(order, 'processing')"), 'Pending rows must expose direct 1-click Process action');
        assert.ok(clientContent.includes('Pending review'), 'Pending rows must display Pending review instead of direct courier booking');

        const detailPath = path.join(process.cwd(), 'oms-panel/src/app/admin/orders/[id]/page.tsx');
        const detailContent = fs.readFileSync(detailPath, 'utf8');
        assert.ok(detailContent.includes('Confirm Order to Enable Dispatch'), 'Order detail page must gate courier booking behind order confirmation');
        assert.ok(detailContent.includes('Confirm Order') && detailContent.includes('Put On Hold'), 'Order detail page must provide quick Pending actions');
    });
});
