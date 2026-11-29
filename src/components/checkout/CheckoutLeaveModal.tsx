'use client';

import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X, ShoppingBag } from 'lucide-react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { CHECKOUT_LEAVE_WARNING_COPY } from '@/lib/checkoutLeaveGuard';

export interface CheckoutLeaveModalProps {
    isOpen: boolean;
    itemCount: number;
    grandTotal: number;
    onStay: () => void;
    onConfirmLeave: () => void;
}

export default function CheckoutLeaveModal({
    isOpen,
    itemCount,
    grandTotal,
    onStay,
    onConfirmLeave,
}: CheckoutLeaveModalProps) {
    const stayBtnRef = useRef<HTMLButtonElement | null>(null);

    useBodyScrollLock(isOpen);

    useEffect(() => {
        if (!isOpen) return;
        const timer = requestAnimationFrame(() => {
            stayBtnRef.current?.focus({ preventScroll: true });
        });
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onStay();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            cancelAnimationFrame(timer);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onStay]);

    if (!isOpen) return null;

    return (
        <div
            data-checkout-leave-modal="true"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="co-leave-modal-title"
            aria-describedby="co-leave-modal-desc"
            onClick={onStay}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(10, 10, 11, 0.62)',
                backdropFilter: 'blur(4px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1200,
                padding: '20px',
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    position: 'relative',
                    background: '#ffffff',
                    borderRadius: '18px',
                    padding: '28px 24px 24px',
                    maxWidth: '420px',
                    width: '100%',
                    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.28)',
                    border: '1px solid #ecebe6',
                    textAlign: 'center',
                    fontFamily: "'Inter', sans-serif",
                }}
            >
                <button
                    type="button"
                    onClick={onStay}
                    aria-label="Close warning and complete checkout"
                    style={{
                        position: 'absolute',
                        top: '14px',
                        right: '14px',
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        border: '1px solid #ecece7',
                        background: '#fafaf8',
                        color: '#666',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                    }}
                >
                    <X size={16} />
                </button>

                <div
                    style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: '14px',
                        margin: '0 auto 14px',
                        background: 'rgba(245, 197, 24, 0.16)',
                        border: '1px solid rgba(245, 197, 24, 0.4)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <AlertTriangle size={26} color="#d97706" />
                </div>

                <h3
                    id="co-leave-modal-title"
                    style={{
                        fontFamily: "'Outfit', sans-serif",
                        fontSize: '19px',
                        fontWeight: 800,
                        color: '#1a1a1a',
                        margin: '0 0 8px',
                    }}
                >
                    {CHECKOUT_LEAVE_WARNING_COPY.title}
                </h3>

                <p
                    id="co-leave-modal-desc"
                    style={{
                        fontSize: '13.5px',
                        lineHeight: 1.55,
                        color: '#52525b',
                        margin: '0 0 16px',
                    }}
                >
                    {CHECKOUT_LEAVE_WARNING_COPY.description}
                </p>

                <div
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        padding: '7px 14px',
                        borderRadius: '9999px',
                        background: '#f8f7f3',
                        border: '1px solid #e7e5dc',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        color: '#1a1a1a',
                        marginBottom: '20px',
                    }}
                >
                    <ShoppingBag size={14} color="#b48a28" />
                    <span>
                        {itemCount} {itemCount === 1 ? 'item' : 'items'} · ৳{grandTotal.toLocaleString()}
                    </span>
                </div>

                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                    }}
                >
                    <button
                        ref={stayBtnRef}
                        type="button"
                        onClick={onStay}
                        style={{
                            width: '100%',
                            padding: '12px 16px',
                            borderRadius: '11px',
                            border: 'none',
                            background: 'linear-gradient(135deg, #f5c518, #e6b800)',
                            color: '#1a1a1a',
                            fontSize: '14px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            boxShadow: '0 4px 14px rgba(245, 197, 24, 0.3)',
                        }}
                    >
                        {CHECKOUT_LEAVE_WARNING_COPY.stayLabel}
                    </button>

                    <button
                        type="button"
                        onClick={onConfirmLeave}
                        style={{
                            width: '100%',
                            padding: '11px 16px',
                            borderRadius: '11px',
                            border: '1px solid #e4e4e7',
                            background: '#ffffff',
                            color: '#dc2626',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        {CHECKOUT_LEAVE_WARNING_COPY.leaveLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
