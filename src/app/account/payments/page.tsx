'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    CreditCard, ExternalLink, Loader2,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { getUserPayments } from '@/lib/db/queries';
import type { UserPayment } from '@/lib/db/queries';
import AccountPageHeading from '@/components/account/AccountPageHeading';

export default function AccountPaymentsPage() {
    const { user } = useAuth();
    const [payments, setPayments] = useState<UserPayment[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const fetchPayments = async () => {
            if (!user?.id) {
                if (active) setLoading(false);
                return;
            }
            try {
                const data = await getUserPayments(user.id);
                if (active) setPayments(data);
            } catch {
                if (active) setPayments([]);
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchPayments();
        return () => {
            active = false;
        };
    }, [user?.id]);

    const getStatusBadge = (status: string) => {
        switch (status.toLowerCase()) {
            case 'captured':
            case 'success':
            case 'paid':
                return { bg: 'rgba(34, 197, 94, 0.1)', color: '#16a34a', border: '#bbf7d0', label: 'Captured' };
            case 'pending':
            case 'authorized':
                return { bg: 'rgba(245, 197, 24, 0.15)', color: '#b45309', border: '#fde68a', label: 'Pending' };
            case 'refunded':
            case 'partially_refunded':
                return { bg: 'rgba(100, 116, 139, 0.1)', color: '#475569', border: '#cbd5e1', label: 'Refunded' };
            case 'cancelled':
                return { bg: 'rgba(100, 116, 139, 0.1)', color: '#475569', border: '#cbd5e1', label: 'Cancelled' };
            case 'unpaid':
                return { bg: 'rgba(245, 197, 24, 0.15)', color: '#b45309', border: '#fde68a', label: 'Unpaid' };
            case 'failed':
            default:
                return { bg: 'rgba(239, 68, 68, 0.1)', color: '#dc2626', border: '#fecaca', label: 'Failed' };
        }
    };

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <AccountPageHeading title="Digital Payment Transactions" />

            <div style={{
                background: '#fff', borderRadius: 16, padding: '24px 28px',
                border: '1px solid #f0f0f0', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            }}>
                {loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0' }}>
                        <Loader2 size={28} color="#f5c518" style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
                        <span style={{ fontSize: 14, color: '#888' }}>Loading transactions...</span>
                    </div>
                ) : payments.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 16px' }}>
                        <div style={{
                            width: 64, height: 64, borderRadius: '50%', background: '#fafafa',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
                        }}>
                            <CreditCard size={32} color="#ccc" />
                        </div>
                        <h2 style={{ fontSize: 16, fontWeight: 700, color: '#1a1a1a', margin: '0 0 6px' }}>No payment records yet</h2>
                        <p style={{ fontSize: 13, color: '#999', margin: '0 0 20px', maxWidth: 360, marginInline: 'auto' }}>
                            Your digital payments made via SSLCommerz, Cards, bKash, or Nagad will appear here.
                        </p>
                    </div>
                ) : (
                    <div>
                        {/* Desktop Table View */}
                        <div className="account-payments-table-wrap" style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: 620 }}>
                                <thead>
                                    <tr style={{ borderBottom: '1.5px solid #eee' }}>
                                        <th style={thStyle}>Date & Time</th>
                                        <th style={thStyle}>Transaction Ref</th>
                                        <th style={thStyle}>Order #</th>
                                        <th style={thStyle}>Channel</th>
                                        <th style={thStyle}>Amount</th>
                                        <th style={thStyle}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {payments.map((p) => {
                                        const badge = getStatusBadge(p.payment_status);
                                        return (
                                            <tr key={p.id} style={{ borderBottom: '1px solid #f5f5f5', transition: 'background 0.15s ease' }} className="account-table-row">
                                                <td style={tdStyle}>
                                                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1a1a1a' }}>
                                                        {new Date(p.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                                    </div>
                                                    <div style={{ fontSize: 11, color: '#888', marginTop: 1 }}>
                                                        {new Date(p.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                                    </div>
                                                </td>

                                                <td style={tdStyle}>
                                                    <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: '#1a1a1a' }} className="selectable">
                                                        {p.transaction_id}
                                                    </div>
                                                    {p.val_id && (
                                                        <div style={{ fontSize: 11, color: '#888' }} className="selectable">
                                                            Val: {p.val_id}
                                                        </div>
                                                    )}
                                                </td>

                                                <td style={tdStyle}>
                                                    <Link
                                                        href={`/account/orders/${p.order_id}`}
                                                        style={{
                                                            display: 'inline-flex', alignItems: 'center', gap: 4,
                                                            fontSize: 13, fontWeight: 700, color: '#0891b2', textDecoration: 'none',
                                                        }}
                                                    >
                                                        <span>#{p.order_number}</span>
                                                        <ExternalLink size={12} />
                                                    </Link>
                                                </td>

                                                <td style={tdStyle}>
                                                    <span style={{
                                                        display: 'inline-block', fontSize: 12, fontWeight: 700, color: '#333',
                                                        background: '#f2f2f0', padding: '3px 8px', borderRadius: 6,
                                                    }}>
                                                        {p.payment_method.toUpperCase()}
                                                    </span>
                                                </td>

                                                <td style={tdStyle}>
                                                    <span style={{ fontSize: 14, fontWeight: 800, color: '#1a1a1a' }}>
                                                        ৳{Number(p.amount).toLocaleString()}
                                                    </span>
                                                </td>

                                                <td style={tdStyle}>
                                                    <span style={{
                                                        fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 8,
                                                        background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`,
                                                    }}>
                                                        {badge.label}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            <style>{`
                .account-table-row:hover {
                    background: #fafaf8;
                }
            `}</style>
        </motion.div>
    );
}

const thStyle: React.CSSProperties = {
    padding: '12px 14px',
    fontSize: 11,
    fontWeight: 700,
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
};

const tdStyle: React.CSSProperties = {
    padding: '14px',
    verticalAlign: 'middle',
};

