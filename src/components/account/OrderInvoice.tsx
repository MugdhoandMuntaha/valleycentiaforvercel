'use client';

import React from 'react';
import Link from 'next/link';
import {
    Wallet, CheckCircle2, AlertCircle, MapPin,
    Phone, ShoppingBag, Tag, Printer, XCircle,
} from 'lucide-react';
import type { UserOrder } from '@/lib/db/queries';
import { formatMoney, resolvePaymentBanner } from './invoiceUtils';
import { canCustomerRequestCancellation } from '@/lib/cancellationUtils';

export interface OrderInvoiceProps {
    order: UserOrder;
    showPrintButton?: boolean;
    onRequestProductCancel?: (item: { productId: string; productName: string }) => void;
}

export default function OrderInvoice({ order, showPrintButton = true, onRequestProductCancel }: OrderInvoiceProps) {
    const canCancelItem = Boolean(
        onRequestProductCancel && order && canCustomerRequestCancellation(order).allowed
    );
    if (!order) return null;

    const orderDate = new Date(order.created_at).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    });

    // Payment state evaluation via centralized helper
    const banner = resolvePaymentBanner(
        order.status,
        order.payment_status,
        order.payment_method,
        order.transaction_id,
        order.cancellation_reason
    );

    // Arithmetic mismatch check
    const subtotal = Number(order.subtotal || 0);
    const discount = Number(order.discount_amount || 0);
    const shipping = Number(order.shipping_cost || 0);
    const tax = Number(order.tax || 0);
    const storedTotal = Number(order.total || 0);
    const computedTotal = Math.max(0, subtotal - discount + shipping + tax);

    if (computedTotal !== storedTotal) {
        console.warn(
            `[OrderInvoice] Total mismatch for #${order.order_number}: computed=${computedTotal}, stored=${storedTotal}. Showing stored total.`
        );
    }

    const handlePrint = () => {
        if (typeof window !== 'undefined') {
            window.print();
        }
    };

    return (
        <div className="order-invoice-container" style={{ width: '100%', maxWidth: '860px', margin: '0 0 32px' }}>
            {/* Action Bar (Print button) */}
            {showPrintButton && (
                <div
                    className="no-print"
                    style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        marginBottom: '12px',
                    }}
                >
                    <button
                        type="button"
                        onClick={handlePrint}
                        aria-label="Print or save order invoice as PDF"
                        className="invoice-print-btn"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '9px 18px',
                            background: '#ffffff',
                            border: '1.5px solid #e5e5e5',
                            borderRadius: '10px',
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#1a1a1a',
                            cursor: 'pointer',
                            fontFamily: "'Inter', sans-serif",
                            transition: 'all 0.15s ease',
                            boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                        }}
                    >
                        <Printer size={16} color="#1a1a1a" />
                        <span>Print / Save as PDF</span>
                    </button>
                </div>
            )}

            {/* Printable Invoice Card */}
            <div
                id="printable-order-invoice"
                style={{
                    background: '#ffffff',
                    borderRadius: '16px',
                    border: '1px solid #e8e8e5',
                    boxShadow: '0 2px 14px rgba(0,0,0,0.04)',
                    overflow: 'hidden',
                    position: 'relative',
                    color: '#1a1a1a',
                    fontFamily: "'Inter', sans-serif",
                }}
            >
                {/* 1. Brand Header */}
                <div
                    className="invoice-header"
                    style={{
                        padding: '24px 28px',
                        borderBottom: '1px solid #f2f2ee',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '16px',
                        flexWrap: 'wrap',
                    }}
                >
                    <div>
                        <div
                            style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '22px',
                                fontWeight: 800,
                                color: '#1a1a1a',
                                letterSpacing: '-0.5px',
                            }}
                        >
                            VALLEY<span style={{ color: '#f5c518' }}>CENTIA</span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#888', marginTop: '2px', fontWeight: 500 }}>
                            Invoice
                        </div>
                    </div>

                    <div className="invoice-meta" style={{ textAlign: 'right' }}>
                        <div
                            style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                color: '#888',
                                textTransform: 'uppercase',
                                letterSpacing: '1px',
                            }}
                        >
                            ORDER NO.
                        </div>
                        <div
                            style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '16px',
                                fontWeight: 800,
                                color: '#1a1a1a',
                                marginTop: '2px',
                            }}
                        >
                            <span className="selectable">{order.order_number}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#888', marginTop: '2px' }}>
                            {orderDate}
                        </div>
                    </div>
                </div>

                {/* 2. Payment Banner */}
                <div style={{ padding: '16px 28px 4px' }}>
                    {banner.kind === 'cod' ? (
                        <div
                            className="invoice-payment-banner invoice-banner-cod"
                            style={{
                                padding: '12px 16px',
                                background: 'rgba(245, 197, 24, 0.08)',
                                border: '1px solid rgba(245, 197, 24, 0.3)',
                                borderRadius: '10px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Wallet size={16} color="#d97706" style={{ flexShrink: 0 }} />
                                <span style={{ fontSize: '13px', fontWeight: 700, color: '#92400e' }}>
                                    {banner.title}
                                </span>
                            </div>
                            <span style={{ fontSize: '12px', fontWeight: 500, color: '#78350f' }}>
                                {banner.subtitle}
                            </span>
                        </div>
                    ) : banner.kind === 'paid' ? (
                        <div
                            className="invoice-payment-banner invoice-banner-paid"
                            style={{
                                padding: '12px 16px',
                                background: 'rgba(34, 197, 94, 0.08)',
                                border: '1px solid rgba(34, 197, 94, 0.3)',
                                borderRadius: '10px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <CheckCircle2 size={16} color="#16a34a" style={{ flexShrink: 0 }} />
                                <span style={{ fontSize: '13px', fontWeight: 700, color: '#166534' }}>
                                    {banner.title}
                                </span>
                            </div>
                            <span
                                className="selectable"
                                style={{
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    fontFamily: 'monospace',
                                    color: '#15803d',
                                }}
                            >
                                {banner.subtitle}
                            </span>
                        </div>
                    ) : banner.kind === 'cancelled' || banner.kind === 'refunded' || banner.kind === 'failed' ? (
                        <div
                            className="invoice-payment-banner invoice-banner-cancelled"
                            style={{
                                padding: '12px 16px',
                                background: 'rgba(239, 68, 68, 0.08)',
                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                borderRadius: '10px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <AlertCircle size={16} color="#dc2626" style={{ flexShrink: 0 }} />
                                <span style={{ fontSize: '13px', fontWeight: 700, color: '#991b1b' }}>
                                    {banner.title}
                                </span>
                            </div>
                            <span style={{ fontSize: '12px', color: '#b91c1c' }}>
                                {banner.subtitle}
                            </span>
                        </div>
                    ) : (
                        <div
                            className="invoice-payment-banner invoice-banner-pending"
                            style={{
                                padding: '12px 16px',
                                background: '#fafafa',
                                border: '1px solid #e5e5e5',
                                borderRadius: '10px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                            }}
                        >
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#444' }}>
                                {banner.title}
                            </span>
                            <span style={{ fontSize: '12px', color: '#888' }}>
                                {banner.subtitle}
                            </span>
                        </div>
                    )}
                </div>

                {/* 3. Delivery Address */}
                <div style={{ padding: '20px 28px', borderBottom: '1px solid #f2f2ee' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                        <MapPin size={15} color="#f5c518" style={{ flexShrink: 0 }} />
                        <span
                            style={{
                                fontSize: '12px',
                                fontWeight: 800,
                                color: '#1a1a1a',
                                textTransform: 'uppercase',
                                letterSpacing: '0.6px',
                            }}
                        >
                            DELIVERY ADDRESS
                        </span>
                    </div>

                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#1a1a1a', marginBottom: '4px' }}>
                        <span className="selectable">{order.shipping_name || 'Customer'}</span>
                    </div>

                    <div
                        className="selectable"
                        style={{
                            fontSize: '13px',
                            color: '#444444',
                            lineHeight: 1.6,
                        }}
                    >
                        {order.shipping_address_line_1 && <div>{order.shipping_address_line_1}</div>}
                        {order.shipping_address_line_2 && <div>{order.shipping_address_line_2}</div>}
                        <div>
                            {[
                                order.shipping_city,
                                order.shipping_state,
                                order.shipping_postal_code,
                                order.shipping_country,
                            ]
                                .filter(Boolean)
                                .join(', ')}
                        </div>
                    </div>

                    {order.shipping_phone && (
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                marginTop: '6px',
                                fontSize: '12px',
                                color: '#666',
                            }}
                        >
                            <Phone size={13} color="#888" />
                            <span className="selectable">{order.shipping_phone}</span>
                        </div>
                    )}
                </div>

                {/* 4. Order Items */}
                <div style={{ padding: '20px 28px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px' }}>
                        <ShoppingBag size={15} color="#f5c518" style={{ flexShrink: 0 }} />
                        <span
                            style={{
                                fontSize: '12px',
                                fontWeight: 800,
                                color: '#1a1a1a',
                                textTransform: 'uppercase',
                                letterSpacing: '0.6px',
                            }}
                        >
                            ORDER ITEMS
                        </span>
                    </div>

                    {/* Table View (Desktop & Tablet) */}
                    <div className="invoice-table-desktop">
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 60px 90px 100px',
                                padding: '8px 0',
                                borderBottom: '2px solid #1a1a1a',
                                fontSize: '11px',
                                fontWeight: 800,
                                color: '#777',
                                textTransform: 'uppercase',
                                letterSpacing: '0.6px',
                            }}
                        >
                            <span>ITEM</span>
                            <span style={{ textAlign: 'center' }}>QTY</span>
                            <span style={{ textAlign: 'right' }}>PRICE</span>
                            <span style={{ textAlign: 'right' }}>TOTAL</span>
                        </div>

                        {order.order_items?.map((item, idx) => (
                            <div
                                key={item.id || idx}
                                className="invoice-table-row"
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 60px 90px 100px',
                                    padding: '14px 0',
                                    borderBottom:
                                        idx < (order.order_items?.length || 0) - 1
                                            ? '1px solid #f2f2ee'
                                            : 'none',
                                    alignItems: 'center',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    {item.product_slug ? (
                                        <Link
                                            href={`/product/${item.product_slug}`}
                                            style={{
                                                fontSize: '13px',
                                                fontWeight: 700,
                                                color: '#1a1a1a',
                                                textDecoration: 'none',
                                            }}
                                        >
                                            {item.product_name}
                                        </Link>
                                    ) : (
                                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#1a1a1a' }}>
                                            {item.product_name}
                                        </span>
                                    )}
                                    {item.size && (
                                        <span
                                            className="invoice-size-chip"
                                            style={{
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                color: '#666',
                                                background: '#f2f2ee',
                                                padding: '2px 8px',
                                                borderRadius: '4px',
                                                display: 'inline-block',
                                            }}
                                        >
                                            {item.size}
                                        </span>
                                    )}
                                    {canCancelItem && onRequestProductCancel && (
                                        <button
                                            type="button"
                                            className="no-print"
                                            onClick={() =>
                                                onRequestProductCancel({
                                                    productId: item.product_id,
                                                    productName: item.size
                                                        ? `${item.product_name} (${item.size})`
                                                        : item.product_name,
                                                })
                                            }
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '3px 8px',
                                                borderRadius: '6px',
                                                border: '1px solid rgba(220, 38, 38, 0.35)',
                                                background: '#fff5f5',
                                                color: '#dc2626',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <XCircle size={11} />
                                            Request Cancellation
                                        </button>
                                    )}
                                </div>
                                <span style={{ fontSize: '13px', color: '#444', textAlign: 'center' }}>
                                    {item.quantity}
                                </span>
                                <span style={{ fontSize: '13px', color: '#444', textAlign: 'right' }}>
                                    {formatMoney(item.unit_price)}
                                </span>
                                <span
                                    style={{
                                        fontSize: '14px',
                                        fontWeight: 800,
                                        color: '#1a1a1a',
                                        textAlign: 'right',
                                    }}
                                >
                                    {formatMoney(item.total_price)}
                                </span>
                            </div>
                        ))}
                    </div>

                    {/* Stacked Cards View (Mobile <= 600px) */}
                    <div className="invoice-table-mobile">
                        {order.order_items?.map((item, idx) => (
                            <div
                                key={item.id || idx}
                                className="invoice-table-row invoice-mobile-row"
                                style={{
                                    padding: '12px 0',
                                    borderBottom:
                                        idx < (order.order_items?.length || 0) - 1
                                            ? '1px solid #f2f2ee'
                                            : 'none',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#1a1a1a', lineHeight: 1.4 }}>
                                            {item.product_name}
                                        </div>
                                        {item.size && (
                                            <span
                                                className="invoice-size-chip"
                                                style={{
                                                    fontSize: '10px',
                                                    fontWeight: 600,
                                                    color: '#666',
                                                    background: '#f2f2ee',
                                                    padding: '1px 6px',
                                                    borderRadius: '4px',
                                                    display: 'inline-block',
                                                    marginTop: '4px',
                                                }}
                                            >
                                                {item.size}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#1a1a1a', textAlign: 'right' }}>
                                        {formatMoney(item.total_price)}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                                    <div style={{ fontSize: '12px', color: '#777' }}>
                                        Qty: {item.quantity} × {formatMoney(item.unit_price)}
                                    </div>
                                    {canCancelItem && onRequestProductCancel && (
                                        <button
                                            type="button"
                                            className="no-print"
                                            onClick={() =>
                                                onRequestProductCancel({
                                                    productId: item.product_id,
                                                    productName: item.size
                                                        ? `${item.product_name} (${item.size})`
                                                        : item.product_name,
                                                })
                                            }
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 9px',
                                                borderRadius: '6px',
                                                border: '1px solid rgba(220, 38, 38, 0.35)',
                                                background: '#fff5f5',
                                                color: '#dc2626',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <XCircle size={11} />
                                            Request Cancellation
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* 5. Promo/Coupon Banner (when applicable) */}
                {discount > 0 && (
                    <div
                        style={{
                            margin: '0 28px 12px',
                            padding: '10px 14px',
                            background: 'rgba(46, 125, 50, 0.06)',
                            borderRadius: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            border: '1px dashed rgba(46, 125, 50, 0.3)',
                        }}
                    >
                        <Tag size={15} color="#2e7d32" style={{ flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#2e7d32' }}>
                                Promo Applied: {order.coupon_code || 'Discount'}
                            </div>
                            <div style={{ fontSize: '11px', color: '#16a34a', marginTop: '1px' }}>
                                You saved {formatMoney(discount)} on this order
                            </div>
                        </div>
                        <span
                            style={{
                                fontSize: '14px',
                                fontWeight: 800,
                                color: '#2e7d32',
                                fontFamily: "'Outfit', sans-serif",
                            }}
                        >
                            -{formatMoney(discount)}
                        </span>
                    </div>
                )}

                {/* 6. Totals Section */}
                <div
                    style={{
                        padding: '20px 28px',
                        background: '#fafafa',
                        borderTop: '1px solid #f0f0ee',
                    }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '13px', color: '#666' }}>Subtotal</span>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#1a1a1a' }}>
                            {formatMoney(subtotal)}
                        </span>
                    </div>

                    {discount > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <span style={{ fontSize: '13px', color: '#2e7d32' }}>
                                Coupon ({order.coupon_code || 'Discount'})
                            </span>
                            <span style={{ fontSize: '13px', fontWeight: 600, color: '#2e7d32' }}>
                                -{formatMoney(discount)}
                            </span>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
                        <span style={{ fontSize: '13px', color: '#666' }}>Shipping</span>
                        <span
                            style={{
                                fontSize: '13px',
                                fontWeight: 700,
                                color: shipping === 0 ? '#16a34a' : '#1a1a1a',
                            }}
                        >
                            {shipping === 0 ? 'FREE' : formatMoney(shipping)}
                        </span>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'baseline',
                            borderTop: '2px solid #1a1a1a',
                            paddingTop: '14px',
                        }}
                    >
                        <span style={{ fontSize: '16px', fontWeight: 800, color: '#1a1a1a' }}>
                            {banner.totalLabel}
                        </span>
                        <span
                            style={{
                                fontSize: '24px',
                                fontWeight: 800,
                                fontFamily: "'Outfit', sans-serif",
                                color: '#1a1a1a',
                            }}
                        >
                            {formatMoney(storedTotal)}
                        </span>
                    </div>
                </div>

                {/* 7. Footer Note */}
                <div
                    style={{
                        padding: '16px 28px',
                        borderTop: '1px solid #f0f0ee',
                        fontSize: '12px',
                        color: '#777',
                        textAlign: 'center',
                        lineHeight: 1.6,
                    }}
                >
                    {banner.kind === 'cod' ? (
                        <span>
                            Please keep the exact amount ready at the time of delivery. Our delivery partner will collect{' '}
                            <strong style={{ color: '#1a1a1a' }}>{formatMoney(storedTotal)}</strong> upon arrival.
                        </span>
                    ) : banner.kind === 'paid' ? (
                        <span>
                            Thank you for shopping with VALLEYCENTIA. We will notify you as soon as your package is dispatched.
                        </span>
                    ) : banner.kind === 'cancelled' ? (
                        <span>
                            This order was cancelled. If you believe this is an error or require assistance, please contact customer support.
                        </span>
                    ) : banner.kind === 'failed' ? (
                        <span>
                            Payment for this order was not completed. Please place a new order or contact customer support if you need help.
                        </span>
                    ) : banner.kind === 'refunded' ? (
                        <span>
                            This order was refunded. The refund has been initiated to your original payment method.
                        </span>
                    ) : (
                        <span>
                            Thank you for shopping with VALLEYCENTIA.
                        </span>
                    )}
                </div>
            </div>

            {/* Print and Responsive Styles */}
            <style jsx>{`
                .invoice-print-btn:hover {
                    background: #f8f8f5 !important;
                    border-color: #dcdcd6 !important;
                }
                .invoice-table-mobile {
                    display: none;
                }
                @media (max-width: 600px) {
                    .invoice-table-desktop {
                        display: none;
                    }
                    .invoice-table-mobile {
                        display: block;
                    }
                }
                @media print {
                    /* Hide everything outside the invoice */
                    :global(header),
                    :global(nav),
                    :global(aside),
                    :global(footer),
                    :global(.account-sidebar),
                    :global(.account-hero),
                    :global(.account-stat-card),
                    :global(.no-print) {
                        display: none !important;
                    }

                    :global(body),
                    :global(html) {
                        background: #ffffff !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }

                    .order-invoice-container {
                        max-width: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }

                    #printable-order-invoice {
                        border: 1px solid #e0e0e0 !important;
                        box-shadow: none !important;
                        border-radius: 0 !important;
                        width: 100% !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }

                    .invoice-table-row {
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                }
            `}</style>
        </div>
    );
}
