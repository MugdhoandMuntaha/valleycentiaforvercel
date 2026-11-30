'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    Search,
    Package,
    Truck,
    CheckCircle2,
    Clock,
    AlertCircle,
    ExternalLink,
    Loader2,
    MapPin,
    Phone,
    ArrowLeft,
    XCircle,
} from 'lucide-react';
import { getOrderByOrderNumber } from '@/lib/db/queries';
import type { UserOrder } from '@/lib/db/queries/types';
import DeliveryTimeline from '@/components/account/DeliveryTimeline';
import { isLiveTrackableStatus } from '@/components/account/deliveryTimelineUtils';
import { canCustomerRequestCancellation } from '@/lib/cancellationUtils';
import RequestCancellationModal, {
    type CancellationProductContext,
} from '@/components/account/RequestCancellationModal';

function formatStatusLabel(status: string): string {
    return (status || 'pending')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function TrackOrderContent() {
    const searchParams = useSearchParams();
    const initialOrder = searchParams.get('order') || '';

    const [orderNumber, setOrderNumber] = useState(initialOrder);
    const [phone, setPhone] = useState('');
    const [order, setOrder] = useState<UserOrder | null>(null);
    const [loading, setLoading] = useState(Boolean(initialOrder));
    const [refreshing, setRefreshing] = useState(false);
    const [needsPhoneVerification, setNeedsPhoneVerification] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [cancelProductContext, setCancelProductContext] = useState<CancellationProductContext | null>(null);

    const refreshOrderStatus = React.useCallback(async () => {
        const cleanOrder = (order?.order_number || orderNumber).trim();
        if (!cleanOrder) return;
        setRefreshing(true);
        try {
            const res = await getOrderByOrderNumber(cleanOrder, {
                phone: phone.trim() || null,
            });
            if (res) {
                setOrder(res);
            }
        } catch {
            // keep existing snapshot cleanly on transient errors
        } finally {
            setRefreshing(false);
        }
    }, [order?.order_number, orderNumber, phone]);

    const lookupOrder = async (ordNum: string, phoneNum: string, isAutoLoad = false) => {
        const cleanOrder = ordNum.trim();
        if (!cleanOrder) {
            setError('Please enter your order number (e.g. VC-2811-123456).');
            return;
        }
        setLoading(true);
        setError(null);

        try {
            const res = await getOrderByOrderNumber(cleanOrder, {
                phone: phoneNum.trim() || null,
            });
            if (res) {
                setOrder(res);
                setNeedsPhoneVerification(false);
            } else {
                setOrder(null);
                if (!phoneNum.trim()) {
                    setNeedsPhoneVerification(true);
                    if (!isAutoLoad) {
                        setError('Enter the phone number used during checkout to view this order.');
                    }
                } else {
                    setError('Order not found or the phone number did not match our records.');
                }
            }
        } catch (err: unknown) {
            setOrder(null);
            setError(err instanceof Error ? err.message : 'Unable to look up order.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (initialOrder) {
            setOrderNumber(initialOrder);
            void lookupOrder(initialOrder, '', true);
        }
    }, [initialOrder]);

    useEffect(() => {
        if (!order || !isLiveTrackableStatus(order.status)) return;
        const handleRefresh = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                void refreshOrderStatus();
            }
        };
        window.addEventListener('focus', handleRefresh);
        document.addEventListener('visibilitychange', handleRefresh);
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void refreshOrderStatus();
            }
        }, 15000);
        return () => {
            window.removeEventListener('focus', handleRefresh);
            document.removeEventListener('visibilitychange', handleRefresh);
            window.clearInterval(timer);
        };
    }, [order?.order_number, order?.status, refreshOrderStatus]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        void lookupOrder(orderNumber, phone, false);
    };

    return (
        <div style={{
            minHeight: '75vh',
            maxWidth: 820,
            margin: '0 auto',
            padding: '48px 20px 80px',
            fontFamily: "'Inter', sans-serif",
        }}>
            <Link
                href="/shop"
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    color: 'var(--color-text-muted)',
                    textDecoration: 'none',
                    marginBottom: 20,
                }}
            >
                <ArrowLeft size={14} />
                Back to Shop
            </Link>

            <h1 style={{
                fontFamily: "'Outfit', sans-serif",
                fontSize: 32,
                fontWeight: 700,
                color: 'var(--color-text-primary)',
                marginBottom: 8,
            }}>
                Track Your Order
            </h1>
            <p style={{
                fontSize: 14,
                color: 'var(--color-text-muted)',
                marginBottom: 28,
            }}>
                Enter your ValleyCentia order number and checkout phone number to view live delivery updates.
            </p>

            {/* Lookup Form */}
            <form
                onSubmit={handleSubmit}
                style={{
                    background: 'var(--color-bg-secondary)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-lg)',
                    padding: 20,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 12,
                    marginBottom: 24,
                }}
            >
                <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
                        Order Number *
                    </label>
                    <input
                        type="text"
                        value={orderNumber}
                        onChange={(e) => setOrderNumber(e.target.value)}
                        placeholder="e.g. VC-2811-123456"
                        required
                        style={{
                            width: '100%',
                            padding: '10px 14px',
                            borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-bg-primary)',
                            color: 'var(--color-text-primary)',
                            fontSize: 14,
                            outline: 'none',
                        }}
                    />
                </div>

                <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
                        Checkout Phone Number {needsPhoneVerification ? '*' : '(for guest orders)'}
                    </label>
                    <div style={{ position: 'relative' }}>
                        <Phone size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                        <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="01XXXXXXXXX"
                            required={needsPhoneVerification}
                            style={{
                                width: '100%',
                                padding: '10px 14px 10px 34px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--color-border)',
                                background: 'var(--color-bg-primary)',
                                color: 'var(--color-text-primary)',
                                fontSize: 14,
                                outline: 'none',
                            }}
                        />
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button
                        type="submit"
                        disabled={loading}
                        style={{
                            width: '100%',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            padding: '11px 20px',
                            borderRadius: 'var(--radius-md)',
                            border: 'none',
                            background: 'var(--color-accent)',
                            color: '#0a0a0b',
                            fontWeight: 700,
                            fontSize: 14,
                            cursor: loading ? 'not-allowed' : 'pointer',
                            opacity: loading ? 0.7 : 1,
                        }}
                    >
                        {loading ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={16} />}
                        {loading ? 'Checking...' : 'Track Order'}
                    </button>
                </div>
            </form>

            {needsPhoneVerification && !error && !order && !loading && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(201, 169, 110, 0.12)',
                    border: '1px solid rgba(201, 169, 110, 0.35)',
                    color: 'var(--color-text-primary)',
                    fontSize: 13,
                    marginBottom: 20,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    <Clock size={16} />
                    To protect your privacy, please enter the phone number used when placing order <strong>{orderNumber}</strong>.
                </div>
            )}

            {error && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#ef4444',
                    fontSize: 13,
                    marginBottom: 20,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    <AlertCircle size={16} />
                    {error}
                </div>
            )}

            {order && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {/* Overview Card */}
                    <div style={{
                        background: 'var(--color-bg-secondary)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-lg)',
                        padding: 24,
                    }}>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                            gap: 12,
                            marginBottom: 16,
                        }}>
                            <div>
                                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
                                    Order #{order.order_number}
                                </div>
                                <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "'Outfit', sans-serif", marginTop: 4 }}>
                                    {formatStatusLabel(order.status)}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
                                    Placed on {new Date(order.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                </div>
                            </div>

                            <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 12px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 700,
                                background: order.status === 'cancelled' || order.status === 'failed'
                                    ? 'rgba(239,68,68,0.12)'
                                    : order.status === 'delivered'
                                        ? 'rgba(34,197,94,0.12)'
                                        : 'rgba(201,169,110,0.16)',
                                color: order.status === 'cancelled' || order.status === 'failed'
                                    ? '#ef4444'
                                    : order.status === 'delivered'
                                        ? '#16a34a'
                                        : 'var(--color-accent)',
                            }}>
                                {order.status === 'delivered' ? <CheckCircle2 size={14} /> : <Truck size={14} />}
                                {formatStatusLabel(order.status)}
                            </span>
                        </div>

                        {(order.tracking_number || order.tracking_url) && (
                            <div style={{
                                padding: '12px 14px',
                                borderRadius: 'var(--radius-md)',
                                background: 'var(--color-bg-tertiary)',
                                border: '1px solid var(--color-border)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: 10,
                                fontSize: 13,
                            }}>
                                <span>
                                    Courier Tracking:{' '}
                                    <strong>{order.tracking_number || 'Assigned'}</strong>
                                </span>
                                {order.tracking_url && (
                                    <a
                                        href={order.tracking_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            color: 'var(--color-accent)',
                                            fontWeight: 600,
                                            textDecoration: 'none',
                                        }}
                                    >
                                        Open Courier Tracking <ExternalLink size={13} />
                                    </a>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Unified 7-Stage Delivery Timeline wired to OMS */}
                    <DeliveryTimeline
                        order={order}
                        onRefresh={refreshOrderStatus}
                        onRequestCancel={() => {
                            setCancelProductContext(null);
                            setCancelModalOpen(true);
                        }}
                        refreshing={refreshing}
                        variant="theme"
                    />

                    {/* Timeline & Shipping */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
                        <div style={{
                            background: 'var(--color-bg-secondary)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-lg)',
                            padding: 20,
                        }}>
                            <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Clock size={16} /> Order Updates
                            </h2>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                {(order.status_history && order.status_history.length > 0) ? (
                                    [...order.status_history].reverse().map((h, idx) => (
                                        <div key={idx} style={{ borderLeft: '2px solid var(--color-border)', paddingLeft: 12 }}>
                                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                                                {formatStatusLabel(h.status)}
                                            </div>
                                            {h.note && (
                                                <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                                                    {h.note}
                                                </div>
                                            )}
                                            {h.created_at && (
                                                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>
                                                    {new Date(h.created_at).toLocaleString()}
                                                </div>
                                            )}
                                        </div>
                                    ))
                                ) : (
                                    <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                                        Current status: {formatStatusLabel(order.status)}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div style={{
                            background: 'var(--color-bg-secondary)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-lg)',
                            padding: 20,
                        }}>
                            <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                                <MapPin size={16} /> Delivery Summary
                            </h2>
                            <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                                <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{order.shipping_name}</div>
                                <div>{order.shipping_phone}</div>
                                <div>{order.shipping_address_line_1}</div>
                                {order.shipping_address_line_2 && <div>{order.shipping_address_line_2}</div>}
                                <div>{[order.shipping_city, order.shipping_state, order.shipping_country].filter(Boolean).join(', ')}</div>
                            </div>
                            <div style={{
                                marginTop: 16,
                                paddingTop: 12,
                                borderTop: '1px solid var(--color-border)',
                                fontSize: 14,
                                fontWeight: 700,
                                display: 'flex',
                                justifyContent: 'space-between',
                            }}>
                                <span>Total ({order.payment_method ? order.payment_method.toUpperCase() : 'COD'})</span>
                                <span>৳{Math.round(order.total).toLocaleString()}</span>
                            </div>
                        </div>
                    </div>

                    {/* Items */}
                    <div style={{
                        background: 'var(--color-bg-secondary)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-lg)',
                        padding: 20,
                    }}>
                        <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Package size={16} /> Items ({order.order_items.length})
                        </h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {order.order_items.map((item) => {
                                const canCancelItem = canCustomerRequestCancellation(order).allowed;
                                return (
                                    <div
                                        key={item.id}
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                            gap: 12,
                                            fontSize: 13,
                                            paddingBottom: 10,
                                            borderBottom: '1px solid var(--color-border)',
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontWeight: 600 }}>{item.product_name}</div>
                                            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                                                {item.size ? `Size: ${item.size} · ` : ''}Qty: {item.quantity} × ৳{Math.round(item.unit_price).toLocaleString()}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            {canCancelItem && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setCancelProductContext({
                                                            productId: item.product_id,
                                                            productName: item.size
                                                                ? `${item.product_name} (${item.size})`
                                                                : item.product_name,
                                                        });
                                                        setCancelModalOpen(true);
                                                    }}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '5px 10px',
                                                        borderRadius: 8,
                                                        border: '1px solid rgba(220, 38, 38, 0.35)',
                                                        background: 'rgba(220, 38, 38, 0.08)',
                                                        color: '#ef4444',
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    <XCircle size={12} />
                                                    Request Cancellation
                                                </button>
                                            )}
                                            <div style={{ fontWeight: 700 }}>
                                                ৳{Math.round(item.total_price).toLocaleString()}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <RequestCancellationModal
                        isOpen={cancelModalOpen}
                        onClose={() => {
                            setCancelModalOpen(false);
                            setCancelProductContext(null);
                        }}
                        order={order}
                        productContext={cancelProductContext}
                        useTrackEndpoint={true}
                        guestPhone={phone}
                        onSuccess={(updated) => setOrder(updated)}
                        onExpiredOrLocked={() => void refreshOrderStatus()}
                    />
                </div>
            )}

            <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </div>
    );
}

export default function TrackOrderPage() {
    return (
        <Suspense fallback={
            <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Loader2 size={24} style={{ animation: 'spin 1s linear infinite' }} />
            </div>
        }>
            <TrackOrderContent />
        </Suspense>
    );
}
