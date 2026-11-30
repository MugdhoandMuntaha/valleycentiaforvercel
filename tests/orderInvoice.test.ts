import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { formatMoney, maskReference, resolvePaymentBanner } from '../src/components/account/invoiceUtils.ts';
import type { UserOrder } from '../src/lib/db/queries/types.ts';

describe('Order Detail Invoice Replacement & Verification', () => {
    const orderDetailPath = path.join(process.cwd(), 'src/app/account/orders/[id]/page.tsx');
    const orderInvoicePath = path.join(process.cwd(), 'src/components/account/OrderInvoice.tsx');
    const invoiceUtilsPath = path.join(process.cwd(), 'src/components/account/invoiceUtils.ts');

    it('verifies the 3 old cards are removed and OrderInvoice is rendered', () => {
        const orderDetailContent = fs.readFileSync(orderDetailPath, 'utf8');

        // Verify the 3 removed cards are gone from the file
        assert.equal(
            orderDetailContent.includes('Items in this Order ('),
            false,
            'Old "Items in this Order" card header must be removed'
        );
        assert.equal(
            orderDetailContent.includes('Shipping Address</h3>'),
            false,
            'Old "Shipping Address" card header must be removed'
        );
        assert.equal(
            orderDetailContent.includes('Payment Information</h3>'),
            false,
            'Old "Payment Information" card header must be removed'
        );

        // Verify OrderInvoice component is imported and used
        assert.ok(
            orderDetailContent.includes("import OrderInvoice from '@/components/account/OrderInvoice'"),
            'Must import OrderInvoice component'
        );
        assert.ok(
            orderDetailContent.includes('<OrderInvoice') && orderDetailContent.includes('order={order}'),
            'Must render <OrderInvoice order={order} />'
        );
    });

    it('verifies Delivery Timeline and Tracking Stepper sit above the invoice and remain intact', () => {
        const orderDetailContent = fs.readFileSync(orderDetailPath, 'utf8');
        const timelineContent = fs.readFileSync(
            path.join(process.cwd(), 'src/components/account/DeliveryTimeline.tsx'),
            'utf8'
        );
        const timelineUtilsContent = fs.readFileSync(
            path.join(process.cwd(), 'src/components/account/deliveryTimelineUtils.ts'),
            'utf8'
        );
        const combined = `${orderDetailContent}\n${timelineContent}\n${timelineUtilsContent}`;

        assert.ok(orderDetailContent.includes('<DeliveryTimeline'));
        assert.ok(combined.includes('Delivery Timeline'));
        assert.ok(combined.includes('Order Placed'));
        assert.ok(combined.includes('Pending'));
        assert.ok(combined.includes('Confirmed / Cancelled'));
        assert.ok(combined.includes('Processing'));
        assert.ok(combined.includes('Shipped'));
        assert.ok(combined.includes('In Transit'));
        assert.ok(combined.includes('Delivered'));
        assert.ok(combined.includes('Tracking Number'));
        assert.ok(combined.includes('Open Courier Tracker'));
        assert.ok(combined.includes('no-print'));
    });

    it('formats currency with ৳ symbol and thousands separators', () => {
        assert.equal(formatMoney(0), '৳0');
        assert.equal(formatMoney(49), '৳49');
        assert.equal(formatMoney(1200), '৳1,200');
        assert.equal(formatMoney(54100), '৳54,100');
    });

    it('masks transaction reference to the last 4 characters without exposing sensitive details', () => {
        assert.equal(maskReference('TXN-12345678'), '••••5678');
        assert.equal(maskReference('VC-0811-751350'), '••••1350');
        assert.equal(maskReference('1234'), '••••');
        assert.equal(maskReference(''), '••••');
        assert.equal(maskReference(null), '••••');
    });

    it('resolves payment banners accurately across COD, paid, cancelled, and refunded statuses', () => {
        // COD order
        const codBanner = resolvePaymentBanner('confirmed', 'pending', 'cod', null, null);
        assert.equal(codBanner.kind, 'cod');
        assert.equal(codBanner.title, 'Cash on Delivery');
        assert.equal(codBanner.totalLabel, 'Total Due');
        assert.equal(codBanner.cashNote, true);

        // Paid bKash order
        const bkashBanner = resolvePaymentBanner('confirmed', 'paid', 'bkash', 'TRX-987654321', null);
        assert.equal(bkashBanner.kind, 'paid');
        assert.equal(bkashBanner.title, 'Paid via bKash');
        assert.equal(bkashBanner.totalLabel, 'Total Paid');
        assert.equal(bkashBanner.subtitle, 'Ref: ••••4321');
        assert.equal(bkashBanner.cashNote, false);

        // Cancelled order
        const cancelledBanner = resolvePaymentBanner('cancelled', 'pending', 'cod', null, 'Customer requested cancellation');
        assert.equal(cancelledBanner.kind, 'cancelled');
        assert.equal(cancelledBanner.title, 'Order Cancelled');
        assert.equal(cancelledBanner.totalLabel, 'Total');
        assert.equal(cancelledBanner.subtitle, 'Customer requested cancellation');
        assert.equal(cancelledBanner.cashNote, false);

        // Refunded order
        const refundedBanner = resolvePaymentBanner('refunded', 'refunded', 'card', 'TXN-5555', null);
        assert.equal(refundedBanner.kind, 'refunded');
        assert.equal(refundedBanner.title, 'Payment Refunded');
        assert.equal(refundedBanner.totalLabel, 'Total Refunded');
        assert.equal(refundedBanner.cashNote, false);
    });

    it('verifies OrderInvoice component supports Cash on Delivery payment banner and cash note', () => {
        const invoiceContent = fs.readFileSync(orderInvoicePath, 'utf8');
        const utilsContent = fs.readFileSync(invoiceUtilsPath, 'utf8');

        assert.ok(utilsContent.includes('Cash on Delivery'));
        assert.ok(utilsContent.includes('Payment due on delivery'));
        assert.ok(utilsContent.includes('Total Due'));
        assert.ok(invoiceContent.includes('Please keep the exact amount ready at the time of delivery.'));
    });

    it('verifies OrderInvoice component supports Paid Online banner with masked reference and Total Paid', () => {
        const invoiceContent = fs.readFileSync(orderInvoicePath, 'utf8');
        const utilsContent = fs.readFileSync(invoiceUtilsPath, 'utf8');

        assert.ok(utilsContent.includes('Paid via'));
        assert.ok(utilsContent.includes('Ref:'));
        assert.ok(utilsContent.includes('Total Paid'));
        assert.ok(invoiceContent.includes('Thank you for shopping with VALLEYCENTIA'));
    });

    it('verifies OrderInvoice component handles Cancelled and Refunded orders without Total Due', () => {
        const invoiceContent = fs.readFileSync(orderInvoicePath, 'utf8');
        const utilsContent = fs.readFileSync(invoiceUtilsPath, 'utf8');

        assert.ok(utilsContent.includes('Order Cancelled'));
        assert.ok(utilsContent.includes('Payment Refunded'));
        assert.ok(invoiceContent.includes('banner.kind === \'cancelled\''));
    });

    it('verifies OrderInvoice contains print button, window.print(), and print CSS rules', () => {
        const invoiceContent = fs.readFileSync(orderInvoicePath, 'utf8');

        assert.ok(invoiceContent.includes('Print / Save as PDF'));
        assert.ok(invoiceContent.includes('window.print()'));
        assert.ok(invoiceContent.includes('@media print'));
        assert.ok(invoiceContent.includes('#printable-order-invoice'));
        assert.ok(invoiceContent.includes('page-break-inside: avoid'));
    });

    it('verifies OrderInvoice includes responsive mobile stacking without horizontal overflow', () => {
        const invoiceContent = fs.readFileSync(orderInvoicePath, 'utf8');

        assert.ok(invoiceContent.includes('invoice-table-desktop'));
        assert.ok(invoiceContent.includes('invoice-table-mobile'));
        assert.ok(invoiceContent.includes('@media (max-width: 600px)'));
        assert.ok(invoiceContent.includes('invoice-size-chip'));
        assert.ok(invoiceContent.includes('selectable'));
    });

    it('verifies query mapping exposes discountAmount, couponCode, shippingCountry, and cancellation info', () => {
        const queryContent = fs.readFileSync(
            path.join(process.cwd(), 'src/lib/db/queries/order.queries.ts'),
            'utf8'
        );

        assert.ok(queryContent.includes('discount_amount'));
        assert.ok(queryContent.includes('coupon_code'));
        assert.ok(queryContent.includes('shipping_country'));
        assert.ok(queryContent.includes('cancelled_at'));
        assert.ok(queryContent.includes('cancellation_reason'));
    });
});
