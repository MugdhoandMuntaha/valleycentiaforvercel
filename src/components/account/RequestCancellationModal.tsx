'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, Loader2, Clock, Send } from 'lucide-react';
import type { UserOrder } from '@/lib/db/queries/types';
import {
    CANCELLATION_PRESET_REASONS,
    DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES,
    canCustomerRequestCancellation,
} from '@/lib/cancellationUtils';
import { useOverlayHistory } from '@/hooks/useOverlayHistory';

export interface CancellationProductContext {
    productId?: string | null;
    productName?: string | null;
}

export interface RequestCancellationModalProps {
    isOpen: boolean;
    onClose: () => void;
    order: UserOrder | null;
    productContext?: CancellationProductContext | null;
    useTrackEndpoint?: boolean;
    guestPhone?: string | null;
    autoCancelMinutes?: number;
    onSuccess?: (updatedOrder: UserOrder) => void;
    onExpiredOrLocked?: () => void;
}

export default function RequestCancellationModal({
    isOpen,
    onClose,
    order,
    productContext = null,
    useTrackEndpoint = false,
    guestPhone = null,
    autoCancelMinutes = DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES,
    onSuccess,
    onExpiredOrLocked,
}: RequestCancellationModalProps) {
    const [selectedPreset, setSelectedPreset] = useState<string>('');
    const [reason, setReason] = useState<string>('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useOverlayHistory({
        isOpen,
        onClose,
        overlayId: `request-cancellation-${order?.id || 'modal'}`,
    });

    useEffect(() => {
        if (isOpen) {
            setSelectedPreset('');
            setReason('');
            setError(null);
        }
    }, [isOpen, order?.id, productContext?.productId]);

    if (!isOpen || !order || typeof document === 'undefined') return null;

    const eligibility = canCustomerRequestCancellation(order);

    const handleSelectPreset = (preset: string) => {
        setSelectedPreset(preset);
        setReason(preset);
        setError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = reason.trim();
        if (trimmed.length < 5) {
            setError('Please tell us why you want to cancel (at least 5 characters).');
            return;
        }
        if (!eligibility.allowed) {
            setError(eligibility.message || 'This order can no longer be cancelled.');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            const endpoint = useTrackEndpoint
                ? '/api/orders/track/cancel-request'
                : `/api/orders/${encodeURIComponent(order.id)}/cancel-request`;

            const payload = useTrackEndpoint
                ? {
                      orderNumber: order.order_number,
                      phone: guestPhone || order.shipping_phone || '',
                      reason: trimmed,
                      productId: productContext?.productId || null,
                      productName: productContext?.productName || null,
                  }
                : {
                      reason: trimmed,
                      productId: productContext?.productId || null,
                      productName: productContext?.productName || null,
                  };

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const json = (await res.json().catch(() => ({}))) as {
                error?: string;
                order?: UserOrder;
            };

            if (!res.ok) {
                setError(json.error || 'Could not submit cancellation request.');
                if (res.status === 409 && onExpiredOrLocked) {
                    onExpiredOrLocked();
                }
                return;
            }

            if (json.order && onSuccess) {
                onSuccess(json.order);
            }
            onClose();
        } catch {
            setError('Network error while submitting cancellation request. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-req-modal-title"
            onClick={() => {
                if (!submitting) onClose();
            }}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(10, 10, 12, 0.62)',
                backdropFilter: 'blur(4px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                fontFamily: "'Inter', sans-serif",
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: 480,
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    background: '#ffffff',
                    color: '#1a1a1a',
                    borderRadius: 18,
                    border: '1px solid #ecece8',
                    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.24)',
                    padding: '24px 24px 20px',
                }}
            >
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
                    <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#9a6b00', textTransform: 'uppercase', letterSpacing: 0.7 }}>
                            Order #{order.order_number}
                        </div>
                        <h3
                            id="cancel-req-modal-title"
                            style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: 20,
                                fontWeight: 800,
                                margin: '4px 0 0',
                                color: '#1a1a1a',
                            }}
                        >
                            Request Order Cancellation
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        aria-label="Close cancellation popup"
                        style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            border: '1px solid #e5e5e5',
                            background: '#fafafa',
                            color: '#555',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                        }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Product context if triggered from a product */}
                {productContext?.productName && (
                    <div
                        style={{
                            padding: '8px 12px',
                            borderRadius: 10,
                            background: '#f8f8f5',
                            border: '1px solid #e8e8e2',
                            fontSize: 12,
                            fontWeight: 600,
                            color: '#333',
                            marginBottom: 12,
                        }}
                    >
                        Selected Product: <strong>{productContext.productName}</strong>
                    </div>
                )}

                {/* Pending / OMS SLA notice */}
                <div
                    style={{
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: 'rgba(245, 197, 24, 0.12)',
                        border: '1px solid rgba(245, 197, 24, 0.45)',
                        color: '#6b4f00',
                        fontSize: 12,
                        lineHeight: 1.5,
                        display: 'flex',
                        gap: 10,
                        alignItems: 'flex-start',
                        marginBottom: 16,
                    }}
                >
                    <Clock size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                    <div>
                        Available only while your order is <strong>Pending</strong>. Once submitted, our OMS team has{' '}
                        <strong>{autoCancelMinutes} minutes</strong> to review it — if that time limit expires, your order will be{' '}
                        <strong>automatically cancelled</strong>. Once an order is confirmed, cancellation requests are locked.
                    </div>
                </div>

                {!eligibility.allowed ? (
                    <div
                        style={{
                            padding: '12px 14px',
                            borderRadius: 10,
                            background: 'rgba(239, 68, 68, 0.08)',
                            border: '1px solid rgba(239, 68, 68, 0.28)',
                            color: '#b91c1c',
                            fontSize: 13,
                            fontWeight: 600,
                            marginBottom: 16,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <AlertTriangle size={16} />
                        <span>{eligibility.message}</span>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <div style={{ marginBottom: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#333', marginBottom: 8 }}>
                                Why do you want to cancel this order?
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {CANCELLATION_PRESET_REASONS.map((preset) => {
                                    const active = selectedPreset === preset;
                                    return (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => handleSelectPreset(preset)}
                                            style={{
                                                padding: '6px 10px',
                                                borderRadius: 999,
                                                border: active ? '1px solid #1a1a1a' : '1px solid #e2e2dd',
                                                background: active ? '#1a1a1a' : '#f8f8f5',
                                                color: active ? '#f5c518' : '#333',
                                                fontSize: 11,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                transition: 'all 0.15s ease',
                                            }}
                                        >
                                            {preset}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div style={{ marginBottom: 14 }}>
                            <label
                                htmlFor="cancellation-reason-input"
                                style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#333', marginBottom: 6 }}
                            >
                                Cancellation Reason *
                            </label>
                            <textarea
                                id="cancellation-reason-input"
                                value={reason}
                                onChange={(e) => {
                                    setReason(e.target.value);
                                    if (selectedPreset && e.target.value !== selectedPreset) {
                                        setSelectedPreset('');
                                    }
                                }}
                                rows={3}
                                maxLength={500}
                                required
                                placeholder="Please explain why you want to cancel this order..."
                                style={{
                                    width: '100%',
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    border: '1px solid #d8d8d2',
                                    background: '#ffffff',
                                    color: '#1a1a1a',
                                    fontSize: 13,
                                    fontFamily: "'Inter', sans-serif",
                                    resize: 'vertical',
                                    outline: 'none',
                                    boxSizing: 'border-box',
                                }}
                            />
                            <div style={{ textAlign: 'right', fontSize: 11, color: '#888', marginTop: 4 }}>
                                {reason.trim().length}/500
                            </div>
                        </div>

                        {error && (
                            <div
                                style={{
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    background: 'rgba(239, 68, 68, 0.08)',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    color: '#b91c1c',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    marginBottom: 14,
                                }}
                            >
                                {error}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={submitting}
                                style={{
                                    padding: '10px 16px',
                                    borderRadius: 10,
                                    border: '1px solid #e2e2dd',
                                    background: '#f8f8f5',
                                    color: '#444',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Keep Order
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    padding: '10px 18px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: '#dc2626',
                                    color: '#ffffff',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    cursor: submitting ? 'wait' : 'pointer',
                                    opacity: submitting ? 0.75 : 1,
                                }}
                            >
                                {submitting ? (
                                    <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                                ) : (
                                    <Send size={14} />
                                )}
                                {submitting ? 'Submitting...' : 'Submit Cancellation Request'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>,
        document.body
    );
}
