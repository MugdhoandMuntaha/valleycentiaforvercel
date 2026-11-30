'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, XCircle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { getUserOrders } from '@/lib/db/queries';
import type { UserOrder } from '@/lib/db/queries/types';
import { canCustomerCancelOrder } from '@/lib/cancellationUtils';
import CancelOrderModal from './CancelOrderModal';

export default function PendingOrdersCancellationCard() {
    const { user } = useAuth();
    const [orders, setOrders] = useState<UserOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [modalOrder, setModalOrder] = useState<UserOrder | null>(null);
    const [cancelledNotice, setCancelledNotice] = useState<string | null>(null);

    const loadOrders = useCallback(async () => {
        if (!user?.id) {
            setOrders([]);
            setLoading(false);
            return;
        }
        try {
            const list = await getUserOrders(user.id);
            setOrders(list);
        } catch {
            // keep existing list
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    useEffect(() => {
        void loadOrders();
    }, [loadOrders]);

    useEffect(() => {
        const hasPending = orders.some((o) => o.status === 'pending');
        if (!user?.id || !hasPending) return;

        const onVisible = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                void loadOrders();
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
    }, [user?.id, orders, loadOrders]);

    const pendingOrders = orders.filter((o) => o.status === 'pending');

    if (!user?.id || loading || (pendingOrders.length === 0 && !cancelledNotice)) {
        return null;
    }

    return (
        <>
            <div
                style={{
                    background: '#fff',
                    borderRadius: 16,
                    padding: '22px 28px',
                    border: '1px solid #f0f0f0',
                    marginBottom: 20,
                    boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        marginBottom: pendingOrders.length > 0 ? 14 : 0,
                        flexWrap: 'wrap',
                    }}
                >
                    <h2
                        style={{
                            fontFamily: "'Outfit', sans-serif",
                            fontSize: 17,
                            fontWeight: 700,
                            color: '#1a1a1a',
                            margin: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <Clock size={17} color="#f59e0b" />
                        Pending Orders ({pendingOrders.length})
                    </h2>
                    <Link
                        href="/account/orders"
                        style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: '#1a1a1a',
                            textDecoration: 'underline',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                        }}
                    >
                        View All Orders <ArrowUpRight size={12} />
                    </Link>
                </div>

                {cancelledNotice && (
                    <div
                        style={{
                            padding: '10px 14px',
                            borderRadius: 10,
                            background: 'rgba(34, 197, 94, 0.09)',
                            border: '1px solid rgba(34, 197, 94, 0.25)',
                            color: '#166534',
                            fontSize: 12,
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: pendingOrders.length > 0 ? 12 : 0,
                            marginTop: pendingOrders.length === 0 ? 12 : 0,
                        }}
                    >
                        <CheckCircle2 size={14} />
                        <span>{cancelledNotice}</span>
                    </div>
                )}

                {pendingOrders.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {pendingOrders.map((ord) => {
                            const elig = canCustomerCancelOrder(ord);
                            return (
                                <div
                                    key={ord.id}
                                    style={{
                                        padding: '12px 16px',
                                        borderRadius: 12,
                                        background: '#fafafa',
                                        border: '1px solid #ededed',
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 12,
                                    }}
                                >
                                    <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                            <Link
                                                href={`/account/orders/${ord.id}`}
                                                style={{
                                                    fontSize: 14,
                                                    fontWeight: 800,
                                                    color: '#1a1a1a',
                                                    textDecoration: 'none',
                                                }}
                                                className="selectable"
                                            >
                                                #{ord.order_number}
                                            </Link>
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    padding: '2px 8px',
                                                    borderRadius: 10,
                                                    background: 'rgba(245, 197, 24, 0.18)',
                                                    color: '#92400e',
                                                }}
                                            >
                                                Pending
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
                                            {ord.order_items?.map((it) => it.product_name).slice(0, 2).join(', ')}
                                            {(ord.order_items?.length || 0) > 2 ? ` +${ord.order_items.length - 2} more` : ''}
                                            {' · '}
                                            <strong style={{ color: '#1a1a1a' }}>৳{Number(ord.total || 0).toLocaleString()}</strong>
                                        </div>
                                    </div>

                                    {elig.allowed && (
                                        <button
                                            type="button"
                                            onClick={() => setModalOrder(ord)}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                padding: '8px 14px',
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
                                            Cancel
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <CancelOrderModal
                isOpen={Boolean(modalOrder)}
                onClose={() => setModalOrder(null)}
                order={modalOrder}
                onSuccess={(updated) => {
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                    setCancelledNotice(`Order #${updated.order_number} has been cancelled.`);
                }}
                onExpiredOrLocked={() => void loadOrders()}
            />
        </>
    );
}
