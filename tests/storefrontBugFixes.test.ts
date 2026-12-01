import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    resolveCanonicalShippingCost,
    isValidSslCommerzValidationResponse,
    buildSelectiveCartDeletePlan,
} from '../src/lib/paymentUtils.ts';
import { resolvePaymentBanner } from '../src/components/account/invoiceUtils.ts';
import { validateCsrfOrigin } from '../src/lib/csrf.ts';
import { calculateVariantPricing } from '../src/lib/variantUtils.ts';
import type { NextRequest } from 'next/server';

describe('Storefront Bug Fixes Regression Suite', () => {
    describe('SSLCommerz Payment Callback Verification', () => {
        it('rejects non-2xx responses, missing payloads, invalid statuses, mismatched tran_id, and underpayment', () => {
            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: false,
                    valData: { status: 'VALID', tran_id: 'TXN_1', amount: 1000 },
                    expectedTranId: 'TXN_1',
                    expectedTotal: 1000,
                }),
                false
            );

            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: null,
                    expectedTranId: 'TXN_1',
                    expectedTotal: 1000,
                }),
                false
            );

            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'FAILED', tran_id: 'TXN_1', amount: 1000 },
                    expectedTranId: 'TXN_1',
                    expectedTotal: 1000,
                }),
                false
            );

            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'VALID', tran_id: 'TXN_OTHER', amount: 1000 },
                    expectedTranId: 'TXN_1',
                    expectedTotal: 1000,
                }),
                false
            );

            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'VALID', tran_id: 'TXN_1', amount: 10 },
                    expectedTranId: 'TXN_1',
                    expectedTotal: 1000,
                }),
                false
            );

            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'VALIDATED', tran_id: 'TXN_1', amount: 1000 },
                    expectedTranId: 'TXN_1',
                    expectedTotal: 1000,
                }),
                true
            );
        });

        it('enforces HTTP 303 redirect and mandatory val_id check in payment routes & OrderService', () => {
            const successRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/payment/success/route.ts'), 'utf8');
            const failRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/payment/fail/route.ts'), 'utf8');
            const cancelRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/payment/cancel/route.ts'), 'utf8');
            const orderService = fs.readFileSync(path.join(process.cwd(), 'src/lib/services/order.service.ts'), 'utf8');

            assert.ok(successRoute.includes('status: 303'));
            assert.ok(failRoute.includes('status: 303'));
            assert.ok(cancelRoute.includes('status: 303'));
            assert.ok(failRoute.includes("paymentStatus: 'pending'"));
            assert.ok(cancelRoute.includes("paymentStatus: 'pending'"));
            assert.ok(orderService.includes('let isValid = false;'));
            assert.ok(orderService.includes('isValidSslCommerzValidationResponse'));
        });
    });

    describe('Canonical Shipping & Coupon Validation', () => {
        it('computes Dhaka vs Outside-Dhaka fees, threshold free shipping, and free_shipping coupon', () => {
            assert.equal(
                resolveCanonicalShippingCost({
                    subtotal: 500,
                    isFreeShippingCoupon: false,
                    shippingCity: 'Dhaka',
                    freeShippingThreshold: 999,
                    dhakaFee: 80,
                    outsideDhakaFee: 150,
                }),
                80
            );

            assert.equal(
                resolveCanonicalShippingCost({
                    subtotal: 500,
                    isFreeShippingCoupon: false,
                    shippingCity: 'Chattogram',
                    freeShippingThreshold: 999,
                    dhakaFee: 80,
                    outsideDhakaFee: 150,
                }),
                150
            );

            assert.equal(
                resolveCanonicalShippingCost({
                    subtotal: 1200,
                    isFreeShippingCoupon: false,
                    shippingCity: 'Sylhet',
                    freeShippingThreshold: 999,
                    dhakaFee: 80,
                    outsideDhakaFee: 150,
                }),
                0
            );

            assert.equal(
                resolveCanonicalShippingCost({
                    subtotal: 300,
                    isFreeShippingCoupon: true,
                    shippingCity: 'Khulna',
                    freeShippingThreshold: 999,
                    dhakaFee: 80,
                    outsideDhakaFee: 150,
                }),
                0
            );
        });

        it('verifies checkout sends couponCode and Idempotency-Key and backend enforces coupon limits', () => {
            const checkoutTsx = fs.readFileSync(path.join(process.cwd(), 'src/app/checkout/page.tsx'), 'utf8');
            const validationTs = fs.readFileSync(path.join(process.cwd(), 'src/lib/orderValidation.ts'), 'utf8');

            assert.ok(checkoutTsx.includes('couponCode: promoCode || undefined'));
            assert.ok(checkoutTsx.includes("'Idempotency-Key': idempotencyKey"));
            assert.ok(!validationTs.includes('shippingCost = clientShipping'));
            assert.ok(validationTs.includes('coupon.usageLimit'));
            assert.ok(validationTs.includes('coupon.perUserLimit'));
            assert.ok(validationTs.includes('ProductCoupon'));
            assert.ok(!checkoutTsx.includes('color: #0000;'));
        });
    });

    describe('Selective DB Cart Cleanup', () => {
        it('skips DB deletion on buy_now, deletes only purchased items on selected, and clears all on cart', () => {
            const buyNowPlan = buildSelectiveCartDeletePlan({
                userId: 'user_1',
                checkoutMode: 'buy_now',
                orderItems: [{ productId: 'p1', sizeId: 's1' }],
            });
            assert.equal(buyNowPlan.action, 'skip');
            assert.equal(buyNowPlan.filter, undefined);

            const selectedPlan = buildSelectiveCartDeletePlan({
                userId: 'user_1',
                checkoutMode: 'selected',
                orderItems: [{ productId: 'p1', sizeId: 's1' }],
            });
            assert.equal(selectedPlan.action, 'delete_selected');
            assert.deepEqual(selectedPlan.filter, {
                userId: 'user_1',
                $or: [{ productId: 'p1', sizeId: 's1' }],
            });

            const fullPlan = buildSelectiveCartDeletePlan({
                userId: 'user_1',
                checkoutMode: 'cart',
                orderItems: [{ productId: 'p1', sizeId: 's1' }],
            });
            assert.equal(fullPlan.action, 'delete_all');
            assert.deepEqual(fullPlan.filter, { userId: 'user_1' });
        });
    });

    describe('Security Boundaries, Stock Service Isolation & Redirect Routes', () => {
        it('removes stock mutations from public "use server" queries and enforces server session checks', () => {
            const queriesTs = fs.readFileSync(path.join(process.cwd(), 'src/lib/db/queries.ts'), 'utf8');
            const adminQueriesTs = fs.readFileSync(path.join(process.cwd(), 'src/lib/db/adminQueries.ts'), 'utf8');
            const syncRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/auth/sync/route.ts'), 'utf8');
            const profileRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/auth/profile/route.ts'), 'utf8');
            const uploadRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/upload/route.ts'), 'utf8');
            const reviewQueries = fs.readFileSync(path.join(process.cwd(), 'src/lib/db/queries/review.queries.ts'), 'utf8');

            assert.equal(queriesTs.includes('updateStockForOrder'), false);
            assert.equal(queriesTs.includes('restoreStockForOrder'), false);
            assert.ok(adminQueriesTs.includes('await requireAdminSession();'));
            assert.ok(!adminQueriesTs.includes('costPrice: discountedPrice'));
            assert.ok(!syncRoute.includes("updateData.role = 'customer'") && syncRoute.includes('$setOnInsert'));
            assert.ok(syncRoute.includes("!isClerkAdmin ? { role: 'customer' } : {}"));
            assert.ok(profileRoute.includes('client.users.updateUser(userId'));
            assert.ok(uploadRoute.includes('await auth()'));
            assert.ok(reviewQueries.includes('NODE_TEST_CONTEXT'));
        });

        it('fixes ProductCard price formula, PDP currentStock, success rewards, shop filters, and 404 routes', () => {
            const productCard = fs.readFileSync(path.join(process.cwd(), 'src/components/ProductCard.tsx'), 'utf8');
            const pdp = fs.readFileSync(path.join(process.cwd(), 'src/app/product/[slug]/page.tsx'), 'utf8');
            const successPage = fs.readFileSync(path.join(process.cwd(), 'src/app/checkout/success/page.tsx'), 'utf8');
            const shopPage = fs.readFileSync(path.join(process.cwd(), 'src/app/shop/page.tsx'), 'utf8');
            const geocodeRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/geocode/route.ts'), 'utf8');

            assert.ok(productCard.includes('item.discountPercent < 100'));
            assert.equal(pdp.includes('stockQuantity: currentSize.stockQuantity'), false);
            assert.equal(successPage.includes('eligibleAmount={1500}'), false);
            assert.ok(shopPage.includes("searchParams.get('sale')"));
            assert.ok(shopPage.includes("case 'new':"));
            assert.equal(shopPage.includes("p.brand_slug || 'bare-anatomy'"), false);
            assert.ok(geocodeRoute.includes('Number.isFinite(lat)'));

            for (const routeFile of ['admin', 'cookies', 'help', 'press', 'blog']) {
                assert.ok(
                    fs.existsSync(path.join(process.cwd(), `src/app/${routeFile}/page.tsx`)),
                    `Expected redirect route src/app/${routeFile}/page.tsx to exist`
                );
            }
        });
    });

    describe('Pass-2 Storefront Bug Fixes', () => {
        it('does not classify pending online payments as COD and handles failed status', () => {
            const pendingOnline = resolvePaymentBanner('pending', 'pending', 'sslcommerz', null, null);
            assert.equal(pendingOnline.kind, 'pending');
            assert.notEqual(pendingOnline.title, 'Cash on Delivery');

            const failedOrder = resolvePaymentBanner('failed', 'failed', 'bkash', null, null);
            assert.equal(failedOrder.kind, 'failed');
            assert.equal(failedOrder.title, 'Payment Failed');

            const genuineCod = resolvePaymentBanner('pending', 'pending', 'cod', null, null);
            assert.equal(genuineCod.kind, 'cod');
        });

        it('rejects localhost Origin headers in production mode for CSRF validation', () => {
            const prevEnv = process.env.NODE_ENV;
            (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
            try {
                const req = {
                    headers: new Headers({
                        origin: 'http://localhost:3000',
                        host: 'valleycentia.com',
                    }),
                } as unknown as NextRequest;
                assert.equal(validateCsrfOrigin(req), false);
            } finally {
                (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
            }
        });

        it('computes variant strike price consistently for non-default sizes', () => {
            const pricing = calculateVariantPricing(400, 20, 1000);
            assert.equal(pricing.price, 400);
            assert.equal(pricing.strikePrice, 500);
            assert.equal(pricing.discountPercent, 20);
        });

        it('verifies cart free_shipping preservation, mobile checkout items, VisibleChange productId, and hooks order', () => {
            const cartPage = fs.readFileSync(path.join(process.cwd(), 'src/app/cart/page.tsx'), 'utf8');
            const checkoutPage = fs.readFileSync(path.join(process.cwd(), 'src/app/checkout/page.tsx'), 'utf8');
            const visibleChange = fs.readFileSync(path.join(process.cwd(), 'src/components/VisibleChange.tsx'), 'utf8');
            const carousel = fs.readFileSync(path.join(process.cwd(), 'src/components/ProductCarouselSection.tsx'), 'utf8');
            const brandsThatLead = fs.readFileSync(path.join(process.cwd(), 'src/components/BrandsThatLead.tsx'), 'utf8');
            const productLayout = fs.readFileSync(path.join(process.cwd(), 'src/app/product/[slug]/layout.tsx'), 'utf8');

            assert.ok(cartPage.includes('freeShipping: targetFreeShipping'));
            assert.ok(cartPage.includes('useState(999)'));
            assert.equal(checkoutPage.includes('.co-checkout-items { display: none !important; }'), false);
            assert.ok(visibleChange.includes('item.productId || item.id'));
            assert.ok(carousel.indexOf('useEffect(') < carousel.indexOf('if (!products || products.length === 0) return null;'));
            assert.ok(brandsThatLead.indexOf('useEffect(') < brandsThatLead.indexOf('if (!brands || brands.length === 0)'));
            assert.ok(productLayout.includes(".replace(/</g, '\\\\u003c')"));
        });
    });
});
