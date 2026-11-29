import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    resolveCheckoutItems,
    computeRemainingCartItems,
    sanitizeCheckoutItem,
    type CheckoutSessionItem,
    type CheckoutSessionPayload,
} from '../src/lib/checkoutSession.ts';

describe('Individual Item Checkout Isolation & Cart Preservation', () => {
    const cartItemA: CheckoutSessionItem = {
        id: 'prod_a',
        slug: 'rice-water-cleanser',
        name: 'Rice Water Cleanser',
        image: '/a.jpg',
        price: 900,
        quantity: 2,
        stockQuantity: 10,
    };

    const cartItemB50: CheckoutSessionItem = {
        id: 'prod_b',
        slug: 'centella-oil',
        name: 'Centella Oil',
        image: '/b.jpg',
        price: 1200,
        size: '50ml',
        quantity: 1,
        stockQuantity: 5,
    };

    const cartItemB100: CheckoutSessionItem = {
        id: 'prod_b',
        slug: 'centella-oil',
        name: 'Centella Oil',
        image: '/b.jpg',
        price: 1800,
        size: '100ml',
        quantity: 1,
        stockQuantity: 5,
    };

    const buyNowProduct: CheckoutSessionItem = {
        id: 'prod_c',
        slug: 'sunscreen-gel',
        name: 'Sunscreen Gel',
        image: '/c.jpg',
        price: 1500,
        quantity: 1,
        stockQuantity: 8,
    };

    it('resolveCheckoutItems in buy_now mode returns ONLY the single Buy Now item when cart has multiple items', () => {
        const session: CheckoutSessionPayload = {
            mode: 'buy_now',
            items: [buyNowProduct],
            returnHref: '/product/sunscreen-gel',
            createdAt: Date.now(),
        };

        const resolved = resolveCheckoutItems({
            modeParam: 'buy_now',
            cartItems: [cartItemA, cartItemB50, cartItemB100],
            session,
        });

        assert.equal(resolved.mode, 'buy_now');
        assert.equal(resolved.items.length, 1);
        assert.equal(resolved.items[0].id, 'prod_c');
        assert.deepEqual(resolved.selectedCartKeys, []);
        assert.equal(resolved.returnHref, '/product/sunscreen-gel');
    });

    it('resolveCheckoutItems in selected mode returns ONLY selected cart item(s) including variant distinction', () => {
        const session: CheckoutSessionPayload = {
            mode: 'cart_selected',
            items: [cartItemB100],
            selectedCartKeys: ['prod_b-100ml'],
            returnHref: '/cart',
            createdAt: Date.now(),
        };

        const resolved = resolveCheckoutItems({
            modeParam: 'selected',
            cartItems: [cartItemA, cartItemB50, cartItemB100],
            session,
        });

        assert.equal(resolved.mode, 'cart_selected');
        assert.equal(resolved.items.length, 1);
        assert.equal(resolved.items[0].id, 'prod_b');
        assert.equal(resolved.items[0].size, '100ml');
        assert.deepEqual(resolved.selectedCartKeys, ['prod_b-100ml']);
        assert.equal(resolved.returnHref, '/cart');
    });

    it('resolveCheckoutItems in default cart mode returns all cart items and ignores stale session payloads', () => {
        const staleSession: CheckoutSessionPayload = {
            mode: 'buy_now',
            items: [buyNowProduct],
            returnHref: '/product/sunscreen-gel',
            createdAt: Date.now(),
        };

        const resolved = resolveCheckoutItems({
            modeParam: null,
            cartItems: [cartItemA, cartItemB50],
            session: staleSession,
        });

        assert.equal(resolved.mode, 'cart');
        assert.equal(resolved.items.length, 2);
        assert.deepEqual(resolved.selectedCartKeys, ['prod_a', 'prod_b-50ml']);
    });

    it('computeRemainingCartItems keeps full cart after buy_now and removes ONLY purchased keys after selected checkout', () => {
        const fullCart = [cartItemA, cartItemB50, cartItemB100];

        const afterBuyNow = computeRemainingCartItems(fullCart, 'buy_now', ['prod_a']);
        assert.equal(afterBuyNow.length, 3, 'buy_now must not remove any items from existing cart');

        const afterSelected = computeRemainingCartItems(fullCart, 'cart_selected', ['prod_b-100ml']);
        assert.equal(afterSelected.length, 2);
        assert.ok(afterSelected.some((i) => i.id === 'prod_a'));
        assert.ok(afterSelected.some((i) => i.id === 'prod_b' && i.size === '50ml'));
        assert.ok(!afterSelected.some((i) => i.id === 'prod_b' && i.size === '100ml'));

        const afterFullCart = computeRemainingCartItems(fullCart, 'cart', ['prod_a', 'prod_b-50ml', 'prod_b-100ml']);
        assert.equal(afterFullCart.length, 0);
    });

    it('sanitizeCheckoutItem normalizes "Default" size and clamps quantity', () => {
        const sanitized = sanitizeCheckoutItem({
            id: 'prod_x',
            slug: 'prod-x',
            name: 'Test',
            image: '/x.jpg',
            price: 499.2,
            size: 'Default',
            quantity: 99,
            stockQuantity: 4,
        });

        assert.equal(sanitized.size, undefined);
        assert.equal(sanitized.price, 500);
        assert.equal(sanitized.quantity, 4);
    });

    it('verifies Product page, Cart page, Checkout page, and Checkout Success page wiring', () => {
        const productContent = fs.readFileSync(path.join(process.cwd(), 'src/app/product/[slug]/page.tsx'), 'utf8');
        assert.ok(productContent.includes('saveBuyNowSession('), 'Product Buy Now must save an isolated Buy Now session');
        assert.ok(productContent.includes("router.push('/checkout?mode=buy_now')"), 'Product Buy Now must navigate with ?mode=buy_now');

        const cartContent = fs.readFileSync(path.join(process.cwd(), 'src/app/cart/page.tsx'), 'utf8');
        assert.ok(cartContent.includes('saveSelectedCartSession('), 'Cart page must save selected items session');
        assert.ok(cartContent.includes('/checkout?mode=selected'), 'Cart page must route partial selection to /checkout?mode=selected');
        assert.ok(cartContent.includes('Checkout Only'), 'Cart page must expose 1-click single-item Checkout Only button');

        const checkoutContent = fs.readFileSync(path.join(process.cwd(), 'src/app/checkout/page.tsx'), 'utf8');
        assert.ok(checkoutContent.includes('resolveCheckoutItems('), 'Checkout page must resolve scoped checkout items');
        assert.ok(checkoutContent.includes('removeItemsFromCart(selectedCartKeys)'), 'Checkout COD completion must remove only purchased cart items');
        assert.ok(checkoutContent.includes('savePostPaymentCleanup('), 'Checkout online init must persist post-payment cleanup scope');
        assert.ok(checkoutContent.includes('<Suspense fallback={<CheckoutPageSkeleton />}>'), 'CheckoutPage must wrap useSearchParams in Suspense');

        const successContent = fs.readFileSync(path.join(process.cwd(), 'src/app/checkout/success/page.tsx'), 'utf8');
        assert.ok(successContent.includes('consumePostPaymentCleanup()'), 'Success page must consume scoped post-payment cleanup');
        assert.ok(successContent.includes('removeItemsFromCart(cleanup.purchasedCartKeys)'), 'Success page must remove only purchased items for selected checkouts');
    });
});
