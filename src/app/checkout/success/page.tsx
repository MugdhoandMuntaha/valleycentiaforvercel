'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Package, ArrowRight, Home } from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useCart } from '@/lib/CartContext';
import { consumePostPaymentCleanup, clearCheckoutSession } from '@/lib/checkoutSession';
import { getOrderByOrderNumber } from '@/lib/db/queries';
import { invalidateRewardsCache } from '@/hooks/useRewards';
import OrderRewardsBox from '@/components/account/OrderRewardsBox';

function SuccessContent() {
    const params = useSearchParams();
    const orderNumber = params.get('order') || '';
    const { clearCart, removeItemsFromCart, isCartReady } = useCart();
    const cleanedRef = useRef(false);
    const [eligibleAmount, setEligibleAmount] = useState<number>(0);

    // Clear only purchased cart items (leaving Buy Now & unselected cart items intact)
    useEffect(() => {
        if (!isCartReady || cleanedRef.current) return;
        cleanedRef.current = true;
        const cleanup = consumePostPaymentCleanup();
        clearCheckoutSession();
        try {
            sessionStorage.removeItem('checkout_coupon');
        } catch {
            // ignore storage errors
        }

        if (typeof cleanup?.eligibleAmount === 'number' && cleanup.eligibleAmount > 0) {
            setEligibleAmount(cleanup.eligibleAmount);
        }

        if (cleanup?.mode === 'buy_now') {
            // Direct single-item Buy Now must leave existing cart items untouched
        } else if (cleanup && cleanup.purchasedCartKeys.length > 0) {
            removeItemsFromCart(cleanup.purchasedCartKeys);
        } else {
            clearCart();
        }
        invalidateRewardsCache();
    }, [isCartReady, clearCart, removeItemsFromCart]);

    useEffect(() => {
        if (!orderNumber) return;
        let cancelled = false;
        getOrderByOrderNumber(orderNumber)
            .then((order) => {
                if (cancelled || !order) return;
                const amount = Math.max(0, Number(order.subtotal || 0) - Number(order.discount_amount || 0));
                if (amount > 0) {
                    setEligibleAmount(amount);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [orderNumber]);

    return (
        <div style={{ minHeight: '80vh', background: '#f8f8f5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Inter', sans-serif" }}>
            <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                style={{ textAlign: 'center', maxWidth: 480, padding: '48px 32px' }}
            >
                <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                    style={{ width: 120, height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', overflow: 'hidden' }}
                >
                    <iframe
                        src="https://lottie.host/embed/8d6dda2a-e2db-452d-88e6-0df48bbb7935/YFAPQBpKNg.lottie"
                        style={{ border: 'none', width: '100%', height: '100%' }}
                        title="Order Confirmed"
                    />
                </motion.div>

                <h1 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 28, fontWeight: 800, color: '#1a1a1a', marginBottom: 8 }}>
                    Payment Successful!
                </h1>
                <p style={{ fontSize: 15, color: '#888', lineHeight: 1.6, marginBottom: 24 }}>
                    Your order has been placed successfully. We&apos;ll send you updates on your order status.
                </p>

                {orderNumber && (
                    <div style={{
                        background: '#fff', border: '1px solid #f0f0f0', borderRadius: 12,
                        padding: '16px 24px', marginBottom: 20, display: 'inline-block',
                    }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#999', textTransform: 'uppercase', letterSpacing: 1 }}>Order Number</div>
                        <div style={{ fontSize: 20, fontWeight: 800, color: '#1a1a1a', fontFamily: "'Outfit', sans-serif", marginTop: 4 }}>{orderNumber}</div>
                    </div>
                )}

                {eligibleAmount > 0 && (
                    <div style={{ textAlign: 'left', marginBottom: 24 }}>
                        <OrderRewardsBox eligibleAmount={eligibleAmount} isDelivered={false} />
                    </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
                    <Link href="/" style={{
                        display: 'inline-flex', alignItems: 'center', gap: 8,
                        padding: '13px 32px', background: '#1a1a1a',
                        color: '#ffffff', borderRadius: 28, fontSize: 14, fontWeight: 700,
                        textDecoration: 'none', fontFamily: "'Inter', sans-serif",
                    }}>
                        <Package size={16} /> Continue Shopping <ArrowRight size={14} />
                    </Link>
                    <Link href="/" style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        color: '#999', fontSize: 13, textDecoration: 'none', fontWeight: 500,
                    }}>
                        <Home size={14} /> Back to Home
                    </Link>
                </div>
            </motion.div>
        </div>
    );
}

export default function CheckoutSuccessPage() {
    return (
        <Suspense fallback={<div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading...</div>}>
            <SuccessContent />
        </Suspense>
    );
}
