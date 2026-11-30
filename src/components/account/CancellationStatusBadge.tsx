'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import type { OrderCancellationRequest } from '@/lib/db/queries/types';
import { formatCountdownRemaining } from '@/lib/cancellationUtils';

interface CancellationStatusBadgeProps {
    cancellationRequest: OrderCancellationRequest;
    onExpired?: () => void;
    compact?: boolean;
}

export default function CancellationStatusBadge({
    cancellationRequest,
    onExpired,
    compact = false,
}: CancellationStatusBadgeProps) {
    const [nowMs, setNowMs] = useState<number>(() => Date.now());
    const expiredFiredRef = useRef(false);

    useEffect(() => {
        if (cancellationRequest.status !== 'pending' || !cancellationRequest.deadline_at) return;
        expiredFiredRef.current = false;

        const timer = window.setInterval(() => {
            const current = Date.now();
            setNowMs(current);
            const info = formatCountdownRemaining(cancellationRequest.deadline_at, current);
            if (info.expired && !expiredFiredRef.current) {
                expiredFiredRef.current = true;
                if (onExpired) onExpired();
            }
        }, 1000);

        return () => window.clearInterval(timer);
    }, [cancellationRequest.status, cancellationRequest.deadline_at, onExpired]);

    if (cancellationRequest.status !== 'pending') return null;

    const countdown = formatCountdownRemaining(cancellationRequest.deadline_at, nowMs);

    if (compact) {
        return (
            <span
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    color: '#92400e',
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                }}
                title={
                    cancellationRequest.reason
                        ? `Cancellation reason: ${cancellationRequest.reason}`
                        : undefined
                }
            >
                <Clock size={12} />
                Cancel Requested · {countdown.label}
            </span>
        );
    }

    return (
        <div
            style={{
                padding: '12px 16px',
                borderRadius: 12,
                marginBottom: 16,
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                color: '#92400e',
                fontSize: 13,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: '1 1 240px' }}>
                <Clock size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                <div>
                    <div style={{ fontWeight: 700 }}>
                        Cancellation Request Submitted (Awaiting OMS Review)
                    </div>
                    {cancellationRequest.reason && (
                        <div style={{ fontSize: 12, marginTop: 2, opacity: 0.95 }}>
                            Reason: &ldquo;{cancellationRequest.reason}&rdquo;
                            {cancellationRequest.product_name
                                ? ` · Item: ${cancellationRequest.product_name}`
                                : ''}
                        </div>
                    )}
                </div>
            </div>
            <div
                style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    background: '#1a1a1a',
                    color: '#f5c518',
                    fontSize: 12,
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                }}
            >
                Auto-cancels in {countdown.label}
            </div>
        </div>
    );
}
