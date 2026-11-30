"use server";

import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import Order from '@/lib/models/Order';
import User from '@/lib/models/User';
import { getVerifiedUserId } from '@/lib/serverSession';
import { processExpiredCancellationRequests } from '@/lib/services/cancellation.service';
import type { UserOrder, UserPayment } from './types';

function mapOrderRecord(o: any): UserOrder {
    return {
        id: String(o._id),
        order_number: o.orderNumber,
        status: o.status,
        payment_status: o.paymentStatus,
        payment_method: o.paymentMethod || null,
        transaction_id: o.transactionId || null,
        ssl_val_id: o.sslValId || null,
        subtotal: Number(o.subtotal || 0),
        shipping_cost: Number(o.shippingCost || 0),
        discount_amount: Number(o.discountAmount || 0),
        coupon_code: o.couponCode || null,
        tax: Number(o.tax || 0),
        total: Number(o.total || 0),
        shipping_name: o.shippingName || '',
        shipping_phone: o.shippingPhone || '',
        shipping_address_line_1: o.shippingAddressLine1 || '',
        shipping_address_line_2: o.shippingAddressLine2 || null,
        shipping_city: o.shippingCity || '',
        shipping_state: o.shippingState || '',
        shipping_postal_code: o.shippingPostalCode || null,
        shipping_country: o.shippingCountry || 'Bangladesh',
        tracking_number: o.trackingNumber || null,
        tracking_url: o.trackingUrl || null,
        courier_provider: o.courier?.provider || null,
        courier_consignment_id: o.courier?.consignmentId || null,
        courier_status: o.courier?.status || null,
        courier_raw_status: o.courier?.rawStatus || null,
        courier_last_synced_at: o.courier?.lastSyncedAt ? new Date(o.courier.lastSyncedAt).toISOString() : null,
        estimated_delivery: o.estimatedDelivery ? new Date(o.estimatedDelivery).toISOString() : null,
        delivered_at: o.deliveredAt ? new Date(o.deliveredAt).toISOString() : null,
        cancelled_at: o.cancelledAt ? new Date(o.cancelledAt).toISOString() : null,
        cancellation_reason: o.cancellationReason || null,
        cancellation_request: o.cancellationRequest && o.cancellationRequest.status && o.cancellationRequest.status !== 'none'
            ? {
                status: o.cancellationRequest.status,
                reason: o.cancellationRequest.reason || null,
                product_id: o.cancellationRequest.productId ? String(o.cancellationRequest.productId) : null,
                product_name: o.cancellationRequest.productName || null,
                requested_at: o.cancellationRequest.requestedAt ? new Date(o.cancellationRequest.requestedAt).toISOString() : null,
                deadline_at: o.cancellationRequest.deadlineAt ? new Date(o.cancellationRequest.deadlineAt).toISOString() : null,
                resolved_at: o.cancellationRequest.resolvedAt ? new Date(o.cancellationRequest.resolvedAt).toISOString() : null,
                resolved_by: o.cancellationRequest.resolvedBy || null,
                resolution_note: o.cancellationRequest.resolutionNote || null,
            }
            : null,
        status_history: (o.statusHistory || []).map((h: any) => ({
            status: h.status,
            note: h.note || null,
            created_at: h.createdAt ? new Date(h.createdAt).toISOString() : '',
        })),
        created_at: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
        order_items: (o.orderItems || []).map((item: any) => ({
            id: String(item._id),
            product_id: String(item.productId),
            product_name: item.productName,
            product_image: item.productImage || null,
            product_slug: item.productSlug || null,
            size: item.sizeLabel || null,
            quantity: item.quantity,
            unit_price: item.unitPrice,
            total_price: item.totalPrice,
        })),
    };
}

async function resolveOrderSessionUserId(requestedUserId?: string): Promise<string | null> {
    if (process.env.NODE_ENV === 'development' && requestedUserId === 'preview_mugdho') {
        return 'preview_mugdho';
    }
    const sessionUserId = await getVerifiedUserId();
    if (!sessionUserId) return null;
    if (requestedUserId && requestedUserId !== sessionUserId) {
        return null;
    }
    return sessionUserId;
}

async function resolveUserOrderIdentifiers(sessionUserId: string): Promise<string[]> {
    const identifiers = new Set<string>([sessionUserId]);
    const userOr: Record<string, unknown>[] = [{ clerkId: sessionUserId }];
    if (mongoose.Types.ObjectId.isValid(sessionUserId)) {
        userOr.push({ _id: sessionUserId });
    }
    const userDoc = await User.findOne({ $or: userOr }).select('_id clerkId').lean();
    if (userDoc) {
        identifiers.add(String(userDoc._id));
        if (userDoc.clerkId) identifiers.add(String(userDoc.clerkId));
    }
    return Array.from(identifiers);
}

export async function getUserOrders(userId?: string): Promise<UserOrder[]> {
    const sessionUserId = await resolveOrderSessionUserId(userId);
    if (!sessionUserId) return [];

    await connectToDatabase();
    const identifiers = await resolveUserOrderIdentifiers(sessionUserId);
    await processExpiredCancellationRequests({ userId: { $in: identifiers } });
    const orders = await Order.find({ userId: { $in: identifiers }, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .lean();

    return orders.map(mapOrderRecord);
}

export async function getUserOrderCount(userId?: string): Promise<number> {
    const sessionUserId = await resolveOrderSessionUserId(userId);
    if (!sessionUserId) return 0;

    await connectToDatabase();
    const identifiers = await resolveUserOrderIdentifiers(sessionUserId);
    return Order.countDocuments({ userId: { $in: identifiers }, isDeleted: { $ne: true } });
}

export async function getUserOrderById(orderId: string, userId?: string): Promise<UserOrder | null> {
    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) return null;
    const sessionUserId = await resolveOrderSessionUserId(userId);
    if (!sessionUserId) return null;

    await connectToDatabase();
    const identifiers = await resolveUserOrderIdentifiers(sessionUserId);
    await processExpiredCancellationRequests({ _id: new mongoose.Types.ObjectId(orderId), userId: { $in: identifiers } });
    const order = await Order.findOne({ _id: orderId, userId: { $in: identifiers }, isDeleted: { $ne: true } }).lean();
    if (!order) return null;
    return mapOrderRecord(order);
}

/**
 * Fetch digital payment transactions for user's orders
 */
export async function getUserPayments(userId?: string): Promise<UserPayment[]> {
    const sessionUserId = await resolveOrderSessionUserId(userId);
    if (!sessionUserId) return [];

    await connectToDatabase();
    const identifiers = await resolveUserOrderIdentifiers(sessionUserId);
    const orders = await Order.find({
        userId: { $in: identifiers },
        isDeleted: { $ne: true },
        $or: [
            { transactionId: { $ne: null } },
            { paymentMethod: { $ne: null } },
            { paymentStatus: { $in: ['captured', 'authorized', 'failed', 'refunded', 'partially_refunded'] } },
        ],
    })
        .sort({ createdAt: -1 })
        .lean();

    return orders.map(o => ({
        id: String(o._id),
        order_id: String(o._id),
        order_number: o.orderNumber,
        transaction_id: o.transactionId || `TXN-${o.orderNumber}`,
        val_id: o.sslValId || null,
        payment_method: o.paymentMethod || (o.transactionId ? 'SSLCommerz' : 'COD'),
        payment_status: o.paymentStatus || 'pending',
        amount: Number(o.total || 0),
        currency: o.currency || 'BDT',
        created_at: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
        updated_at: o.updatedAt ? new Date(o.updatedAt).toISOString() : o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
    }));
}

/**
 * Fetch a single order by orderNumber with strict customer authorization verification.
 * Logged-in orders require verified Clerk session ownership; guest orders require matching phone suffix.
 */
export async function getOrderByOrderNumber(
    orderNumber: string,
    accessCheck?: { userId?: string | null; phone?: string | null }
): Promise<UserOrder | null> {
    if (!orderNumber || typeof orderNumber !== 'string') return null;

    await connectToDatabase();
    await processExpiredCancellationRequests({ orderNumber: orderNumber.trim() });
    const o = await Order.findOne({ orderNumber: orderNumber.trim(), isDeleted: { $ne: true } }).lean();
    if (!o) return null;

    const sessionUserId = await getVerifiedUserId();
    const identifiers = sessionUserId ? await resolveUserOrderIdentifiers(sessionUserId) : [];

    // Logged-in user ownership check across Clerk ID and MongoDB User _id
    const matchesSessionUser = Boolean(o.userId && identifiers.includes(String(o.userId)));

    // Guest order tracking check via shipping phone last 8 digits
    const providedDigits = (accessCheck?.phone || '').replace(/\D/g, '');
    const orderDigits = (o.shippingPhone || '').replace(/\D/g, '');
    const matchesGuestPhone = Boolean(
        !o.userId &&
        providedDigits.length >= 8 &&
        orderDigits.length >= 8 &&
        orderDigits.endsWith(providedDigits.slice(-8))
    );

    if (!matchesSessionUser && !matchesGuestPhone) {
        return null;
    }

    return mapOrderRecord(o);
}
