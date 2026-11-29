'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
    ArrowLeft, Package, Truck, CheckCircle2,
    ExternalLink, Loader2,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { getUserOrderById } from '@/lib/db/queries';
import type { UserOrder } from '@/lib/db/queries';
import OrderInvoice from '@/components/account/OrderInvoice';
import AccountPageHeading from '@/components/account/AccountPageHeading';
import OrderRewardsBox from '@/components/account/OrderRewardsBox';

const PREVIEW_ORDER: UserOrder = {
    id: 'mock_preview_order',
    order_number: 'VC-0811-751350',
    status: 'confirmed',
    payment_status: 'pending',
    payment_method: 'cod',
    transaction_id: null,
    ssl_val_id: null,
    subtotal: 1200,
    shipping_cost: 49,
    discount_amount: 0,
    coupon_code: null,
    tax: 0,
    total: 1249,
    shipping_name: 'Shah Md Al Junaid',
    shipping_phone: '01731564900',
    shipping_address_line_1: 'Medical More, Dhap, Rangpur Sadar, Rangpur',
    shipping_address_line_2: null,
    shipping_city: 'Rangpur',
    shipping_state: 'Rangpur',
    shipping_postal_code: '5400',
    shipping_country: 'Bangladesh',
    tracking_number: 'VC-TRK-751350',
    tracking_url: 'https://steadfast.com.bd/tracking',
    estimated_delivery: new Date(Date.now() + 86400000 * 3).toISOString(),
    delivered_at: null,
    created_at: new Date().toISOString(),
    order_items: [
        {
            id: 'mock_item_1',
            product_id: 'prod_1',
            product_name: 'The face shop Rice water',
            product_image: null,
            product_slug: 'the-face-shop-rice-water-bright-cleansing-foam',
            size: '100 ml',
            quantity: 4,
            unit_price: 300,
            total_price: 1200,
        },
    ],
};

export default function OrderTrackingDetailPage() {
    const params = useParams();
    const { user } = useAuth();
    const orderId = params?.id as string;

    const [order, setOrder] = useState<UserOrder | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;

        const loadOrder = async () => {
            const isDevPreview =
                process.env.NODE_ENV === 'development' &&
                (orderId?.startsWith('mock_preview') || orderId === 'preview' || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1'));

            if (isDevPreview && (!user?.id || orderId?.startsWith('mock_preview') || orderId === 'preview')) {
                if (active) {
                    setOrder(PREVIEW_ORDER);
                    setLoading(false);
                }
                return;
            }

            if (!user?.id || !orderId) {
                if (active) setLoading(false);
                return;
            }

            try {
                const data = await getUserOrderById(orderId, user.id);
                if (active) setOrder(data);
            } catch {
                if (active) setOrder(null);
            } finally {
                if (active) setLoading(false);
            }
        };

        void loadOrder();

        return () => {
            active = false;
        };
    }, [user?.id, orderId]);

    if (loading) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0' }}>
                <Loader2 size={32} color="#f5c518" style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
                <span style={{ fontSize: 14, color: '#888' }}>Retrieving order tracking...</span>
            </div>
        );
    }

    if (!order) {
        return (
            <div style={{
                background: '#fff', borderRadius: 16, padding: '48px 24px',
                textAlign: 'center', border: '1px solid #f0f0f0',
            }}>
                <Package size={36} color="#bbb" style={{ marginBottom: 12 }} />
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 6px' }}>Order Not Found</h2>
                <p style={{ fontSize: 13, color: '#888', margin: '0 0 20px' }}>
                    This order either does not exist or you do not have permission to view it.
                </p>
                <Link
                    href="/account/orders"
                    className="account-empty-btn"
                >
                    <ArrowLeft size={14} /> Back to Orders
                </Link>
            </div>
        );
    }

    // Tracking step calculation
    const isTerminalIssue = ['cancelled', 'failed', 'returned', 'returning'].includes(order.status);
    const steps = [
        { key: 'placed', label: 'Order Placed', done: true },
        { key: 'confirmed', label: 'Confirmed', done: ['confirmed', 'processing', 'shipped', 'in_transit', 'delivered'].includes(order.status) },
        { key: 'shipped', label: 'Shipped', done: ['shipped', 'in_transit', 'delivered'].includes(order.status) },
        { key: 'delivered', label: 'Delivered', done: order.status === 'delivered' },
    ];

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            {/* Top Navigation & Status Header */}
            <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
                <Link
                    href="/account/orders"
                    style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '8px 14px', background: '#fff', borderRadius: 10,
                        border: '1px solid #e5e5e5', color: '#1a1a1a',
                        fontSize: 13, fontWeight: 600, textDecoration: 'none',
                        transition: 'all 0.15s ease',
                    }}
                >
                    <ArrowLeft size={14} /> Back to Orders
                </Link>
            </div>

            <AccountPageHeading title={`Order #${order.order_number}`} />

            {/* Delivery Timeline Stepper (Kept intact above invoice) */}
            <div
                className="no-print"
                style={{
                    background: '#fff', borderRadius: 16, padding: '24px 28px',
                    border: '1px solid #f0f0f0', marginBottom: 24,
                    boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
                }}
            >
                <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 17, fontWeight: 700, color: '#1a1a1a', marginBottom: 20 }}>
                    Delivery Timeline
                </h2>

                {isTerminalIssue ? (
                    <div style={{
                        padding: '14px 18px', borderRadius: 12, marginBottom: 20,
                        background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: '#b91c1c', fontSize: 13, fontWeight: 700, textTransform: 'capitalize',
                    }}>
                        Order Status: {order.status.replace(/_/g, ' ')}
                        {order.cancellation_reason ? ` — ${order.cancellation_reason}` : ''}
                    </div>
                ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', marginBottom: 20 }}>
                        {steps.map((st, i) => (
                            <div key={st.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 2, flex: 1 }}>
                                <div style={{
                                    width: 34, height: 34, borderRadius: '50%',
                                    background: st.done ? '#1a1a1a' : '#f0f0f0',
                                    color: st.done ? '#f5c518' : '#999',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontWeight: 800, fontSize: 13, marginBottom: 8,
                                    border: st.done ? '2px solid #1a1a1a' : '2px solid #e0e0e0',
                                }}>
                                    {st.done ? <CheckCircle2 size={18} /> : i + 1}
                                </div>
                                <span style={{ fontSize: 12, fontWeight: st.done ? 700 : 500, color: st.done ? '#1a1a1a' : '#888', textAlign: 'center' }}>
                                    {st.label}
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Courier Tracking Details Banner */}
                <div style={{
                    display: 'flex', flexWrap: 'wrap', gap: 16, padding: '14px 18px',
                    background: '#fafafa', borderRadius: 12, border: '1px solid #ededed',
                }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 }}>Tracking Number</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', marginTop: 2 }}>
                            {order.tracking_number ? <span className="selectable">{order.tracking_number}</span> : 'Assigned upon dispatch'}
                        </div>
                    </div>
                    {order.tracking_url && (
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                            <a
                                href={order.tracking_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 6,
                                    fontSize: 13, fontWeight: 700, color: '#0891b2',
                                    textDecoration: 'none',
                                }}
                            >
                                <Truck size={14} /> Open Courier Tracker <ExternalLink size={12} />
                            </a>
                        </div>
                    )}
                    {order.estimated_delivery && (
                        <div style={{ flex: '1 1 200px' }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 }}>Estimated Delivery</div>
                            <div style={{ fontSize: 14, fontWeight: 600, color: '#1a1a1a', marginTop: 2 }}>
                                {new Date(order.estimated_delivery).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Rewards Box */}
            <div className="no-print" style={{ marginBottom: 20 }}>
                <OrderRewardsBox
                    eligibleAmount={Math.max(0, (order.subtotal || 0) - (order.discount_amount || 0))}
                    isDelivered={order.status === 'delivered'}
                />
            </div>

            {/* Official Order Invoice (Replaces the 3 old cards) */}
            <OrderInvoice order={order} showPrintButton={true} />
        </motion.div>
    );
}
