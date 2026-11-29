import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isCouponCurrentlyValid } from '../src/lib/db/queries/helpers.ts';
import { NotificationService } from '../src/lib/services/notification.service.ts';
import Order from '../src/lib/models/Order.ts';
import Review from '../src/lib/models/Review.ts';
import { mergeCartItems } from '../src/lib/cartUtils.ts';

describe('Pass-3 Storefront Audit Regression Suite', () => {
    it('validates coupon activity, date windows, and usage limits via isCouponCurrentlyValid', () => {
        const now = new Date('2026-11-29T00:00:00Z');

        assert.equal(isCouponCurrentlyValid(null, now), false);
        assert.equal(isCouponCurrentlyValid({ isActive: false }, now), false);
        assert.equal(
            isCouponCurrentlyValid({ isActive: true, startsAt: '2026-12-01T00:00:00Z' }, now),
            false
        );
        assert.equal(
            isCouponCurrentlyValid({ isActive: true, expiresAt: '2026-11-28T23:59:59Z' }, now),
            false
        );
        assert.equal(
            isCouponCurrentlyValid({ isActive: true, usageLimit: 5, usageCount: 5 }, now),
            false
        );
        assert.equal(
            isCouponCurrentlyValid(
                {
                    isActive: true,
                    startsAt: '2026-11-01T00:00:00Z',
                    expiresAt: '2026-12-31T00:00:00Z',
                    usageLimit: 10,
                    usageCount: 3,
                },
                now
            ),
            true
        );
    });

    it('escapes HTML in NotificationService emails and skips dispatch when customerEmail is absent', async () => {
        const noEmailResult = await NotificationService.sendOrderConfirmation({
            orderNumber: 'VC-100',
            customerEmail: null,
            total: 500,
            paymentMethod: 'COD',
        });
        assert.equal(noEmailResult.success, false);
        assert.equal(noEmailResult.provider, 'skipped_no_email');

        const syntheticGuestResult = await NotificationService.sendOrderConfirmation({
            orderNumber: 'VC-101',
            customerEmail: 'guest@valleycentia.com',
            total: 500,
            paymentMethod: 'COD',
        });
        assert.equal(syntheticGuestResult.success, false);
        assert.equal(syntheticGuestResult.provider, 'skipped_no_email');

        const html = (NotificationService as unknown as {
            buildOrderConfirmationHtml: (order: unknown) => string;
        }).buildOrderConfirmationHtml({
            orderNumber: 'VC<script>',
            shippingName: '<img src=x onerror=alert(1)>',
            paymentMethod: 'COD & "Card"',
            total: 1200,
            items: [{ name: '<b>Shampoo</b>', size: '100ml"', quantity: 1, price: 1200 }],
        });

        assert.equal(html.includes('<script>'), false);
        assert.equal(html.includes('<img src=x'), false);
        assert.equal(html.includes('<b>Shampoo</b>'), false);
        assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
        assert.ok(html.includes('&lt;b&gt;Shampoo&lt;/b&gt;'));
    });

    it('supports paymentStatus=cancelled and gatewayUrl on OrderSchema and helpfulVoterIds on ReviewSchema', () => {
        const paymentStatusPath = Order.schema.path('paymentStatus') as unknown as {
            enumValues?: string[];
        };
        assert.ok(paymentStatusPath.enumValues?.includes('cancelled'));
        assert.ok(Order.schema.path('gatewayUrl'));
        assert.ok(Review.schema.path('helpfulVoterIds'));
    });

    it('preserves fresh DB price & stock during cart merge instead of overwriting from stale guest item', () => {
        const dbItems = [{ id: 'p1', size: '100ml', quantity: 1, price: 650, stockQuantity: 4 }];
        const guestItems = [{ id: 'p1', size: '100ml', quantity: 2, price: 999, stockQuantity: 10 }];
        const merged = mergeCartItems(dbItems, guestItems);
        assert.equal(merged.length, 1);
        assert.equal(merged[0].price, 650);
        assert.equal(merged[0].stockQuantity, 4);
        assert.equal(merged[0].quantity, 3);
    });

    it('verifies Permissions-Policy, $elemMatch stock deduction, queue spin fix, and overlay/scroll coordination', () => {
        const nextConfig = fs.readFileSync(path.join(process.cwd(), 'next.config.ts'), 'utf8');
        const stockService = fs.readFileSync(path.join(process.cwd(), 'src/lib/db/stock.service.ts'), 'utf8');
        const jobQueue = fs.readFileSync(path.join(process.cwd(), 'src/lib/queue/jobQueue.ts'), 'utf8');
        const overlayHook = fs.readFileSync(path.join(process.cwd(), 'src/hooks/useOverlayHistory.ts'), 'utf8');
        const scrollHook = fs.readFileSync(path.join(process.cwd(), 'src/hooks/useScrollRestoration.ts'), 'utf8');
        const shopPage = fs.readFileSync(path.join(process.cwd(), 'src/app/shop/page.tsx'), 'utf8');
        const orderService = fs.readFileSync(path.join(process.cwd(), 'src/lib/services/order.service.ts'), 'utf8');

        assert.ok(nextConfig.includes('geolocation=(self)'));
        assert.ok(stockService.includes('$elemMatch: { _id: sizeId, stockQuantity: { $gte: quantity } }'));
        assert.ok(jobQueue.includes('const hasReadyJobs = this.queue.some'));
        assert.ok(overlayHook.includes('markOverlayHistoryBack()'));
        assert.ok(scrollHook.includes('if (consumeOverlayHistoryBack())'));
        assert.ok(shopPage.includes('p.categoryName'));
        assert.ok(shopPage.includes('stockQuantity: p.stock_quantity !== undefined'));
        assert.ok(orderService.includes('stockDeducted: false'));
        assert.ok(orderService.includes('existingOrder.gatewayUrl'));
    });
});
