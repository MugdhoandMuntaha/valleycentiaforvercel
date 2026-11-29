import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Stock Management & Variant Inventory Control', () => {

    describe('Variant Size Matching & Resolution', () => {
        const mockSizes = [
            {
                _id: '507f1f77bcf86cd799439011',
                label: '',
                ml: '50 ml',
                price: 1200,
                stockQuantity: 10,
            },
            {
                _id: '507f1f77bcf86cd799439012',
                label: 'Large',
                ml: '100 ml',
                price: 2000,
                stockQuantity: 25,
            },
            {
                _id: '507f1f77bcf86cd799439013',
                label: 'Travel Size',
                ml: '',
                price: 600,
                stockQuantity: 0,
            },
        ];

        function matchVariant(requested: { sizeId?: string; sizeLabel?: string }) {
            const reqId = requested.sizeId ? String(requested.sizeId).trim() : null;
            const reqLabel = requested.sizeLabel ? requested.sizeLabel.trim().toLowerCase() : null;

            return mockSizes.find(s => {
                if (reqId && String(s._id) === reqId) return true;
                if (!reqLabel) return false;

                const sLabel = (s.label || '').trim().toLowerCase();
                const sMl = (s.ml || '').trim().toLowerCase();
                const sFull = `${sLabel} ${sMl}`.trim().toLowerCase();

                return (
                    (sLabel && sLabel === reqLabel) ||
                    (sMl && sMl === reqLabel) ||
                    (sFull && sFull === reqLabel)
                );
            });
        }

        it('matches variant by exact ObjectId', () => {
            const matched = matchVariant({ sizeId: '507f1f77bcf86cd799439011' });
            assert.ok(matched);
            assert.equal(matched._id, '507f1f77bcf86cd799439011');
            assert.equal(matched.stockQuantity, 10);
        });

        it('matches variant with empty label by mlValue ("50 ml")', () => {
            const matched = matchVariant({ sizeLabel: '50 ml' });
            assert.ok(matched);
            assert.equal(matched._id, '507f1f77bcf86cd799439011');
            assert.equal(matched.stockQuantity, 10);
        });

        it('matches variant by label name ("Large")', () => {
            const matched = matchVariant({ sizeLabel: 'Large' });
            assert.ok(matched);
            assert.equal(matched._id, '507f1f77bcf86cd799439012');
            assert.equal(matched.stockQuantity, 25);
        });

        it('matches variant by composite label ("Large 100 ml")', () => {
            const matched = matchVariant({ sizeLabel: 'Large 100 ml' });
            assert.ok(matched);
            assert.equal(matched._id, '507f1f77bcf86cd799439012');
        });

        it('returns undefined when variant cannot be resolved', () => {
            const matched = matchVariant({ sizeLabel: 'Non-existent size' });
            assert.equal(matched, undefined);
        });
    });

    describe('Atomic Conditional Stock Decrement & Insufficient Stock Prevention', () => {
        interface MockProduct {
            _id: string;
            stockQuantity: number;
            inStock: boolean;
            sizes: { _id: string; label: string; stockQuantity: number }[];
        }

        function createMockDb(): MockProduct[] {
            return [
                {
                    _id: 'prod-1',
                    stockQuantity: 15,
                    inStock: true,
                    sizes: [
                        { _id: 'size-10', label: 'Small', stockQuantity: 5 },
                        { _id: 'size-20', label: 'Medium', stockQuantity: 10 },
                    ],
                },
                {
                    _id: 'prod-2',
                    stockQuantity: 1,
                    inStock: true,
                    sizes: [
                        { _id: 'size-30', label: 'Only1Left', stockQuantity: 1 },
                    ],
                },
            ];
        }

        function atomicUpdateStock(
            db: MockProduct[],
            items: { productId: string; sizeId?: string; quantity: number }[]
        ) {
            const decremented: { productId: string; sizeId?: string; quantity: number }[] = [];

            try {
                for (const item of items) {
                    const product = db.find(p => p._id === item.productId);
                    if (!product) throw new Error('Product not found');

                    if (item.sizeId) {
                        const variant = product.sizes.find(s => s._id === item.sizeId);
                        if (!variant || variant.stockQuantity < item.quantity) {
                            throw new Error(`Insufficient stock for item "${item.productId}" variant "${item.sizeId}"`);
                        }
                        // Conditional atomic decrement ($gte guard)
                        variant.stockQuantity -= item.quantity;
                        product.stockQuantity -= item.quantity;
                        if (product.stockQuantity <= 0) product.inStock = false;
                        decremented.push(item);
                    } else {
                        if (product.stockQuantity < item.quantity) {
                            throw new Error(`Insufficient stock for item "${item.productId}"`);
                        }
                        product.stockQuantity -= item.quantity;
                        if (product.stockQuantity <= 0) product.inStock = false;
                        decremented.push(item);
                    }
                }
            } catch (err) {
                // Rollback partially decremented items
                for (const prev of decremented) {
                    const p = db.find(prod => prod._id === prev.productId);
                    if (p) {
                        if (prev.sizeId) {
                            const v = p.sizes.find(s => s._id === prev.sizeId);
                            if (v) v.stockQuantity += prev.quantity;
                        }
                        p.stockQuantity += prev.quantity;
                        p.inStock = true;
                    }
                }
                throw err;
            }
        }

        it('successfully decrements variant stock and total stock on checkout', () => {
            const db = createMockDb();
            atomicUpdateStock(db, [{ productId: 'prod-1', sizeId: 'size-10', quantity: 2 }]);

            const prod = db.find(p => p._id === 'prod-1')!;
            const size = prod.sizes.find(s => s._id === 'size-10')!;

            assert.equal(size.stockQuantity, 3);
            assert.equal(prod.stockQuantity, 13);
            assert.equal(prod.inStock, true);
        });

        it('prevents overselling when requested quantity exceeds variant stock', () => {
            const db = createMockDb();
            assert.throws(
                () => atomicUpdateStock(db, [{ productId: 'prod-1', sizeId: 'size-10', quantity: 6 }]),
                /Insufficient stock/
            );

            // Verify nothing was changed
            const prod = db.find(p => p._id === 'prod-1')!;
            assert.equal(prod.sizes[0].stockQuantity, 5);
            assert.equal(prod.stockQuantity, 15);
        });

        it('rolls back previously decremented items when a later item in multi-item order fails', () => {
            const db = createMockDb();
            assert.throws(
                () =>
                    atomicUpdateStock(db, [
                        { productId: 'prod-1', sizeId: 'size-10', quantity: 2 }, // valid (5 -> 3)
                        { productId: 'prod-2', sizeId: 'size-30', quantity: 5 }, // invalid (only 1 available!)
                    ]),
                /Insufficient stock/
            );

            // Item 1 must be cleanly rolled back to 5
            const prod1 = db.find(p => p._id === 'prod-1')!;
            assert.equal(prod1.sizes[0].stockQuantity, 5);
            assert.equal(prod1.stockQuantity, 15);

            // Item 2 untouched
            const prod2 = db.find(p => p._id === 'prod-2')!;
            assert.equal(prod2.sizes[0].stockQuantity, 1);
            assert.equal(prod2.stockQuantity, 1);
        });

        it('handles race conditions: only one order succeeds when stock is 1', async () => {
            const db = createMockDb();
            let successCount = 0;
            let failCount = 0;

            const placeOrder = async () => {
                try {
                    atomicUpdateStock(db, [{ productId: 'prod-2', sizeId: 'size-30', quantity: 1 }]);
                    successCount++;
                } catch {
                    failCount++;
                }
            };

            await Promise.all([placeOrder(), placeOrder()]);

            assert.equal(successCount, 1);
            assert.equal(failCount, 1);

            const prod2 = db.find(p => p._id === 'prod-2')!;
            assert.equal(prod2.sizes[0].stockQuantity, 0);
            assert.equal(prod2.stockQuantity, 0);
            assert.equal(prod2.inStock, false);
        });
    });

    describe('Order State Machine & Stock Idempotency Guards', () => {
        interface MockOrder {
            _id: string;
            status: string;
            stockDeducted: boolean;
            stockRestored: boolean;
            orderItems: { productId: string; sizeId?: string; quantity: number }[];
        }

        let mockInventory = 10;
        let movements: Array<{ orderId: string; change: number; reason: string }> = [];

        function processOrderCancellation(order: MockOrder) {
            if (order.stockDeducted && !order.stockRestored) {
                // Restore stock
                for (const item of order.orderItems) {
                    mockInventory += item.quantity;
                    movements.push({
                        orderId: order._id,
                        change: item.quantity,
                        reason: 'order_cancelled',
                    });
                }
                order.stockRestored = true;
            }
        }

        it('restores stock on first cancellation and guards against duplicate restorations', () => {
            mockInventory = 8;
            movements = [];

            const order: MockOrder = {
                _id: 'ord-1001',
                status: 'pending',
                stockDeducted: true,
                stockRestored: false,
                orderItems: [{ productId: 'prod-1', quantity: 2 }],
            };

            // First cancellation: succeeds and restores 2 units
            processOrderCancellation(order);
            assert.equal(order.stockRestored, true);
            assert.equal(mockInventory, 10);
            assert.equal(movements.length, 1);
            assert.equal(movements[0].change, 2);

            // Second cancellation attempt (retry / webhook replay): skips restoration
            processOrderCancellation(order);
            assert.equal(mockInventory, 10, 'Stock must not be restored twice!');
            assert.equal(movements.length, 1);
        });

        it('does not restore stock if stock was never deducted (e.g. failed payment prior to deduction)', () => {
            mockInventory = 10;
            movements = [];

            const order: MockOrder = {
                _id: 'ord-1002',
                status: 'pending',
                stockDeducted: false,
                stockRestored: false,
                orderItems: [{ productId: 'prod-1', quantity: 2 }],
            };

            processOrderCancellation(order);
            assert.equal(order.stockRestored, false);
            assert.equal(mockInventory, 10);
            assert.equal(movements.length, 0);
        });
    });

    describe('Total Stock Calculation on Product Cards', () => {
        it('calculates total stock as sum of active variant stocks', () => {
            const product = {
                title: 'Rice Water Cleanser',
                stockQuantity: 0, // stale product-level stock
                sizes: [
                    { label: '50ml', stockQuantity: 10, price: 1200 },
                    { label: '100ml', stockQuantity: 25, price: 2000 },
                    { label: '200ml', stockQuantity: 0, price: 3500 },
                ],
            };

            const computedTotalStock = (product.sizes && product.sizes.length > 0)
                ? product.sizes.reduce((sum, s) => sum + (s.stockQuantity || 0), 0)
                : product.stockQuantity;

            assert.equal(computedTotalStock, 35);
        });

        it('marks inStock as false when all variant stocks are 0', () => {
            const product = {
                title: 'Out of Stock Serum',
                sizes: [
                    { label: '30ml', stockQuantity: 0, price: 1500 },
                    { label: '50ml', stockQuantity: 0, price: 2200 },
                ],
            };

            const computedTotalStock = product.sizes.reduce((sum, s) => sum + (s.stockQuantity || 0), 0);
            const inStock = computedTotalStock > 0;

            assert.equal(computedTotalStock, 0);
            assert.equal(inStock, false);
        });
    });

    describe('Storefront PDP Variant Clamping Logic', () => {
        it('clamps quantity when user switches from higher stock size to lower stock size', () => {
            let currentQty = 8;
            const targetVariantStock = 3;

            // Clamping formula used in PDP
            if (targetVariantStock > 0 && currentQty > targetVariantStock) {
                currentQty = Math.max(1, targetVariantStock);
            }

            assert.equal(currentQty, 3);
        });

        it('maintains valid quantity when target variant has sufficient stock', () => {
            let currentQty = 2;
            const targetVariantStock = 20;

            if (targetVariantStock > 0 && currentQty > targetVariantStock) {
                currentQty = Math.max(1, targetVariantStock);
            }

            assert.equal(currentQty, 2);
        });
    });
});

