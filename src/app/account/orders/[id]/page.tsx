'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Package, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { getUserOrderById } from '@/lib/db/queries';
import type { UserOrder } from '@/lib/db/queries';
import OrderInvoice from '@/components/account/OrderInvoice';
import AccountPageHeading from '@/components/account/AccountPageHeading';
import OrderRewardsBox from '@/components/account/OrderRewardsBox';
import DeliveryTimeline from '@/components/account/DeliveryTimeline';
import { isLiveTrackableStatus } from '@/components/account/deliveryTimelineUtils';
import RequestCancellationModal, {
    type CancellationProductContext,
} from '@/components/account/RequestCancellationModal';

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
    courier_provider: 'steadfast',
    courier_status: 'booked',
    estimated_delivery: new Date(Date.now() + 86400000 * 3).toISOString(),
    delivered_at: null,
    status_history: [
        {
            status: 'pending',
            note: 'COD order placed — awaiting staff confirmation',
            created_at: new Date(Date.now() - 3600000).toISOString(),
        },
        {
            status: 'confirmed',
            note: 'Confirmed by OMS staff',
            created_at: new Date(Date.now() - 1800000).toISOString(),
        },
    ],
    created_at: new Date(Date.now() - 3600000).toISOString(),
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
    const [refreshing, setRefreshing] = useState(false);
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [cancelProductContext, setCancelProductContext] = useState<CancellationProductContext | null>(null);

    const isDevPreview =
        process.env.NODE_ENV === 'development' &&
        (orderId?.startsWith('mock_preview') || orderId === 'preview' || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1'));

    const fetchLatestOrder = useCallback(async (showSpinner = false) => {
        if (isDevPreview && (!user?.id || orderId?.startsWith('mock_preview') || orderId === 'preview')) {
            setOrder(PREVIEW_ORDER);
            setLoading(false);
            return;
        }
        if (!user?.id || !orderId) {
            setLoading(false);
            return;
        }
        if (showSpinner) setRefreshing(true);
        try {
            const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
                cache: 'no-store',
            });
            if (res.ok) {
                const json = (await res.json()) as { order?: UserOrder };
                if (json?.order) {
                    setOrder(json.order);
                    return;
                }
            }
            const fallback = await getUserOrderById(orderId, user.id);
            setOrder(fallback);
        } catch {
            if (!order) {
                setOrder(null);
            }
        } finally {
            setLoading(false);
            if (showSpinner) setRefreshing(false);
        }
    }, [isDevPreview, user?.id, orderId, order]);

    useEffect(() => {
        let active = true;

        const initLoad = async () => {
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

        void initLoad();

        return () => {
            active = false;
        };
    }, [isDevPreview, user?.id, orderId]);

    // Auto-sync live status updates from OMS when order is in-flight
    useEffect(() => {
        if (isDevPreview || !user?.id || !orderId || !order) return;
        if (!isLiveTrackableStatus(order.status)) return;

        const onFocusOrVisible = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                void fetchLatestOrder(false);
            }
        };

        window.addEventListener('focus', onFocusOrVisible);
        document.addEventListener('visibilitychange', onFocusOrVisible);
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchLatestOrder(false);
            }
        }, 15000);

        return () => {
            window.removeEventListener('focus', onFocusOrVisible);
            document.removeEventListener('visibilitychange', onFocusOrVisible);
            window.clearInterval(timer);
        };
    }, [isDevPreview, user?.id, orderId, order?.status, fetchLatestOrder]);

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
            <DeliveryTimeline
                order={order}
                onRefresh={() => fetchLatestOrder(true)}
                onRequestCancel={() => {
                    setCancelProductContext(null);
                    setCancelModalOpen(true);
                }}
                refreshing={refreshing}
                variant="light"
            />

            {/* Rewards Box */}
            <div className="no-print" style={{ marginBottom: 20 }}>
                <OrderRewardsBox
                    eligibleAmount={Math.max(0, (order.subtotal || 0) - (order.discount_amount || 0))}
                    isDelivered={order.status === 'delivered'}
                />
            </div>

            {/* Official Order Invoice (Replaces the 3 old cards) */}
            <OrderInvoice
                order={order}
                showPrintButton={true}
                onRequestProductCancel={(item) => {
                    setCancelProductContext(item);
                    setCancelModalOpen(true);
                }}
            />

            <RequestCancellationModal
                isOpen={cancelModalOpen}
                onClose={() => {
                    setCancelModalOpen(false);
                    setCancelProductContext(null);
                }}
                order={order}
                productContext={cancelProductContext}
                onSuccess={(updated) => setOrder(updated)}
                onExpiredOrLocked={() => void fetchLatestOrder(false)}
            />
        </motion.div>
    );
}
