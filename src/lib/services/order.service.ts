import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import Order from '@/lib/models/Order';
import CartItem from '@/lib/models/CartItem';
import Coupon from '@/lib/models/Coupon';
import User from '@/lib/models/User';
import { normalizePhoneNumber } from '@/lib/phone';
import { updateStockForOrder, restoreStockForOrder } from '@/lib/db/stock.service';
import { validateAndCalculateOrder, IncomingOrderItem, VerifiedOrderCalculation } from '@/lib/orderValidation';
import { buildSelectiveCartDeletePlan, isValidSslCommerzValidationResponse } from '@/lib/paymentUtils';
import { jobQueue } from '@/lib/queue/jobQueue';
import { VALID_ORDER_TRANSITIONS } from '@/lib/constants/orderTransitions';
import { GuestService } from '@/lib/services/guest.service';
import { awardDeliveredOrderPoints, reverseOrderPoints } from '@/lib/db/rewards.queries';
import { evaluateCheckoutGuard } from '@/lib/orderGuardCheck';
export { VALID_ORDER_TRANSITIONS };

export interface UpdateOrderStatusParams {
    orderIdOrNumber: string;
    newStatus: string;
    note?: string | null;
    changedBy?: string | null;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
}

export interface UpdateOrderStatusResult {
    success: boolean;
    orderNumber?: string;
    previousStatus?: string;
    currentStatus?: string;
    error?: string;
}

export interface DeliveryAddress {
    full_name: string;
    phone: string;
    address_line_1: string;
    address_line_2?: string | null;
    city: string;
    state: string;
    postal_code: string;
    country?: string;
}

export interface CreateOrderParams {
    userId?: string | null;
    email?: string | null;
    items: IncomingOrderItem[];
    address: DeliveryAddress;
    shipping?: number;
    couponCode?: string | null;
    checkoutMode?: 'cart' | 'selected' | 'buy_now';
    idempotencyKey?: string | null;
    ip?: string | null;
    userAgent?: string | null;
}

export interface OrderResult {
    success: boolean;
    orderNumber: string;
    orderId: string | mongoose.Types.ObjectId;
    items: Array<{
        name: string;
        quantity: number;
        price: number;
        size?: string;
    }>;
    address: DeliveryAddress;
    subtotal: number;
    discountAmount?: number;
    shipping: number;
    tax: number;
    total: number;
    isDuplicate?: boolean;
}

export interface InitiatePaymentParams extends CreateOrderParams {
    baseUrl?: string;
}

export interface InitiatePaymentResult {
    success: boolean;
    orderNumber: string;
    orderId: string | mongoose.Types.ObjectId;
    transactionId: string;
    gatewayUrl?: string | null;
    sessionKey?: string | null;
    isDuplicate?: boolean;
    error?: string;
}

export interface ConfirmPaymentParams {
    tran_id: string;
    val_id?: string | null;
    status: string;
    verifiedByReconciliation?: boolean;
}

export interface ConfirmPaymentResult {
    success: boolean;
    orderNumber?: string;
    isDuplicate?: boolean;
    error?: string;
}

function generateOrderNumber(): string {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const random6 = Math.floor(100000 + Math.random() * 900000);
    return `VC-${day}${month}-${random6}`;
}

/**
 * Domain Service: Order & Checkout Management
 * 
 * Implements core business logic:
 * - Idempotent order placement & payment callbacks
 * - Canonical server-side price re-validation
 * - Atomic inventory decrement
 * - Decoupled asynchronous post-processing (audit logs, stock sync, notifications)
 */
export class OrderService {
    /**
     * Process a Cash on Delivery (COD) order idempotently
     */
    static async createCodOrder(params: CreateOrderParams): Promise<OrderResult> {
        await connectToDatabase();

        const isGuest = !params.userId || params.userId === 'guest';
        const idempotencyKey = params.idempotencyKey || null;

        // 1. Idempotency Check: prevent duplicate orders on retry or double-submission
        if (idempotencyKey) {
            const existingOrder = await Order.findOne({ idempotencyKey }).lean();
            if (existingOrder) {
                return {
                    success: true,
                    orderNumber: existingOrder.orderNumber,
                    orderId: String(existingOrder._id),
                    items: (existingOrder.orderItems || []).map(i => ({
                        name: i.productName,
                        quantity: i.quantity,
                        price: i.unitPrice,
                        size: i.sizeLabel || undefined,
                    })),
                    address: {
                        full_name: existingOrder.shippingName || '',
                        phone: existingOrder.shippingPhone || '',
                        address_line_1: existingOrder.shippingAddressLine1 || '',
                        address_line_2: existingOrder.shippingAddressLine2,
                        city: existingOrder.shippingCity || '',
                        state: existingOrder.shippingState || '',
                        postal_code: existingOrder.shippingPostalCode || '',
                        country: existingOrder.shippingCountry || 'Bangladesh',
                    },
                    subtotal: existingOrder.subtotal,
                    discountAmount: existingOrder.discountAmount || 0,
                    shipping: existingOrder.shippingCost,
                    tax: existingOrder.tax,
                    total: existingOrder.total,
                    isDuplicate: true,
                };
            }
        }

        // 1b. Cross-App Order Guard & Account Suspension Enforcement
        const guard = await evaluateCheckoutGuard({
            userId: isGuest ? null : params.userId,
            phone: params.address?.phone || null,
            ip: params.ip || null,
        });
        if (!guard.allowed) {
            throw new Error(`403: ${guard.reason || 'Account or phone number is restricted from placing orders.'}`);
        }
        const initialStatus = guard.action === 'hold' ? 'on_hold' : 'pending';
        const initialNote = guard.action === 'hold'
            ? `COD order placed under hold (${guard.reason || 'OMS Order Guard'})`
            : 'COD order placed — awaiting staff confirmation';

        // 2. Server-side price, coupon & canonical shipping re-validation
        const checkoutMode = params.checkoutMode || 'cart';
        const calculation: VerifiedOrderCalculation = await validateAndCalculateOrder(
            params.items,
            params.couponCode || null,
            {
                shippingCity: params.address?.city || null,
                userId: isGuest ? null : params.userId,
                guestPhone: params.address?.phone || null,
                guestEmail: params.email || null,
            }
        );

        const orderNumber = generateOrderNumber();

        // 3. Persist Order with stockDeducted: false until atomic stock deduction succeeds
        const order = await Order.create({
            userId: isGuest ? null : params.userId,
            orderNumber,
            idempotencyKey,
            checkoutMode,
            shippingName: params.address.full_name,
            shippingPhone: params.address.phone,
            shippingAddressLine1: params.address.address_line_1,
            shippingAddressLine2: params.address.address_line_2 || null,
            shippingCity: params.address.city,
            shippingState: params.address.state,
            shippingPostalCode: params.address.postal_code,
            shippingCountry: params.address.country || 'Bangladesh',
            subtotal: calculation.subtotal,
            discountAmount: calculation.discountAmount,
            shippingCost: calculation.shippingCost,
            tax: calculation.tax,
            total: calculation.total,
            couponId: calculation.couponId,
            couponCode: calculation.couponCode,
            currency: 'BDT',
            status: initialStatus,
            paymentStatus: 'pending',
            paymentMethod: 'cod',
            stockDeducted: false,
            stockRestored: false,
            fraudMeta: {
                ip: params.ip || null,
                guardAction: guard.action,
                reasons: guard.reason ? [guard.reason] : [],
            },
            orderItems: calculation.orderItems,
            statusHistory: [{ status: initialStatus, note: initialNote }],
        });

        if (!order) {
            throw new Error('Failed to create order in database');
        }

        // 4. Deduct stock atomically FIRST before marking stockDeducted: true
        try {
            await updateStockForOrder(calculation.orderItems, {
                orderId: order._id,
                reference: order.orderNumber,
            });
            await Order.updateOne({ _id: order._id }, { $set: { stockDeducted: true } });
        } catch (stockErr) {
            await Order.deleteOne({ _id: order._id }).catch(async () => {
                await Order.updateOne(
                    { _id: order._id },
                    {
                        $set: {
                            status: 'failed',
                            stockDeducted: false,
                            cancellationReason: 'Stock deduction failed',
                            idempotencyKey: null,
                        },
                    }
                ).catch(() => {});
            });
            throw stockErr;
        }

        // Upsert guest record for guest orders
        if (isGuest && params.address?.phone) {
            try {
                await GuestService.upsertGuest({
                    phone: params.address.phone,
                    name: params.address.full_name,
                    email: params.email || null,
                    address: {
                        fullName: params.address.full_name,
                        phone: params.address.phone,
                        addressLine1: params.address.address_line_1,
                        addressLine2: params.address.address_line_2,
                        city: params.address.city,
                        state: params.address.state,
                        postalCode: params.address.postal_code,
                        country: params.address.country,
                    },
                    orderId: order._id,
                    orderTotal: calculation.total,
                    ip: params.ip,
                    userAgent: params.userAgent,
                });
            } catch (guestErr) {
                console.warn('[GuestService] Failed to upsert guest on COD order:', guestErr);
            }
        }

        if (calculation.couponId) {
            await Coupon.updateOne(
                {
                    _id: calculation.couponId,
                    $or: [
                        { usageLimit: null },
                        { usageLimit: { $exists: false } },
                        { $expr: { $lt: ['$usageCount', '$usageLimit'] } },
                    ],
                },
                { $inc: { usageCount: 1 } }
            ).catch(() => {});
        }

        // 5. Selectively clear user database cart based on checkoutMode and safely backfill missing phone/name
        if (!isGuest && params.userId) {
            const cartPlan = buildSelectiveCartDeletePlan({
                userId: params.userId,
                checkoutMode,
                orderItems: calculation.orderItems,
            });
            if (cartPlan.action !== 'skip' && cartPlan.filter) {
                await CartItem.deleteMany(cartPlan.filter);
            }

            const normPhone = params.address?.phone ? normalizePhoneNumber(params.address.phone) : null;
            const existingUser = await User.findOne({ clerkId: params.userId }).select('phone fullName').lean();
            if (existingUser) {
                const profileBackfill: Record<string, unknown> = { lastLoginAt: new Date() };
                if (!existingUser.phone && normPhone) profileBackfill.phone = normPhone;
                if (!existingUser.fullName && params.address?.full_name) profileBackfill.fullName = params.address.full_name;
                await User.updateOne({ clerkId: params.userId }, { $set: profileBackfill }).catch(() => {});
            }
        }

        // 6. Enqueue asynchronous background jobs (non-blocking)
        jobQueue.enqueue('AUDIT_LOG', {
            tableName: 'orders',
            recordId: String(order._id),
            action: 'INSERT',
            newData: { orderNumber, total: calculation.total, method: 'cod' },
            performedBy: !isGuest ? params.userId : null,
        });

        jobQueue.enqueue('INVENTORY_SYNC', {
            productIds: calculation.orderItems.map(i => i.productId),
        });

        jobQueue.enqueue('ORDER_NOTIFICATION', {
            orderNumber,
            orderId: String(order._id),
            customerEmail: params.email || null,
            customerPhone: params.address.phone,
            total: calculation.total,
            paymentMethod: 'Cash on Delivery',
        });

        return {
            success: true,
            orderNumber,
            orderId: order._id,
            items: calculation.orderItems.map(i => ({
                name: i.productName,
                quantity: i.quantity,
                price: i.unitPrice,
                size: i.sizeLabel || undefined,
            })),
            address: params.address,
            subtotal: calculation.subtotal,
            discountAmount: calculation.discountAmount,
            shipping: calculation.shippingCost,
            tax: calculation.tax,
            total: calculation.total,
        };
    }

    /**
     * Initiate an Online Gateway Payment order idempotently
     */
    static async initiateOnlinePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
        await connectToDatabase();

        const isGuest = !params.userId || params.userId === 'guest';
        const idempotencyKey = params.idempotencyKey || null;

        // 1. Idempotency Check (ignore previously failed gateway-init orders)
        if (idempotencyKey) {
            const existingOrder = await Order.findOne({ idempotencyKey, status: { $ne: 'failed' } }).lean();
            if (existingOrder && existingOrder.gatewayUrl) {
                return {
                    success: true,
                    orderNumber: existingOrder.orderNumber,
                    orderId: String(existingOrder._id),
                    transactionId: existingOrder.transactionId || '',
                    gatewayUrl: existingOrder.gatewayUrl,
                    sessionKey: existingOrder.sslSessionKey || undefined,
                    isDuplicate: true,
                };
            }
        }

        // 1b. Cross-App Order Guard & Account Suspension Enforcement
        const guard = await evaluateCheckoutGuard({
            userId: isGuest ? null : params.userId,
            phone: params.address?.phone || null,
            ip: params.ip || null,
        });
        if (!guard.allowed) {
            throw new Error(`403: ${guard.reason || 'Account or phone number is restricted from placing orders.'}`);
        }
        const initialStatus = guard.action === 'hold' ? 'on_hold' : 'pending';
        const initialNote = guard.action === 'hold'
            ? `Online payment initiated under hold (${guard.reason || 'OMS Order Guard'})`
            : 'Online payment initiated';

        // 2. Server-side canonical price, coupon & shipping re-validation
        const checkoutMode = params.checkoutMode || 'cart';
        const calculation = await validateAndCalculateOrder(
            params.items,
            params.couponCode || null,
            {
                shippingCity: params.address?.city || null,
                userId: isGuest ? null : params.userId,
                guestPhone: params.address?.phone || null,
                guestEmail: params.email || null,
            }
        );

        const orderNumber = generateOrderNumber();
        const tran_id = `TXN_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

        // 3. Create Pending Order
        const order = await Order.create({
            userId: isGuest ? null : params.userId,
            orderNumber,
            idempotencyKey,
            checkoutMode,
            shippingName: params.address.full_name,
            shippingPhone: params.address.phone,
            shippingAddressLine1: params.address.address_line_1,
            shippingAddressLine2: params.address.address_line_2 || null,
            shippingCity: params.address.city,
            shippingState: params.address.state,
            shippingPostalCode: params.address.postal_code,
            shippingCountry: params.address.country || 'Bangladesh',
            subtotal: calculation.subtotal,
            discountAmount: calculation.discountAmount,
            shippingCost: calculation.shippingCost,
            tax: calculation.tax,
            total: calculation.total,
            couponId: calculation.couponId,
            couponCode: calculation.couponCode,
            currency: 'BDT',
            status: initialStatus,
            paymentStatus: 'pending',
            paymentMethod: 'credit_card',
            transactionId: tran_id,
            fraudMeta: {
                ip: params.ip || null,
                guardAction: guard.action,
                reasons: guard.reason ? [guard.reason] : [],
            },
            orderItems: calculation.orderItems,
            statusHistory: [{ status: initialStatus, note: initialNote }],
        });

        if (!order) {
            throw new Error('Failed to create order');
        }

        // Upsert guest record for guest orders
        if (isGuest && params.address?.phone) {
            try {
                await GuestService.upsertGuest({
                    phone: params.address.phone,
                    name: params.address.full_name,
                    email: params.email || null,
                    address: {
                        fullName: params.address.full_name,
                        phone: params.address.phone,
                        addressLine1: params.address.address_line_1,
                        addressLine2: params.address.address_line_2,
                        city: params.address.city,
                        state: params.address.state,
                        postalCode: params.address.postal_code,
                        country: params.address.country,
                    },
                    orderId: order._id,
                    orderTotal: calculation.total,
                    ip: params.ip,
                    userAgent: params.userAgent,
                });
            } catch (guestErr) {
                console.warn('[GuestService] Failed to upsert guest on online order:', guestErr);
            }
        }

        // 4. Initiate SSLCommerz Session
        const store_id = process.env.SSLCOMMERZ_STORE_ID || '';
        const store_passwd = process.env.SSLCOMMERZ_STORE_PASSWORD || '';
        const is_sandbox = process.env.SSLCOMMERZ_IS_SANDBOX === 'true';
        const base_url = params.baseUrl || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

        const SSLCOMMERZ_API = is_sandbox
            ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
            : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';

        const sslParams = new URLSearchParams({
            store_id,
            store_passwd,
            total_amount: String(calculation.total),
            currency: 'BDT',
            tran_id,
            success_url: `${base_url}/api/payment/success`,
            fail_url: `${base_url}/api/payment/fail`,
            cancel_url: `${base_url}/api/payment/cancel`,
            ipn_url: `${base_url}/api/payment/success`,
            shipping_method: 'Courier',
            product_name: calculation.orderItems.map(i => i.productName).join(', ').substring(0, 200),
            product_category: 'Beauty & Personal Care',
            product_profile: 'physical-goods',
            cus_name: params.address.full_name,
            cus_email: params.email || 'customer@valleycentia.com',
            cus_add1: params.address.address_line_1,
            cus_add2: params.address.address_line_2 || '',
            cus_city: params.address.city,
            cus_state: params.address.state,
            cus_postcode: params.address.postal_code,
            cus_country: params.address.country || 'Bangladesh',
            cus_phone: params.address.phone,
            ship_name: params.address.full_name,
            ship_add1: params.address.address_line_1,
            ship_city: params.address.city,
            ship_state: params.address.state,
            ship_postcode: params.address.postal_code,
            ship_country: params.address.country || 'Bangladesh',
        });

        let gatewayUrl: string | null = null;
        let sessionKey: string | null = null;
        let gatewayError: string | null = null;

        if (store_id && store_passwd) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 15_000);
            try {
                const sslRes = await fetch(SSLCOMMERZ_API, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: sslParams.toString(),
                    signal: controller.signal,
                });

                const sslData = await sslRes.json();
                if (sslData?.GatewayPageURL) {
                    gatewayUrl = sslData.GatewayPageURL;
                    sessionKey = sslData.sessionkey;
                    await Order.updateOne({ _id: order._id }, { $set: { sslSessionKey: sessionKey, gatewayUrl } });
                } else {
                    console.error('[OrderService:GATEWAY_FAIL]', sslData);
                    gatewayError = sslData?.failedreason || 'Payment gateway initialization failed';
                }
            } catch (gatewayErr) {
                console.error('[OrderService:GATEWAY_ERROR]', gatewayErr);
                gatewayError = gatewayErr instanceof Error ? gatewayErr.message : 'Gateway communication error';
            } finally {
                clearTimeout(timer);
            }
        } else {
            gatewayError = 'Payment gateway credentials are not configured';
        }

        if (!isGuest && params.userId) {
            const normPhone = params.address?.phone ? normalizePhoneNumber(params.address.phone) : null;
            const existingUser = await User.findOne({ clerkId: params.userId }).select('phone fullName').lean();
            if (existingUser) {
                const profileBackfill: Record<string, unknown> = { lastLoginAt: new Date() };
                if (!existingUser.phone && normPhone) profileBackfill.phone = normPhone;
                if (!existingUser.fullName && params.address?.full_name) profileBackfill.fullName = params.address.full_name;
                await User.updateOne({ clerkId: params.userId }, { $set: profileBackfill }).catch(() => {});
            }
        }

        jobQueue.enqueue('AUDIT_LOG', {
            tableName: 'orders',
            recordId: String(order._id),
            action: 'INSERT',
            newData: { orderNumber, total: calculation.total, tran_id },
            performedBy: !isGuest ? params.userId : null,
        });

        if (!gatewayUrl) {
            await Order.updateOne(
                { _id: order._id },
                {
                    $set: {
                        status: 'failed',
                        paymentStatus: 'failed',
                        idempotencyKey: null,
                    },
                    $push: {
                        statusHistory: {
                            status: 'failed',
                            note: gatewayError || 'Payment gateway initialization failed',
                        },
                    },
                }
            ).catch(() => {});

            return {
                success: false,
                orderNumber,
                orderId: order._id,
                transactionId: tran_id,
                error: gatewayError || 'Payment gateway error',
            };
        }

        return {
            success: true,
            orderNumber,
            orderId: order._id,
            transactionId: tran_id,
            gatewayUrl,
            sessionKey,
        };
    }

    /**
     * Confirm an online payment callback/webhook idempotently
     */
    static async confirmOnlinePayment(params: ConfirmPaymentParams): Promise<ConfirmPaymentResult> {
        await connectToDatabase();

        const { tran_id, val_id, status } = params;
        if (!tran_id) {
            return { success: false, error: 'Missing transaction identifier' };
        }

        const existingOrder = await Order.findOne({ transactionId: tran_id });
        if (!existingOrder) {
            return { success: false, error: 'Order not found for transaction' };
        }

        // Webhook Idempotency Guard: If payment is already captured, acknowledge without re-running actions
        if (existingOrder.paymentStatus === 'captured') {
            return {
                success: true,
                orderNumber: existingOrder.orderNumber,
                isDuplicate: true,
            };
        }

        let isValid = false;

        // Server-to-server validation (mandatory unless already verified via Reconciliation Engine)
        const store_id = process.env.SSLCOMMERZ_STORE_ID;
        const store_passwd = process.env.SSLCOMMERZ_STORE_PASSWORD;
        const is_sandbox = process.env.SSLCOMMERZ_IS_SANDBOX === 'true';

        if (params.verifiedByReconciliation) {
            isValid = status === 'VALID' || status === 'VALIDATED';
        } else if ((status === 'VALID' || status === 'VALIDATED') && val_id && store_id && store_passwd) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 15_000);
            try {
                const validateUrl = is_sandbox
                    ? `https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(val_id)}&store_id=${encodeURIComponent(store_id)}&store_passwd=${encodeURIComponent(store_passwd)}&v=1&format=json`
                    : `https://securepay.sslcommerz.com/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(val_id)}&store_id=${encodeURIComponent(store_id)}&store_passwd=${encodeURIComponent(store_passwd)}&v=1&format=json`;

                const valRes = await fetch(validateUrl, { signal: controller.signal });
                const valData = valRes.ok ? await valRes.json() : null;
                isValid = isValidSslCommerzValidationResponse({
                    responseOk: valRes.ok,
                    valData,
                    expectedTranId: tran_id,
                    expectedTotal: Number(existingOrder.total || 0),
                });
                if (!isValid) {
                    console.error('[OrderService:VALIDATION_FAIL]', valData || valRes.status);
                }
            } catch (err) {
                console.error('[OrderService:VALIDATION_ERROR]', err);
                isValid = false;
            } finally {
                clearTimeout(timer);
            }
        }

        if (!isValid) {
            await Order.updateOne({ _id: existingOrder._id, paymentStatus: { $ne: 'captured' } }, {
                $set: { status: 'failed', paymentStatus: 'failed' },
                $push: { statusHistory: { status: 'failed', note: 'Payment validation failed' } },
            });
            return { success: false, orderNumber: existingOrder.orderNumber, error: 'Payment validation failed' };
        }

        // Capture online payment while keeping order status pending for OMS staff confirmation
        const order = await Order.findOneAndUpdate(
            { _id: existingOrder._id, paymentStatus: { $ne: 'captured' } },
            {
                paymentStatus: 'captured',
                sslValId: val_id || null,
                $push: {
                    statusHistory: {
                        status: existingOrder.status || 'pending',
                        note: 'Online payment validated and captured — awaiting staff confirmation',
                    },
                },
            },
            { new: true }
        );

        if (!order) {
            // Concurrently confirmed by another IPN thread
            return { success: true, orderNumber: existingOrder.orderNumber, isDuplicate: true };
        }

        // Update inventory atomically & record coupon usage if not already deducted
        if (!order.stockDeducted) {
            try {
                await updateStockForOrder(order.orderItems, {
                    orderId: order._id,
                    reference: order.orderNumber,
                });
                order.stockDeducted = true;
                await order.save();
                if (order.couponId) {
                    await Coupon.updateOne({ _id: order.couponId }, { $inc: { usageCount: 1 } }).catch(() => {});
                }
            } catch (stockErr) {
                console.error(
                    `[OrderService] Stock deduction failed after payment capture for ${order.orderNumber}:`,
                    stockErr
                );
                await Order.updateOne(
                    { _id: order._id },
                    {
                        $set: { status: 'on_hold' },
                        $push: {
                            statusHistory: {
                                status: 'on_hold',
                                note: 'Online payment captured, but stock deduction failed — placed on hold for manual fulfillment or refund',
                            },
                        },
                    }
                );
            }
        }

        // Selectively clear cart according to order checkoutMode
        if (order.userId) {
            const cartPlan = buildSelectiveCartDeletePlan({
                userId: order.userId,
                checkoutMode: order.checkoutMode || 'cart',
                orderItems: order.orderItems || [],
            });
            if (cartPlan.action !== 'skip' && cartPlan.filter) {
                await CartItem.deleteMany(cartPlan.filter);
            }
        }

        // Enqueue background jobs
        jobQueue.enqueue('AUDIT_LOG', {
            tableName: 'orders',
            recordId: String(order._id),
            action: 'UPDATE',
            newData: { status: order.status, paymentStatus: 'captured', sslValId: val_id },
        });

        jobQueue.enqueue('AUDIT_LOG', {
            tableName: 'payments',
            recordId: tran_id,
            action: 'UPDATE',
            newData: {
                orderNumber: order.orderNumber,
                tran_id,
                val_id,
                status,
                paymentStatus: 'captured',
                confirmedAt: new Date().toISOString(),
            },
        });

        jobQueue.enqueue('INVENTORY_SYNC', {
            productIds: order.orderItems.map(i => i.productId),
        });

        jobQueue.enqueue('ORDER_NOTIFICATION', {
            orderNumber: order.orderNumber,
            orderId: String(order._id),
            total: order.total,
            paymentMethod: 'Online Payment (SSLCommerz)',
        });

        return {
            success: true,
            orderNumber: order.orderNumber,
        };
    }

    /**
     * State Machine: Transitions order status safely with inventory and audit safeguards
     */
    static async updateOrderStatus(params: UpdateOrderStatusParams): Promise<UpdateOrderStatusResult> {
        await connectToDatabase();

        const isObjectId = mongoose.Types.ObjectId.isValid(params.orderIdOrNumber);
        const query = isObjectId
            ? { _id: params.orderIdOrNumber, isDeleted: { $ne: true } }
            : { orderNumber: params.orderIdOrNumber, isDeleted: { $ne: true } };

        const order = await Order.findOne(query);
        if (!order) {
            return { success: false, error: 'Order not found' };
        }

        const currentStatus = order.status;
        const newStatus = params.newStatus;

        if (currentStatus === newStatus) {
            return {
                success: true,
                orderNumber: order.orderNumber,
                previousStatus: currentStatus,
                currentStatus: newStatus,
            };
        }

        const allowedTransitions = VALID_ORDER_TRANSITIONS[currentStatus] || [];
        if (!allowedTransitions.includes(newStatus)) {
            return {
                success: false,
                error: `Invalid status transition from '${currentStatus}' to '${newStatus}'. Allowed transitions: [${allowedTransitions.join(', ')}]`,
            };
        }

        // Inventory safety: If transitioning to cancelled or refunded, restore stock once only
        if (
            (newStatus === 'cancelled' || newStatus === 'refunded') &&
            order.stockDeducted &&
            !order.stockRestored
        ) {
            await restoreStockForOrder(order.orderItems, {
                orderId: order._id,
                reference: order.orderNumber,
                reason: newStatus === 'refunded' ? 'refund' : 'order_cancelled',
            });
            order.stockRestored = true;
            jobQueue.enqueue('INVENTORY_SYNC', {
                productIds: order.orderItems.map(i => i.productId),
            });
        }

        // Update fields
        order.status = newStatus;
        if (params.trackingNumber) order.trackingNumber = params.trackingNumber;
        if (params.trackingUrl) order.trackingUrl = params.trackingUrl;
        if (newStatus === 'cancelled') {
            order.cancelledAt = new Date();
            if (params.note) order.cancellationReason = params.note;
        }
        if (newStatus === 'delivered') {
            order.deliveredAt = new Date();
            try {
                await awardDeliveredOrderPoints(String(order._id));
            } catch (rErr) {
                console.error('[Rewards] Failed to award delivered points:', rErr);
            }
        } else if (newStatus === 'cancelled' || newStatus === 'refunded') {
            try {
                await reverseOrderPoints(String(order._id), newStatus === 'refunded' ? 'Order refunded' : 'Order cancelled');
            } catch (rErr) {
                console.error('[Rewards] Failed to reverse points:', rErr);
            }
        }

        order.statusHistory.push({
            status: newStatus,
            note: params.note || `Status transitioned from ${currentStatus} to ${newStatus}`,
            changedBy: params.changedBy && mongoose.Types.ObjectId.isValid(params.changedBy)
                ? new mongoose.Types.ObjectId(params.changedBy)
                : null,
            createdAt: new Date(),
        } as any);

        await order.save();

        // Enqueue background audit log
        jobQueue.enqueue('AUDIT_LOG', {
            tableName: 'orders',
            recordId: String(order._id),
            action: 'UPDATE',
            oldData: { status: currentStatus },
            newData: { status: newStatus, note: params.note },
            performedBy: params.changedBy || null,
        });

        // Enqueue customer notification
        jobQueue.enqueue('ORDER_NOTIFICATION', {
            orderNumber: order.orderNumber,
            orderId: String(order._id),
            total: order.total,
            status: newStatus,
        });

        return {
            success: true,
            orderNumber: order.orderNumber,
            previousStatus: currentStatus,
            currentStatus: newStatus,
        };
    }
}
