'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { XCircle, ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import type { UserOrder } from '@/lib/db/queries/types';
import { canCustomerRequestCancellation } from '@/lib/cancellationUtils';
import CancellationStatusBadge from '@/components/account/CancellationStatusBadge';
import RequestCancellationModal from '@/components/account/RequestCancellationModal';

interface PendingProductCancelBannerProps {
    productId: string;
    productName: string;
}

export default function PendingProductCancelBanner({
    productId,
    productName,
}: PendingProductCancelBannerProps) {
    const { user } = useAuth();
    const [pendingOrders, setPendingOrders] = useState<UserOrder[]>([]);
    const [slaMinutes, setSlaMinutes] = useState<number>(30);
    const [modalOrder, setModalOrder] = useState<UserOrder | null>(null);

    const loadPendingOrders = useCallback(async () => {
        if (!user?.id || !productId) {
            setPendingOrders([]);
            return;
        }
        try {
            const res = await fetch(
                `/api/orders/pending-by-product?productId=${encodeURIComponent(productId)}`,
                { cache: 'no-store' }
            );
            if (!res.ok) return;
            const json = (await res.json()) as {
                pendingOrders?: UserOrder[];
                cancelWindowMinutes?: number;
            };
            if (Array.isArray(json.pendingOrders)) {
                setPendingOrders(json.pendingOrders);
            }
            if (typeof json.cancelWindowMinutes === 'number') {
                setSlaMinutes(json.cancelWindowMinutes);
            }
        } catch {
            // fail quietly so product shopping flow is never disrupted
        }
    }, [user?.id, productId]);

    useEffect(() => {
        void loadPendingOrders();
    }, [loadPendingOrders]);

    useEffect(() => {
        if (!user?.id || pendingOrders.length === 0) return;
        const onVisible = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                void loadPendingOrders();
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
    }, [user?.id, pendingOrders.length, loadPendingOrders]);

    if (!user?.id || pendingOrders.length === 0) {
        return null;
    }

    return (
        <>
            <div
                style={{
                    marginTop: 14,
                    marginBottom: 14,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: '#fffaf0',
                    border: '1px solid #f5d680',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                }}
            >
                {pendingOrders.map((ord) => {
                    const elig = canCustomerRequestCancellation(ord);
                    return (
                        <div
                            key={ord.id}
                            style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                            }}
                        >
                            <div style={{ fontSize: 12, color: '#3b2e00', lineHeight: 1.4 }}>
                                <strong>Pending Order #{ord.order_number}</strong> includes this product.{' '}
                                <Link
                                    href={`/account/orders/${ord.id}`}
                                    style={{
                                        color: '#1a1a1a',
                                        fontWeight: 700,
                                        textDecoration: 'underline',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 2,
                                    }}
                                >
                                    Track <ArrowUpRight size={11} />
                                </Link>
                            </div>

                            {ord.cancellation_request?.status === 'pending' ? (
                                <CancellationStatusBadge
                                    cancellationRequest={ord.cancellation_request}
                                    onExpired={loadPendingOrders}
                                    compact
                                />
                            ) : elig.allowed ? (
                                <button
                                    type="button"
                                    onClick={() => setModalOrder(ord)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        padding: '7px 12px',
                                        borderRadius: 8,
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
                                    Request Cancellation
                                </button>
                            ) : null}
                        </div>
                    );
                })}
            </div>

            <RequestCancellationModal
                isOpen={Boolean(modalOrder)}
                onClose={() => setModalOrder(null)}
                order={modalOrder}
                productContext={{ productId, productName }}
                autoCancelMinutes={slaMinutes}
                onSuccess={(updatedOrder) => {
                    setPendingOrders((prev) =>
                        prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
                    );
                }}
                onExpiredOrLocked={() => void loadPendingOrders()}
            />
        </>
    );
}
