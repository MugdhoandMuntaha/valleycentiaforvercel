'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    Package, ArrowRight, Home, MapPin,
    Phone, Wallet, Printer, ShoppingBag, Tag,
    ImageIcon, FileText, Loader2, Check, Copy, Truck,
} from 'lucide-react';

import OrderRewardsBox from '@/components/account/OrderRewardsBox';
import { useAuth } from '@/lib/AuthContext';

interface CODOrderData {
    orderNumber: string;
    items: { name: string; quantity: number; price: number; size?: string }[];
    address: {
        full_name: string;
        phone: string;
        address_line_1: string;
        address_line_2?: string;
        city: string;
        state: string;
        postal_code: string;
        country: string;
    };
    subtotal: number;
    shipping: number;
    total: number;
    promoCode?: string;
    promoDiscount?: number;
}

export default function CODConfirmedPage() {
    const { user } = useAuth();
    const [order, setOrder] = useState<CODOrderData | null>(null);
    const [downloading, setDownloading] = useState<'pdf' | 'png' | null>(null);
    const [copiedOrderNo, setCopiedOrderNo] = useState(false);
    const invoiceRef = useRef<HTMLDivElement>(null);

    const handleCopyOrderNumber = async () => {
        if (!order?.orderNumber || typeof navigator === 'undefined' || !navigator.clipboard) return;
        try {
            await navigator.clipboard.writeText(order.orderNumber);
            setCopiedOrderNo(true);
            window.setTimeout(() => setCopiedOrderNo(false), 1800);
        } catch {
            // Clipboard permission denied; selectable span remains copyable manually
        }
    };

    useEffect(() => {
        try {
            const raw = sessionStorage.getItem('cod_order');
            if (raw) {
                setOrder(JSON.parse(raw));
            }
        } catch { /* ignore */ }
    }, []);

    const handleDownloadPNG = async () => {
        if (!invoiceRef.current) return;
        setDownloading('png');
        try {
            const html2canvas = (await import('html2canvas')).default;
            const canvas = await html2canvas(invoiceRef.current, {
                scale: 3,
                useCORS: true,
                backgroundColor: '#ffffff',
                logging: false,
            });
            const link = document.createElement('a');
            link.download = `invoice-${order?.orderNumber || 'order'}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            console.error('PNG export failed:', err);
        } finally {
            setDownloading(null);
        }
    };

    const handleDownloadPDF = async () => {
        if (!invoiceRef.current) return;
        setDownloading('pdf');
        try {
            const html2canvas = (await import('html2canvas')).default;
            const { jsPDF } = await import('jspdf');

            const canvas = await html2canvas(invoiceRef.current, {
                scale: 3,
                useCORS: true,
                backgroundColor: '#ffffff',
                logging: false,
            });

            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4',
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const imgWidth = pageWidth - 20; // 10mm margin each side
            const imgHeight = (canvas.height * imgWidth) / canvas.width;

            // If content fits on one page
            if (imgHeight <= pageHeight - 20) {
                pdf.addImage(imgData, 'PNG', 10, 10, imgWidth, imgHeight);
            } else {
                // Multi-page support
                let yOffset = 0;
                const pageContentHeight = pageHeight - 20;
                let pageNum = 0;
                while (yOffset < imgHeight) {
                    if (pageNum > 0) pdf.addPage();
                    pdf.addImage(imgData, 'PNG', 10, 10 - yOffset, imgWidth, imgHeight);
                    yOffset += pageContentHeight;
                    pageNum++;
                }
            }

            pdf.save(`invoice-${order?.orderNumber || 'order'}.pdf`);
        } catch (err) {
            console.error('PDF export failed:', err);
        } finally {
            setDownloading(null);
        }
    };

    if (!order) {
        return (
            <div
                style={{
                    minHeight: '78vh',
                    background: '#F7F6F2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '32px 16px',
                    fontFamily: "'Inter', sans-serif",
                }}
            >
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{
                        width: '100%',
                        maxWidth: 440,
                        background: '#ffffff',
                        borderRadius: 20,
                        border: '1px solid #EAE7DF',
                        boxShadow: '0 8px 32px rgba(20, 20, 22, 0.04)',
                        padding: '40px 28px',
                        textAlign: 'center',
                    }}
                >
                    <div
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: '50%',
                            background: '#F7F6F2',
                            border: '1px solid #EAE7DF',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: 16,
                        }}
                    >
                        <Package size={26} color="#141416" />
                    </div>
                    <h1
                        style={{
                            fontFamily: "'Outfit', sans-serif",
                            fontSize: 22,
                            fontWeight: 800,
                            color: '#141416',
                            margin: '0 0 8px',
                            letterSpacing: '-0.02em',
                        }}
                    >
                        Order Session Not Found
                    </h1>
                    <p
                        style={{
                            color: '#666560',
                            fontSize: 13.5,
                            lineHeight: 1.6,
                            margin: '0 0 24px',
                        }}
                    >
                        Your confirmation receipt is cleared when a new session starts. Track an existing order or continue browsing.
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <Link
                            href="/shop"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                                padding: '13px 22px',
                                borderRadius: 12,
                                background: '#141416',
                                color: '#ffffff',
                                fontSize: 13.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            Continue Shopping <ArrowRight size={14} />
                        </Link>
                        <Link
                            href="/track"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                padding: '11px 18px',
                                borderRadius: 12,
                                background: '#F7F6F2',
                                border: '1px solid #E5E1D8',
                                color: '#141416',
                                fontSize: 13,
                                fontWeight: 600,
                                textDecoration: 'none',
                            }}
                        >
                            <Truck size={14} /> Track Existing Order
                        </Link>
                    </div>
                </motion.div>
            </div>
        );
    }

    const orderDate = new Date().toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric',
    });

    return (
        <div
            className="cod-confirmed-page"
            style={{
                minHeight: '100vh',
                background: '#F7F6F2',
                borderTop: '1px solid #EAE7DF',
                fontFamily: "'Inter', sans-serif",
            }}
        >
            <div style={{ maxWidth: 1080, margin: '0 auto', padding: '32px 20px 68px' }}>
                {/* Clean Light Editorial Confirmation Header (No dark slab, no micro-timeline) */}
                <motion.header
                    className="no-print cod-confirm-header"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    style={{
                        background: '#ffffff',
                        borderRadius: 18,
                        border: '1px solid #EAE7DF',
                        boxShadow: '0 4px 24px rgba(20, 20, 22, 0.04)',
                        padding: '22px 26px',
                        marginBottom: 24,
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 18,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: '1 1 320px', minWidth: 0 }}>
                        <motion.div
                            initial={{ scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 220, delay: 0.08 }}
                            style={{
                                width: 68,
                                height: 68,
                                borderRadius: 16,
                                background: 'rgba(22, 163, 74, 0.07)',
                                border: '1px solid rgba(22, 163, 74, 0.16)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                overflow: 'hidden',
                            }}
                        >
                            <iframe
                                src="https://lottie.host/embed/8d6dda2a-e2db-452d-88e6-0df48bbb7935/YFAPQBpKNg.lottie"
                                style={{ border: 'none', width: 64, height: 64, pointerEvents: 'none' }}
                                title="Order Confirmed"
                            />
                        </motion.div>

                        <div style={{ minWidth: 0 }}>
                            <div
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    background: 'rgba(22, 163, 74, 0.09)',
                                    border: '1px solid rgba(22, 163, 74, 0.22)',
                                    color: '#15803d',
                                    fontSize: 11,
                                    fontWeight: 700,
                                    letterSpacing: '0.04em',
                                    textTransform: 'uppercase',
                                    marginBottom: 8,
                                }}
                            >
                                <Check size={12} strokeWidth={2.7} />
                                Cash on Delivery Confirmed
                            </div>
                            <h1
                                style={{
                                    fontFamily: "'Outfit', sans-serif",
                                    fontSize: 28,
                                    fontWeight: 800,
                                    color: '#141416',
                                    margin: '0 0 4px',
                                    letterSpacing: '-0.025em',
                                    lineHeight: 1.15,
                                }}
                            >
                                Order Placed!
                            </h1>
                            <p
                                style={{
                                    fontSize: 13.5,
                                    color: '#5C5A54',
                                    margin: 0,
                                    lineHeight: 1.5,
                                }}
                            >
                                Cash on Delivery — Please pay{' '}
                                <strong style={{ color: '#141416' }}>৳{order.total.toLocaleString()}</strong> when your order arrives.
                            </p>
                        </div>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: 6,
                            flexShrink: 0,
                        }}
                        className="cod-confirm-ref-wrap"
                    >
                        <span
                            style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: '#8A867D',
                                textTransform: 'uppercase',
                                letterSpacing: '0.08em',
                            }}
                        >
                            Order Reference
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                                className="selectable"
                                style={{
                                    fontFamily: "'Outfit', sans-serif",
                                    fontSize: 16,
                                    fontWeight: 800,
                                    color: '#141416',
                                    letterSpacing: '0.02em',
                                    background: '#F7F6F2',
                                    border: '1px solid #E5E1D8',
                                    padding: '7px 12px',
                                    borderRadius: 10,
                                }}
                            >
                                {order.orderNumber}
                            </span>
                            <button
                                type="button"
                                onClick={handleCopyOrderNumber}
                                aria-label="Copy order number"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    padding: '8px 11px',
                                    borderRadius: 10,
                                    border: '1px solid #E5E1D8',
                                    background: copiedOrderNo ? '#141416' : '#ffffff',
                                    color: copiedOrderNo ? '#ffffff' : '#141416',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                }}
                            >
                                {copiedOrderNo ? <Check size={13} /> : <Copy size={13} />}
                                {copiedOrderNo ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                    </div>
                </motion.header>

                {/* Asymmetric Editorial Workspace: Left Invoice (Unchanged) + Right Utility Rail */}
                <div className="cod-confirmed-workspace">
                    {/* Left Column: Invoice Card (Kept Unchanged) */}
                    <div style={{ minWidth: 0 }}>
                <motion.div
                    ref={invoiceRef}
                    id="printable-invoice"
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    style={{
                        background: '#ffffff',
                        borderRadius: 18,
                        border: '2px solid transparent',
                        backgroundClip: 'padding-box',
                        boxShadow: '0 0 0 1px rgba(245,197,24,0.25), 0 4px 24px rgba(0,0,0,0.06), 0 12px 48px rgba(245,197,24,0.08)',
                        overflow: 'hidden',
                        position: 'relative',
                    }}
                >
                    {/* Invoice Header */}
                    <div style={{
                        padding: '24px 28px',
                        borderBottom: '1px solid #f5f5f5',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                    }}>
                        <div>
                            <div style={{ fontFamily: "'Outfit', sans-serif", fontSize: 20, fontWeight: 800, color: '#1a1a1a', letterSpacing: -0.5 }}>
                                VALLEY<span style={{ color: '#f5c518' }}>CENTIA</span>
                            </div>
                            <div style={{ fontSize: 11, color: '#bbb', marginTop: 2 }}>Invoice</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 10, fontWeight: 600, color: '#999', textTransform: 'uppercase', letterSpacing: 1 }}>Order No.</div>
                            <div style={{ fontFamily: "'Outfit', sans-serif", fontSize: 16, fontWeight: 800, color: '#1a1a1a', marginTop: 2 }}>
                                <span className="selectable">{order.orderNumber}</span>
                            </div>
                            <div style={{ fontSize: 11, color: '#bbb', marginTop: 2 }}>{orderDate}</div>
                        </div>
                    </div>

                    {/* Payment Method Badge */}
                    <div style={{
                        margin: '20px 28px 0', padding: '10px 14px',
                        background: 'rgba(245,197,24,0.06)', borderRadius: 10,
                        display: 'flex', alignItems: 'center', gap: 8,
                    }}>
                        <Wallet size={16} color="#e6b800" />
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#b8960a' }}>Cash on Delivery</span>
                        <span style={{ fontSize: 11, color: '#999', marginLeft: 'auto' }}>Payment due on delivery</span>
                    </div>

                    {/* Shipping Address */}
                    <div style={{ padding: '20px 28px', borderBottom: '1px solid #f5f5f5' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                            <MapPin size={14} color="#f5c518" />
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#1a1a1a', textTransform: 'uppercase', letterSpacing: 0.5 }}>Delivery Address</span>
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#1a1a1a', marginBottom: 2 }}>
                            {order.address.full_name}
                        </div>
                        <div style={{ fontSize: 13, color: '#666', lineHeight: 1.6 }} className="selectable">
                            {order.address.address_line_1}
                            {order.address.address_line_2 ? `, ${order.address.address_line_2}` : ''}
                            <br />
                            {order.address.city}, {order.address.state} {order.address.postal_code}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6, fontSize: 12, color: '#999' }}>
                            <Phone size={12} /> <span className="selectable">{order.address.phone}</span>
                        </div>
                    </div>

                    {/* Items Table */}
                    <div style={{ padding: '20px 28px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 14 }}>
                            <ShoppingBag size={14} color="#f5c518" />
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#1a1a1a', textTransform: 'uppercase', letterSpacing: 0.5 }}>Order Items</span>
                        </div>

                        {/* Table Header */}
                        <div className="cod-items-grid" style={{
                            display: 'grid', gridTemplateColumns: '1fr 60px 80px 90px',
                            padding: '8px 0', borderBottom: '2px solid #1a1a1a',
                            fontSize: 10, fontWeight: 700, color: '#999',
                            textTransform: 'uppercase', letterSpacing: 0.8,
                        }}>
                            <span>Item</span>
                            <span style={{ textAlign: 'center' }}>Qty</span>
                            <span style={{ textAlign: 'right' }}>Price</span>
                            <span style={{ textAlign: 'right' }}>Total</span>
                        </div>

                        {/* Table Rows */}
                        {order.items.map((item, idx) => (
                            <div key={idx} className="cod-items-grid" style={{
                                display: 'grid', gridTemplateColumns: '1fr 60px 80px 90px',
                                padding: '12px 0', borderBottom: idx < order.items.length - 1 ? '1px solid #f5f5f5' : 'none',
                                alignItems: 'center',
                            }}>
                                <div>
                                    <span style={{ fontSize: 13, fontWeight: 600, color: '#1a1a1a' }}>{item.name}</span>
                                    {item.size && (
                                        <span style={{ fontSize: 10, color: '#999', marginLeft: 6, background: '#f5f5f0', padding: '1px 6px', borderRadius: 3 }}>
                                            {item.size}
                                        </span>
                                    )}
                                </div>
                                <span style={{ fontSize: 13, color: '#666', textAlign: 'center' }}>{item.quantity}</span>
                                <span style={{ fontSize: 13, color: '#666', textAlign: 'right' }}>৳{item.price.toLocaleString()}</span>
                                <span style={{ fontSize: 13, fontWeight: 700, color: '#1a1a1a', textAlign: 'right' }}>
                                    ৳{(item.price * item.quantity).toLocaleString()}
                                </span>
                            </div>
                        ))}
                    </div>

                    {/* Promo Details */}
                    {order.promoCode && order.promoDiscount && order.promoDiscount > 0 && (
                        <div style={{
                            margin: '0 28px 0', padding: '10px 14px',
                            background: 'rgba(46,125,50,0.05)', borderRadius: 10,
                            display: 'flex', alignItems: 'center', gap: 8,
                            border: '1px dashed rgba(46,125,50,0.25)',
                            marginTop: 4,
                        }}>
                            <Tag size={15} color="#2e7d32" />
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 12, fontWeight: 700, color: '#2e7d32', letterSpacing: 0.3 }}>
                                    Promo Applied: {order.promoCode}
                                </div>
                                <div style={{ fontSize: 11, color: '#4caf50', marginTop: 1 }}>
                                    You saved ৳{order.promoDiscount.toLocaleString()} on this order
                                </div>
                            </div>
                            <span style={{
                                fontSize: 14, fontWeight: 800, color: '#2e7d32',
                                fontFamily: "'Outfit', sans-serif",
                            }}>
                                -৳{order.promoDiscount.toLocaleString()}
                            </span>
                        </div>
                    )}

                    {/* Totals */}
                    <div style={{ padding: '20px 28px', background: '#fafafa', borderTop: '1px solid #f0f0f0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                            <span style={{ fontSize: 13, color: '#888' }}>Subtotal</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#444' }}>৳{order.subtotal.toLocaleString()}</span>
                        </div>
                        {order.promoCode && order.promoDiscount && order.promoDiscount > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                <span style={{ fontSize: 13, color: '#2e7d32', display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <Tag size={12} /> Coupon ({order.promoCode})
                                </span>
                                <span style={{ fontSize: 13, fontWeight: 600, color: '#2e7d32' }}>-৳{order.promoDiscount.toLocaleString()}</span>
                            </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
                            <span style={{ fontSize: 13, color: '#888' }}>Shipping</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: order.shipping === 0 ? '#16a34a' : '#444' }}>
                                {order.shipping === 0 ? 'FREE' : `৳${order.shipping}`}
                            </span>
                        </div>
                        <div style={{
                            display: 'flex', justifyContent: 'space-between',
                            borderTop: '2px solid #1a1a1a', paddingTop: 14,
                        }}>
                            <span style={{ fontSize: 16, fontWeight: 800, color: '#1a1a1a' }}>Total Due</span>
                            <span style={{ fontSize: 22, fontWeight: 800, fontFamily: "'Outfit', sans-serif", color: '#1a1a1a' }}>
                                ৳{order.total.toLocaleString()}
                            </span>
                        </div>
                    </div>

                    {/* Footer Note */}
                    <div style={{
                        padding: '16px 28px',
                        borderTop: '1px solid #f0f0f0',
                        fontSize: 11, color: '#bbb', textAlign: 'center', lineHeight: 1.6,
                    }}>
                        Please keep the exact amount ready at the time of delivery. Our delivery partner will collect ৳{order.total.toLocaleString()} upon arrival.
                    </div>
                </motion.div>
                    </div>

                    {/* Right Sticky Action Rail */}
                    <motion.aside
                        className="no-print cod-confirmed-rail"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.22, duration: 0.3 }}
                    >
                        {/* Invoice Document Export Card */}
                        <div
                            style={{
                                background: '#ffffff',
                                borderRadius: 16,
                                border: '1px solid #EAE7DF',
                                boxShadow: '0 4px 20px rgba(20, 20, 22, 0.03)',
                                padding: '20px',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    color: '#8A867D',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.08em',
                                    marginBottom: 4,
                                }}
                            >
                                Receipt &amp; Export
                            </div>
                            <h2
                                style={{
                                    fontFamily: "'Outfit', sans-serif",
                                    fontSize: 17,
                                    fontWeight: 800,
                                    color: '#141416',
                                    margin: '0 0 14px',
                                }}
                            >
                                Save Your Invoice
                            </h2>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                {/* Primary PDF Export */}
                                <button
                                    type="button"
                                    onClick={handleDownloadPDF}
                                    disabled={downloading !== null}
                                    style={{
                                        width: '100%',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 8,
                                        padding: '13px 18px',
                                        background: '#141416',
                                        color: '#ffffff',
                                        borderRadius: 12,
                                        fontSize: 13.5,
                                        fontWeight: 700,
                                        border: '1px solid #141416',
                                        cursor: downloading ? 'wait' : 'pointer',
                                        fontFamily: "'Inter', sans-serif",
                                        transition: 'opacity 0.15s ease',
                                        opacity: downloading !== null && downloading !== 'pdf' ? 0.55 : 1,
                                    }}
                                >
                                    {downloading === 'pdf' ? (
                                        <><Loader2 size={15} style={{ animation: 'spin 0.9s linear infinite' }} /> Generating PDF...</>
                                    ) : (
                                        <><FileText size={15} /> Download PDF</>
                                    )}
                                </button>

                                {/* Secondary PNG + Print Row */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                    <button
                                        type="button"
                                        onClick={handleDownloadPNG}
                                        disabled={downloading !== null}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                            padding: '11px 12px',
                                            background: '#F7F6F2',
                                            color: '#141416',
                                            borderRadius: 12,
                                            fontSize: 12.5,
                                            fontWeight: 600,
                                            border: '1px solid #E5E1D8',
                                            cursor: downloading ? 'wait' : 'pointer',
                                            fontFamily: "'Inter', sans-serif",
                                            transition: 'background 0.15s ease',
                                            opacity: downloading !== null && downloading !== 'png' ? 0.55 : 1,
                                        }}
                                    >
                                        {downloading === 'png' ? (
                                            <><Loader2 size={14} style={{ animation: 'spin 0.9s linear infinite' }} /> Exporting...</>
                                        ) : (
                                            <><ImageIcon size={14} /> Save PNG</>
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        disabled={downloading !== null}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 6,
                                            padding: '11px 12px',
                                            background: '#ffffff',
                                            color: '#141416',
                                            borderRadius: 12,
                                            fontSize: 12.5,
                                            fontWeight: 600,
                                            border: '1px solid #E5E1D8',
                                            cursor: 'pointer',
                                            fontFamily: "'Inter', sans-serif",
                                            transition: 'background 0.15s ease',
                                            opacity: downloading !== null ? 0.55 : 1,
                                        }}
                                    >
                                        <Printer size={14} /> Print
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Rewards Earned Box */}
                        <div className="cod-rewards-wrap">
                            <OrderRewardsBox
                                eligibleAmount={Math.max(0, (order.subtotal || 0) - (order.promoDiscount || 0))}
                                isDelivered={false}
                                previewMember={typeof window !== 'undefined' && window.location.search.includes('preview=1')}
                            />
                        </div>

                        {/* Navigation & Tracking Actions Card */}
                        <div
                            style={{
                                background: '#ffffff',
                                borderRadius: 16,
                                border: '1px solid #EAE7DF',
                                boxShadow: '0 4px 20px rgba(20, 20, 22, 0.03)',
                                padding: '18px 20px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 10,
                            }}
                        >
                            <Link
                                href={`/track?order=${encodeURIComponent(order.orderNumber)}`}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 8,
                                    width: '100%',
                                    padding: '13px 18px',
                                    background: 'linear-gradient(135deg, #F5C518, #E2B30B)',
                                    color: '#141416',
                                    borderRadius: 12,
                                    fontSize: 13.5,
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                    fontFamily: "'Inter', sans-serif",
                                    boxShadow: '0 4px 14px rgba(245, 197, 24, 0.25)',
                                }}
                            >
                                <Truck size={15} /> Track This Order
                            </Link>

                            <Link
                                href="/shop"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 8,
                                    width: '100%',
                                    padding: '12px 18px',
                                    background: '#F7F6F2',
                                    color: '#141416',
                                    borderRadius: 12,
                                    border: '1px solid #E5E1D8',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    textDecoration: 'none',
                                    fontFamily: "'Inter', sans-serif",
                                }}
                            >
                                <Package size={15} /> Continue Shopping <ArrowRight size={14} />
                            </Link>

                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: user ? 'space-between' : 'center',
                                    paddingTop: 6,
                                    borderTop: '1px solid #F0EDE5',
                                    marginTop: 2,
                                }}
                            >
                                {user && (
                                    <Link
                                        href="/account/orders"
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            color: '#141416',
                                            fontSize: 12.5,
                                            textDecoration: 'none',
                                            fontWeight: 600,
                                            padding: '4px 0',
                                        }}
                                    >
                                        View My Orders <ArrowRight size={12} />
                                    </Link>
                                )}
                                <Link
                                    href="/"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        color: '#666560',
                                        fontSize: 12.5,
                                        textDecoration: 'none',
                                        fontWeight: 500,
                                        padding: '4px 0',
                                    }}
                                >
                                    <Home size={13} /> Back to Home
                                </Link>
                            </div>
                        </div>
                    </motion.aside>
                </div>
            </div>

            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
                .cod-confirmed-workspace {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) 360px;
                    gap: 24px;
                    align-items: start;
                }
                .cod-confirmed-rail {
                    position: sticky;
                    top: 96px;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                }
                .cod-rewards-wrap .order-rewards-box {
                    margin-top: 0 !important;
                    margin-bottom: 0 !important;
                    border: 1px solid #EAE7DF !important;
                    border-radius: 16px !important;
                    box-shadow: 0 4px 20px rgba(20, 20, 22, 0.03);
                }
                @media (max-width: 940px) {
                    .cod-confirmed-workspace {
                        grid-template-columns: minmax(0, 1fr);
                    }
                    .cod-confirmed-rail {
                        position: static;
                    }
                    .cod-confirm-ref-wrap {
                        align-items: flex-start !important;
                    }
                }
                @media (max-width: 480px) {
                    .cod-confirm-header {
                        padding: 18px 16px !important;
                    }
                    #printable-invoice { border-radius: 14px !important; }
                    #printable-invoice > div { padding-left: 16px !important; padding-right: 16px !important; }
                    .cod-items-grid {
                        grid-template-columns: 1fr 40px 60px 70px !important;
                    }
                }
                @media (prefers-reduced-motion: reduce) {
                    .cod-confirmed-page * {
                        animation: none !important;
                        transition: none !important;
                    }
                }
            `}</style>
        </div>
    );
}
