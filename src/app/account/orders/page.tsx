'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Package, ShoppingBag, ArrowUpRight, XCircle } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { getUserOrders } from '@/lib/db/queries';
import type { UserOrder } from '@/lib/db/queries';
import AccountPageHeading from '@/components/account/AccountPageHeading';
import { canCustomerRequestCancellation } from '@/lib/cancellationUtils';
import CancellationStatusBadge from '@/components/account/CancellationStatusBadge';
import RequestCancellationModal from '@/components/account/RequestCancellationModal';

const PREVIEW_ORDERS: UserOrder[] = [
    {
        id: 'mock_preview_order',
        order_number: 'VC-0811-751350',
        status: 'in_transit',
        payment_status: 'pending',
        payment_method: 'cod',
        transaction_id: null,
        ssl_val_id: null,
        subtotal: 1200,
        shipping_cost: 0,
        discount_amount: 0,
        coupon_code: null,
        tax: 0,
        total: 1200,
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
        created_at: '2026-11-08T10:00:00.000Z',
        order_items: [
            {
                id: 'mock_item_1',
                product_id: 'prod_1',
                product_name: 'The face shop Rice water',
                product_image: '/uploads/1780934503140-322693050-1.png',
                product_slug: 'the-face-shop-rice-water',
                size: '100 ml',
                quantity: 4,
                unit_price: 300,
                total_price: 1200,
            },
        ],
    },
    {
        id: 'mock_preview_order_2',
        order_number: 'VC-0811-202486',
        status: 'processing',
        payment_status: 'pending',
        payment_method: 'cod',
        transaction_id: null,
        ssl_val_id: null,
        subtotal: 4100,
        shipping_cost: 0,
        discount_amount: 0,
        coupon_code: null,
        tax: 0,
        total: 4100,
        shipping_name: 'Shah Md Al Junaid',
        shipping_phone: '01731564900',
        shipping_address_line_1: 'Medical More, Dhap, Rangpur Sadar, Rangpur',
        shipping_address_line_2: null,
        shipping_city: 'Rangpur',
        shipping_state: 'Rangpur',
        shipping_postal_code: '5400',
        shipping_country: 'Bangladesh',
        tracking_number: null,
        tracking_url: null,
        estimated_delivery: null,
        delivered_at: null,
        created_at: '2026-11-08T09:30:00.000Z',
        order_items: [
            {
                id: 'mock_item_2',
                product_id: 'prod_2',
                product_name: 'Skin 1004 Centella-Cleansing oil',
                product_image: '/uploads/1780934519266-947669692-3.png',
                product_slug: 'skin-1004-centella-cleansing-oil',
                size: '200 ml',
                quantity: 1,
                unit_price: 1500,
                total_price: 1500,
            },
            {
                id: 'mock_item_3',
                product_id: 'prod_3',
                product_name: 'The face shop Rice water',
                product_image: null,
                product_slug: 'the-face-shop-rice-water',
                size: '100 ml',
                quantity: 1,
                unit_price: 800,
                total_price: 800,
            },
            {
                id: 'mock_item_4',
                product_id: 'prod_4',
                product_name: 'Anua Heartleaf Succinic Moisture Cleansing Foam',
                product_image: null,
                product_slug: 'anua-heartleaf-cleansing-foam',
                size: '150 ml',
                quantity: 1,
                unit_price: 1800,
                total_price: 1800,
            },
        ],
    },
    {
        id: 'mock_preview_order_3',
        order_number: 'VC-LONG-9876543210-EXT',
        status: 'delivered',
        payment_status: 'paid',
        payment_method: 'bkash',
        transaction_id: 'BKS-9921',
        ssl_val_id: null,
        subtotal: 2500,
        shipping_cost: 0,
        discount_amount: 0,
        coupon_code: null,
        tax: 0,
        total: 2500,
        shipping_name: 'Shah Md Al Junaid',
        shipping_phone: '01731564900',
        shipping_address_line_1: 'Medical More, Dhap, Rangpur Sadar, Rangpur',
        shipping_address_line_2: null,
        shipping_city: 'Rangpur',
        shipping_state: 'Rangpur',
        shipping_postal_code: '5400',
        shipping_country: 'Bangladesh',
        tracking_number: 'VC-TRK-987654',
        tracking_url: 'https://steadfast.com.bd/tracking',
        estimated_delivery: null,
        delivered_at: '2026-11-07T12:00:00.000Z',
        created_at: '2026-11-06T14:20:00.000Z',
        order_items: [
            {
                id: 'mock_item_5',
                product_id: 'prod_5',
                product_name: 'COSRX Low pH Good Morning Gel Cleanser',
                product_image: null, // Test missing image placeholder fallback
                product_slug: 'cosrx-low-ph-good-morning-gel-cleanser',
                size: '150 ml',
                quantity: 1,
                unit_price: 2500,
                total_price: 2500,
            },
        ],
    },
];

export default function AccountOrdersPage() {
    const { user } = useAuth();
    const [orders, setOrders] = useState<UserOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [cancelModalOrder, setCancelModalOrder] = useState<UserOrder | null>(null);

    const reloadOrders = useCallback(async () => {
        if (!user?.id) return;
        try {
            const data = await getUserOrders(user.id);
            setOrders(data);
        } catch {
            // keep current orders
        }
    }, [user?.id]);

    useEffect(() => {
        let active = true;

        const fetchOrders = async () => {
            if (process.env.NODE_ENV === 'development' && (!user?.id || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1'))) {
                await Promise.resolve();
                if (active) {
                    setOrders(PREVIEW_ORDERS);
                    setLoading(false);
                }
                return;
            }

            if (!user?.id) {
                await Promise.resolve();
                if (active) setLoading(false);
                return;
            }

            try {
                const data = await getUserOrders(user.id);
                if (active) setOrders(data);
            } catch {
                if (active) setOrders([]);
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchOrders();
        return () => {
            active = false;
        };
    }, [user?.id]);

    useEffect(() => {
        const hasPending = orders.some((o) => o.status === 'pending');
        if (!user?.id || !hasPending) return;

        const onVisible = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                void reloadOrders();
            }
        };
        window.addEventListener('focus', onVisible);
        document.addEventListener('visibilitychange', onVisible);
        const timer = window.setInterval(onVisible, 15000);
        return () => {
            window.removeEventListener('focus', onVisible);
            document.removeEventListener('visibilitychange', onVisible);
            window.clearInterval(timer);
        };
    }, [user?.id, orders, reloadOrders]);

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <AccountPageHeading title="Orders & Tracking" />

            <div
                className="account-orders-container"
                style={{
                    background: '#fff', borderRadius: 16, padding: '24px 28px',
                    border: '1px solid #f0f0f0', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
                }}
            >
                {loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label="Loading orders">
                        {Array.from({ length: 3 }).map((_, i) => (
                            <div
                                key={i}
                                style={{
                                    border: '1px solid #ededed',
                                    borderRadius: 14,
                                    padding: '12px 16px',
                                    background: '#fafafa',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 12,
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                    <div className="shimmer" style={{ width: 52, height: 52, borderRadius: 10, background: '#e0e0e0', flexShrink: 0 }} />
                                    <div className="shimmer" style={{ width: 140, height: 16, borderRadius: 4, background: '#e0e0e0' }} />
                                </div>
                                <div className="shimmer" style={{ width: 110, height: 44, borderRadius: 10, background: '#e0e0e0', flexShrink: 0 }} />
                            </div>
                        ))}
                    </div>
                ) : orders.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 16px' }}>
                        <div style={{
                            width: 64, height: 64, borderRadius: '50%', background: '#fafafa',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
                        }}>
                            <Package size={32} color="#ccc" />
                        </div>
                        <h2 style={{ fontSize: 16, fontWeight: 700, color: '#1a1a1a', margin: '0 0 6px' }}>No orders placed yet</h2>
                        <p style={{ fontSize: 13, color: '#999', margin: '0 0 20px', maxWidth: 360, marginInline: 'auto' }}>
                            Once you make a purchase, you can follow its fulfillment and delivery status in real time here.
                        </p>
                        <Link
                            href="/shop"
                            className="account-empty-btn"
                        >
                            <ShoppingBag size={14} /> Start Shopping
                        </Link>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {orders.map((order) => {
                            const firstItem = order.order_items?.[0];

                            return (
                                <div
                                    key={order.id}
                                    style={{
                                        border: '1px solid #ededed',
                                        borderRadius: 14,
                                        padding: '12px 16px',
                                        background: '#fafafa',
                                        transition: 'all 0.18s ease',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 12,
                                    }}
                                    className="account-order-card"
                                >
                                    {/* Left: Thumbnail & Order Number */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 auto' }}>
                                        {firstItem?.product_image ? (
                                            <div
                                                className="account-order-thumb"
                                                style={{
                                                    width: 52, height: 52, borderRadius: 10, overflow: 'hidden',
                                                    background: '#fff', border: '1px solid #e5e5e5', flexShrink: 0,
                                                }}
                                            >
                                                <Image
                                                    src={firstItem.product_image}
                                                    alt=""
                                                    aria-hidden="true"
                                                    width={52}
                                                    height={52}
                                                    unoptimized
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                />
                                            </div>
                                        ) : (
                                            <div
                                                className="account-order-thumb"
                                                style={{
                                                    width: 52, height: 52, borderRadius: 10, background: '#eee',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                                    border: '1px solid #e5e5e5',
                                                }}
                                                aria-hidden="true"
                                            >
                                                <Package size={22} color="#999" />
                                            </div>
                                        )}

                                        <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                <span
                                                    style={{
                                                        fontSize: 14,
                                                        fontWeight: 800,
                                                        color: '#1a1a1a',
                                                        letterSpacing: 0.2,
                                                        wordBreak: 'break-word',
                                                        fontFamily: "'Inter', sans-serif",
                                                        lineHeight: 1.25,
                                                        display: 'inline-block',
                                                    }}
                                                    className="selectable account-order-number"
                                                >
                                                    #{order.order_number}
                                                </span>
                                                <span style={{
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    textTransform: 'capitalize',
                                                    padding: '2px 8px',
                                                    borderRadius: 10,
                                                    background: order.status === 'delivered' ? 'rgba(34,197,94,0.12)' : (order.status === 'cancelled' || order.status === 'failed' ? 'rgba(239,68,68,0.1)' : 'rgba(245,197,24,0.18)'),
                                                    color: order.status === 'delivered' ? '#15803d' : (order.status === 'cancelled' || order.status === 'failed' ? '#b91c1c' : '#92400e'),
                                                }}>
                                                    {order.status.replace(/_/g, ' ')}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 12, color: '#666', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                <span>{new Date(order.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                                <span>•</span>
                                                <span>{order.order_items?.length || 0} {(order.order_items?.length || 0) === 1 ? 'item' : 'items'}</span>
                                                <span>•</span>
                                                <strong style={{ color: '#1a1a1a' }}>৳{Number(order.total || 0).toLocaleString()}</strong>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Right: Pending Cancel + See Details Action Button */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0 }}>
                                        {order.status === 'pending' && order.cancellation_request?.status === 'pending' ? (
                                            <CancellationStatusBadge
                                                cancellationRequest={order.cancellation_request}
                                                onExpired={reloadOrders}
                                                compact
                                            />
                                        ) : order.status === 'pending' && canCustomerRequestCancellation(order).allowed ? (
                                            <button
                                                type="button"
                                                onClick={() => setCancelModalOrder(order)}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 5,
                                                    padding: '9px 12px',
                                                    minHeight: '44px',
                                                    borderRadius: 10,
                                                    border: '1px solid rgba(220, 38, 38, 0.35)',
                                                    background: '#fff5f5',
                                                    color: '#dc2626',
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                <XCircle size={13} />
                                                <span>Request Cancellation</span>
                                            </button>
                                        ) : null}

                                        <Link
                                            href={`/account/orders/${order.id}`}
                                            aria-label={`See details for order #${order.order_number}`}
                                            className="account-order-details-btn"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: 6,
                                                padding: '10px 18px',
                                                minHeight: '44px',
                                                borderRadius: 10,
                                                fontSize: 13,
                                                fontWeight: 700,
                                                textDecoration: 'none',
                                                whiteSpace: 'nowrap',
                                                flexShrink: 0,
                                                fontFamily: "'Inter', sans-serif",
                                                transition: 'all 0.15s ease',
                                                outline: 'none',
                                            }}
                                        >
                                            <span>See Details</span>
                                            <ArrowUpRight size={14} />
                                        </Link>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <RequestCancellationModal
                isOpen={Boolean(cancelModalOrder)}
                onClose={() => setCancelModalOrder(null)}
                order={cancelModalOrder}
                onSuccess={(updated) => {
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                }}
                onExpiredOrLocked={() => void reloadOrders()}
            />

            <style>{`
                .account-order-card {
                    --order-card-btn-bg: #1a1a1a;
                    --order-card-btn-text: #ffffff;
                    --order-card-btn-hover-bg: #2a2a2a;
                }
                .account-order-card:hover {
                    border-color: #dedede;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.03);
                }
                .account-order-details-btn {
                    background: var(--order-card-btn-bg, #1a1a1a) !important;
                    color: var(--order-card-btn-text, #ffffff) !important;
                }
                .account-order-details-btn svg {
                    color: var(--order-card-btn-text, #ffffff) !important;
                    stroke: var(--order-card-btn-text, #ffffff) !important;
                }
                .account-order-details-btn:hover {
                    background: var(--order-card-btn-hover-bg, #2a2a2a) !important;
                    color: var(--order-card-btn-text, #ffffff) !important;
                }
                .account-order-details-btn:focus-visible {
                    box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #1a1a1a !important;
                }
                @media (max-width: 640px) {
                    .account-orders-container {
                        padding: 16px 12px !important;
                    }
                }
                @media (max-width: 480px) {
                    .account-order-card {
                        padding: 10px 12px !important;
                        gap: 10px !important;
                    }
                    .account-order-thumb {
                        width: 46px !important;
                        height: 46px !important;
                    }
                    .account-order-number {
                        font-size: 13px !important;
                    }
                    .account-order-details-btn {
                        padding: 8px 12px !important;
                        font-size: 12px !important;
                        min-height: 44px !important;
                    }
                }
            `}</style>
        </motion.div>
    );
}
