'use client';

import React, { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft, MapPin, CreditCard, Loader2, Plus, Minus, Shield, Truck, Package,
    Home, Briefcase, Check, X, Lock, Wallet, Edit3, Trash2, Save, Tag, ChevronDown,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useCart, getCartItemKey } from '@/lib/CartContext';
import {
    resolveCheckoutItems,
    readCheckoutSession,
    updateBuyNowSessionItems,
    clearCheckoutSession,
    savePostPaymentCleanup,
    type CheckoutSessionPayload,
} from '@/lib/checkoutSession';
import {
    useOverlayHistory,
    hasActiveOverlay,
    wasOverlayPopRecentlyHandled,
    dismissAllOverlaysForNavigation,
} from '@/hooks/useOverlayHistory';
import CheckoutLeaveModal from '@/components/checkout/CheckoutLeaveModal';
import { shouldGuardCheckoutExit, classifyCheckoutAnchorClick } from '@/lib/checkoutLeaveGuard';
import { CheckoutPageSkeleton } from '@/components/Skeletons';
import ClampedText from '@/components/common/ClampedText';
import AddressForm, { isValidBdPhone, normalizeBdPhone, isValidEmail } from '@/components/account/AddressForm';
import { invalidateRewardsCache } from '@/hooks/useRewards';
import { getUserAddresses, createAddress, updateAddress, deleteAddress, getSiteSetting, getActiveCoupons } from '@/lib/db/queries';
import type { UserAddress, AddressFormData, CouponData } from '@/lib/db/queries';

function generateCheckoutIdempotencyKey(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `ck_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getCurrentTimestampMs(): number {
    return Date.now();
}

const emptyAddress: AddressFormData = {
    label: 'Home', full_name: '', phone: '', address_line_1: '',
    address_line_2: '', city: '', state: '', postal_code: '', country: 'Bangladesh',
    landmark: '', is_default: false,
};

export default function CheckoutPage() {
    return (
        <Suspense fallback={<CheckoutPageSkeleton />}>
            <CheckoutContent />
        </Suspense>
    );
}

function CheckoutContent() {
    const { user, loading: authLoading } = useAuth();
    const { items, isHydrated, updateQuantity, removeFromCart, removeItemsFromCart } = useCart();
    const router = useRouter();
    const searchParams = useSearchParams();
    const modeParam = searchParams.get('mode');
    const [checkoutSession, setCheckoutSession] = useState<CheckoutSessionPayload | null>(null);
    const [sessionHydrated, setSessionHydrated] = useState(false);

    useEffect(() => {
        if (modeParam === 'buy_now' || modeParam === 'selected') {
            setCheckoutSession(readCheckoutSession());
        } else {
            clearCheckoutSession();
            setCheckoutSession(null);
        }
        setSessionHydrated(true);
    }, [modeParam]);

    const {
        mode: checkoutMode,
        items: checkoutItems,
        selectedCartKeys,
        returnHref,
    } = resolveCheckoutItems({
        modeParam,
        cartItems: items,
        session: checkoutSession,
    });

    const checkoutSubtotal = checkoutItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const checkoutItemCount = checkoutItems.reduce((sum, i) => sum + i.quantity, 0);

    const [addresses, setAddresses] = useState<UserAddress[]>([]);
    const [selectedAddr, setSelectedAddr] = useState<string | null>(null);
    const [addrLoading, setAddrLoading] = useState(true);
    const [showAddrForm, setShowAddrForm] = useState(false);
    const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
    const [addrForm, setAddrForm] = useState<AddressFormData>(emptyAddress);
    const [seedAddrData, setSeedAddrData] = useState<AddressFormData>(() => ({ ...emptyAddress, email: '' }));
    const [addrSaving, setAddrSaving] = useState(false);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

    useOverlayHistory({
        overlayId: 'checkout-delete-address-dialog',
        isOpen: Boolean(deleteConfirmId),
        onClose: () => setDeleteConfirmId(null),
    });
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState('');
    const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('cod');
    const navigatingAway = useRef(false);
    const [showLeaveModal, setShowLeaveModal] = useState(false);
    const allowLeaveRef = useRef(false);
    const hasGuardHistoryRef = useRef(false);
    const shouldGuardRef = useRef(false);
    const showLeaveModalRef = useRef(false);
    const returnHrefRef = useRef(returnHref);
    const pendingExitRef = useRef<{ type: 'href'; href: string; isExternal: boolean } | { type: 'back' } | null>(null);
    const [guestEmail, setGuestEmail] = useState('');
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const [shakeTerms, setShakeTerms] = useState(false);
    const addressSectionRef = useRef<HTMLDivElement>(null);
    const [shakeWarning, setShakeWarning] = useState(false);
    const [blinkAddresses, setBlinkAddresses] = useState(false);
    const [showWarning, setShowWarning] = useState(false);
    const [freeShippingThreshold, setFreeShippingThreshold] = useState(999);
    const [shippingFeeDhaka, setShippingFeeDhaka] = useState(80);
    const [shippingFeeOutside, setShippingFeeOutside] = useState(150);
    const [promoCode, setPromoCode] = useState<string | null>(null);
    const [promoDiscount, setPromoDiscount] = useState(0);
    const [isFreeShippingPromo, setIsFreeShippingPromo] = useState(false);
    const [availableCoupons, setAvailableCoupons] = useState<CouponData[]>([]);
    const [showCouponSelector, setShowCouponSelector] = useState(false);

    const selectedAddress = addrForm;
    const isDhaka = selectedAddress?.city?.toLowerCase().includes('dhaka') ?? false;
    const shippingFee = isDhaka ? shippingFeeDhaka : shippingFeeOutside;
    const shipping = (isFreeShippingPromo || checkoutSubtotal >= freeShippingThreshold) ? 0 : shippingFee;
    const grandTotal = Math.max(0, Math.ceil(checkoutSubtotal - promoDiscount + shipping));

    const idempotencyKeyRef = useRef<string | null>(null);

    useEffect(() => {
        idempotencyKeyRef.current = null;
    }, [checkoutItems, addrForm, promoCode, paymentMethod]);

    useEffect(() => {
        Promise.all([
            getSiteSetting('free_shipping_threshold'),
            getSiteSetting('shipping_fee'),
        ]).then(([threshold, fee]) => {
            if (typeof threshold === 'number' && Number.isFinite(threshold) && threshold >= 0) {
                setFreeShippingThreshold(threshold);
            } else {
                const t = threshold as { amount?: unknown } | null;
                if (typeof t?.amount === 'number' && Number.isFinite(t.amount) && t.amount >= 0) {
                    setFreeShippingThreshold(t.amount);
                }
            }
            if (typeof fee === 'number' && Number.isFinite(fee) && fee >= 0) {
                setShippingFeeDhaka(fee);
                setShippingFeeOutside(fee);
            } else {
                const f = fee as { dhaka?: unknown; outside_dhaka?: unknown; amount?: unknown } | null;
                const hasDhaka = typeof f?.dhaka === 'number' && Number.isFinite(f.dhaka) && f.dhaka >= 0;
                const hasOutside = typeof f?.outside_dhaka === 'number' && Number.isFinite(f.outside_dhaka) && f.outside_dhaka >= 0;
                const hasAmount = typeof f?.amount === 'number' && Number.isFinite(f.amount) && f.amount >= 0;
                if (hasDhaka) setShippingFeeDhaka(f!.dhaka as number);
                if (hasOutside) setShippingFeeOutside(f!.outside_dhaka as number);
                if (!hasDhaka && hasAmount) setShippingFeeDhaka(f!.amount as number);
                if (!hasOutside && hasAmount) setShippingFeeOutside(f!.amount as number);
            }
        }).catch(() => { });

        // Fetch coupons
        getActiveCoupons().then(data => {
            setAvailableCoupons(data || []);
        }).catch(() => { });
    }, []);

    useEffect(() => {
        try {
            const raw = sessionStorage.getItem('checkout_coupon');
            if (raw) {
                const couponData = JSON.parse(raw);
                if (couponData.code && (couponData.discount > 0 || couponData.freeShipping)) {
                    setPromoCode(couponData.code);
                    setPromoDiscount(Number(couponData.discount) || 0);
                    setIsFreeShippingPromo(Boolean(couponData.freeShipping));
                }
            }
        } catch { /* ignore */ }
    }, []);

    const computeClientCouponDiscount = (coupon: CouponData, subtotal: number) => {
        if (coupon.discount_type === 'free_shipping') {
            return { discount: 0, freeShipping: true };
        }
        let discount = 0;
        if (coupon.discount_type === 'percentage') {
            discount = Math.round((subtotal * coupon.discount_value) / 100);
            if (coupon.max_discount_amount && discount > coupon.max_discount_amount) {
                discount = coupon.max_discount_amount;
            }
        } else {
            discount = Math.min(coupon.discount_value, subtotal);
        }
        return { discount, freeShipping: false };
    };

    const handleApplyCoupon = (coupon: CouponData) => {
        const { discount, freeShipping } = computeClientCouponDiscount(coupon, checkoutSubtotal);

        setPromoCode(coupon.code);
        setPromoDiscount(discount);
        setIsFreeShippingPromo(freeShipping);
        setShowCouponSelector(false);

        try {
            sessionStorage.setItem('checkout_coupon', JSON.stringify({
                code: coupon.code,
                discount,
                freeShipping,
            }));
        } catch { /* ignore */ }
    };

    const handleRemoveCoupon = () => {
        setPromoCode(null);
        setPromoDiscount(0);
        setIsFreeShippingPromo(false);
        try {
            sessionStorage.removeItem('checkout_coupon');
        } catch { /* ignore */ }
    };

    // Recalculate coupon discount if subtotal (checkoutSubtotal) changes
    useEffect(() => {
        if (promoCode && availableCoupons.length > 0) {
            const activeCoupon = availableCoupons.find(c => c.code === promoCode);
            if (activeCoupon) {
                if (checkoutSubtotal < activeCoupon.minimum_order_value) {
                    handleRemoveCoupon();
                } else {
                    const { discount, freeShipping } = computeClientCouponDiscount(activeCoupon, checkoutSubtotal);
                    setPromoDiscount(discount);
                    setIsFreeShippingPromo(freeShipping);
                    try {
                        sessionStorage.setItem('checkout_coupon', JSON.stringify({
                            code: activeCoupon.code,
                            discount,
                            freeShipping,
                        }));
                    } catch { /* ignore */ }
                }
            }
        }
    }, [checkoutSubtotal, promoCode, availableCoupons]);

    useEffect(() => {
        if (!sessionHydrated || authLoading || navigatingAway.current) return;
        if (checkoutMode === 'buy_now') {
            if (checkoutItems.length === 0) {
                allowLeaveRef.current = true;
                shouldGuardRef.current = false;
                hasGuardHistoryRef.current = false;
                dismissAllOverlaysForNavigation();
                router.replace('/shop');
            }
            return;
        }
        if (isHydrated && checkoutItems.length === 0) {
            allowLeaveRef.current = true;
            shouldGuardRef.current = false;
            hasGuardHistoryRef.current = false;
            dismissAllOverlaysForNavigation();
            router.replace('/cart');
        }
    }, [checkoutMode, checkoutItems.length, authLoading, router, isHydrated, sessionHydrated]);

    // ── Unconfirmed Order Leave Guard (Links, Back Navigation, Tab Close/Refresh) ──
    const isGuardEligible = isHydrated && sessionHydrated && !authLoading && checkoutItemCount > 0 && !paying;

    useEffect(() => {
        showLeaveModalRef.current = showLeaveModal;
        returnHrefRef.current = returnHref;
        shouldGuardRef.current = shouldGuardCheckoutExit({
            isHydrated,
            sessionHydrated,
            authLoading,
            checkoutItemCount,
            isPaying: paying,
            isNavigatingAway: navigatingAway.current,
            isLeaveConfirmed: allowLeaveRef.current,
        });

        if (
            typeof window !== 'undefined' &&
            shouldGuardRef.current &&
            !hasGuardHistoryRef.current &&
            !window.history.state?.__vcCheckoutGuard
        ) {
            try {
                window.history.pushState(
                    { ...(window.history.state || {}), __vcCheckoutGuard: true },
                    '',
                    window.location.href
                );
                hasGuardHistoryRef.current = true;
            } catch {
                // Ignore restricted history state environments
            }
        }
    }, [isHydrated, sessionHydrated, authLoading, checkoutItemCount, paying, showLeaveModal, returnHref]);

    useEffect(() => {
        if (typeof window === 'undefined' || !isGuardEligible) return;

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (!shouldGuardRef.current || navigatingAway.current || allowLeaveRef.current) return;
            e.preventDefault();
            e.returnValue = '';
        };

        const handleDocumentClick = (e: MouseEvent) => {
            if (!shouldGuardRef.current || navigatingAway.current || allowLeaveRef.current || showLeaveModalRef.current) {
                return;
            }
            const targetEl = e.target as HTMLElement | null;
            if (!targetEl || targetEl.closest('[data-checkout-leave-modal="true"]')) {
                return;
            }
            const anchor = targetEl.closest('a[href]') as HTMLAnchorElement | null;
            if (!anchor) return;

            const decision = classifyCheckoutAnchorClick({
                href: anchor.getAttribute('href'),
                target: anchor.getAttribute('target'),
                hasDownload: anchor.hasAttribute('download'),
                metaKey: e.metaKey,
                ctrlKey: e.ctrlKey,
                shiftKey: e.shiftKey,
                altKey: e.altKey,
                button: e.button,
                currentOrigin: window.location.origin,
                currentPathname: window.location.pathname,
            });

            if (decision.shouldIntercept && decision.destinationHref) {
                e.preventDefault();
                e.stopPropagation();
                pendingExitRef.current = {
                    type: 'href',
                    href: decision.destinationHref,
                    isExternal: decision.isExternal,
                };
                setShowLeaveModal(true);
            }
        };

        const handlePopState = () => {
            if (!shouldGuardRef.current || navigatingAway.current || allowLeaveRef.current) {
                return;
            }
            // Let active drawers/modals (like delete confirmation or AI chat drawer) unwind via useOverlayHistory first
            if (hasActiveOverlay() || wasOverlayPopRecentlyHandled(150)) {
                return;
            }
            if (showLeaveModalRef.current) {
                try {
                    window.history.pushState(
                        { ...(window.history.state || {}), __vcCheckoutGuard: true },
                        '',
                        window.location.href
                    );
                    hasGuardHistoryRef.current = true;
                } catch {}
                return;
            }

            // Keep the user on /checkout while displaying the leave warning modal
            try {
                window.history.pushState(
                    { ...(window.history.state || {}), __vcCheckoutGuard: true },
                    '',
                    window.location.href
                );
                hasGuardHistoryRef.current = true;
            } catch {}
            pendingExitRef.current = { type: 'back' };
            setShowLeaveModal(true);
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        document.addEventListener('click', handleDocumentClick, true);
        window.addEventListener('popstate', handlePopState);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            document.removeEventListener('click', handleDocumentClick, true);
            window.removeEventListener('popstate', handlePopState);
        };
    }, [isGuardEligible]);

    const handleStayOnCheckout = useCallback(() => {
        pendingExitRef.current = null;
        setShowLeaveModal(false);
    }, []);

    const handleConfirmLeaveCheckout = useCallback(() => {
        allowLeaveRef.current = true;
        navigatingAway.current = true;
        shouldGuardRef.current = false;
        setShowLeaveModal(false);
        dismissAllOverlaysForNavigation();

        const exit = pendingExitRef.current;
        pendingExitRef.current = null;

        if (exit?.type === 'href') {
            if (exit.isExternal) {
                hasGuardHistoryRef.current = false;
                window.location.assign(exit.href);
            } else if (hasGuardHistoryRef.current) {
                hasGuardHistoryRef.current = false;
                router.replace(exit.href);
            } else {
                router.push(exit.href);
            }
            return;
        }

        if (hasGuardHistoryRef.current && typeof window !== 'undefined' && window.history.length > 2) {
            hasGuardHistoryRef.current = false;
            window.history.go(-2);
        } else {
            hasGuardHistoryRef.current = false;
            router.replace(returnHrefRef.current || '/cart');
        }
    }, [router]);

    const loadAddresses = useCallback(async () => {
        if (!user) return;
        setAddrLoading(true);
        const data = await getUserAddresses(user.id);
        setAddresses(data);
        
        // Auto fill form with default or first address
        const defaultAddr = data.find(a => a.is_default) || data[0];
        if (defaultAddr) {
            const seeded: AddressFormData = {
                label: defaultAddr.label || 'Home',
                full_name: defaultAddr.full_name || '',
                phone: defaultAddr.phone || '',
                email: user.email || '',
                address_line_1: defaultAddr.address_line_1 || '',
                address_line_2: defaultAddr.address_line_2 || '',
                city: defaultAddr.city || '',
                state: defaultAddr.state || '',
                postal_code: defaultAddr.postal_code || '',
                country: defaultAddr.country || 'Bangladesh',
                landmark: defaultAddr.landmark || '',
                is_default: defaultAddr.is_default || false,
            };
            setSelectedAddr(defaultAddr.id);
            setAddrForm(seeded);
            setSeedAddrData(seeded);
            setEditingAddrId(defaultAddr.id);
        } else {
            const emptyWithEmail: AddressFormData = { ...emptyAddress, email: user.email || '' };
            setSelectedAddr(null);
            setAddrForm(emptyWithEmail);
            setSeedAddrData(emptyWithEmail);
            setEditingAddrId(null);
        }
        setAddrLoading(false);
    }, [user]);

    useEffect(() => {
        if (user) {
            loadAddresses();
        } else {
            setAddrLoading(false);
        }
    }, [user, loadAddresses]);

    useEffect(() => {
        if (user && user.email) {
            setGuestEmail(user.email);
        }
    }, [user]);

    const handleAddressFieldChange = useCallback((patch: Partial<AddressFormData>) => {
        if (patch.email !== undefined) {
            setGuestEmail(patch.email || '');
        }
        setAddrForm(prev => ({
            ...prev,
            ...patch,
        }));
    }, []);

    const handleCheckoutAddressSubmit = async (data: AddressFormData) => {
        setAddrForm(data);
        setSeedAddrData({ ...data, email: data.email ?? guestEmail });
        if (data.email !== undefined) {
            setGuestEmail(data.email || '');
        }
        if (!user) {
            // For guests, address is staged in addrForm state for order submission
            return;
        }

        const state = data.state?.trim() || '';
        const postal_code = data.postal_code?.trim() || '';
        const country = data.country?.trim() || 'Bangladesh';
        const label = data.label?.trim() || 'Home';

        const updatedAddrForm: AddressFormData = {
            ...data,
            state,
            postal_code,
            country,
            label,
        };

        setAddrSaving(true);
        setError('');
        let newAddrId = editingAddrId;
        if (editingAddrId) {
            const res = await updateAddress(editingAddrId, user.id, updatedAddrForm);
            setAddrSaving(false);
            if (res.error) { setError(res.error); return res; }
        } else {
            const res = await createAddress(user.id, updatedAddrForm);
            setAddrSaving(false);
            if (res.error) { setError(res.error); return res; }
            if (res.id) {
                newAddrId = res.id;
                setSelectedAddr(res.id);
            }
        }
        const refreshed = await getUserAddresses(user.id);
        setAddresses(refreshed);
        if (newAddrId) {
            setEditingAddrId(newAddrId);
            setSelectedAddr(newAddrId);
        }
    };

    const handleAddrDelete = async () => {
        if (!deleteConfirmId) return;
        await deleteAddress(deleteConfirmId, user?.id);
        if (selectedAddr === deleteConfirmId) {
            const cleared: AddressFormData = { ...emptyAddress, email: guestEmail || user?.email || '' };
            setSelectedAddr(null);
            setEditingAddrId(null);
            setAddrForm(cleared);
            setSeedAddrData(cleared);
        }
        setDeleteConfirmId(null);
        await loadAddresses();
    };

    const handlePay = async () => {
        if (!user && !agreedToTerms) {
            setError('');
            setShakeTerms(true);
            setTimeout(() => setShakeTerms(false), 500);
            return;
        }

        const trimmedGuestEmail = guestEmail.trim();
        if (trimmedGuestEmail && !isValidEmail(trimmedGuestEmail)) {
            setError('Please enter a valid email address');
            return;
        }
        const email = trimmedGuestEmail || (user ? user.email : null) || null;

        const state = addrForm.state?.trim() || '';
        const postal_code = addrForm.postal_code?.trim() || '';
        const country = addrForm.country?.trim() || 'Bangladesh';
        const label = addrForm.label?.trim() || 'Home';

        const addr = {
            ...addrForm,
            full_name: addrForm.full_name?.trim() || '',
            phone: addrForm.phone?.trim() || '',
            address_line_1: addrForm.address_line_1?.trim() || '',
            city: addrForm.city?.trim() || '',
            state,
            postal_code,
            country,
            label,
        };

        if (!addr.full_name || !addr.phone || !addr.address_line_1 || !addr.city || !addr.state) {
            setError('Please fill all required delivery fields');
            if (typeof document !== 'undefined') {
                const firstInvalid = document.querySelector<HTMLElement>('input[required]:invalid, .co-input:invalid, .co-error');
                if (firstInvalid) {
                    firstInvalid.focus({ preventScroll: true });
                    firstInvalid.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'center' });
                }
            }
            return;
        }

        if (!isValidBdPhone(addr.phone)) {
            setError('Please enter a valid 11-digit mobile number (e.g. 017XXXXXXXX).');
            return;
        }
        addr.phone = normalizeBdPhone(addr.phone);

        setPaying(true);
        setError('');

        try {
            const backendCheckoutMode =
                checkoutMode === 'buy_now'
                    ? 'buy_now'
                    : checkoutMode === 'cart_selected'
                        ? 'selected'
                        : 'cart';
            if (!idempotencyKeyRef.current) {
                idempotencyKeyRef.current = generateCheckoutIdempotencyKey();
            }
            const idempotencyKey = idempotencyKeyRef.current;

            const orderPayload = {
                items: checkoutItems.map(i => ({ id: i.id, name: i.name, image: i.image, slug: i.slug, size: i.size, quantity: i.quantity, price: i.price })),
                email: email,
                address: {
                    full_name: addr.full_name,
                    phone: addr.phone,
                    address_line_1: addr.address_line_1,
                    address_line_2: addr.address_line_2,
                    city: addr.city,
                    state: addr.state,
                    postal_code: addr.postal_code,
                    country: addr.country,
                },
                couponCode: promoCode || undefined,
                checkoutMode: backendCheckoutMode,
            };

            if (paymentMethod === 'cod') {
                const res = await fetch('/api/payment/cod', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Idempotency-Key': idempotencyKey,
                    },
                    body: JSON.stringify(orderPayload),
                });
                const data = await res.json();
                if (data.success) {
                    const verifiedSubtotal = typeof data.subtotal === 'number' ? data.subtotal : checkoutSubtotal;
                    const verifiedShipping = typeof data.shipping === 'number' ? data.shipping : shipping;
                    const verifiedTotal = typeof data.total === 'number' ? data.total : grandTotal;
                    const verifiedDiscount = typeof data.discountAmount === 'number' ? data.discountAmount : promoDiscount;

                    try {
                        sessionStorage.setItem('cod_order', JSON.stringify({
                            orderNumber: data.orderNumber,
                            items: data.items,
                            address: orderPayload.address,
                            subtotal: verifiedSubtotal,
                            shipping: verifiedShipping,
                            total: verifiedTotal,
                            promoCode: promoCode || undefined,
                            promoDiscount: verifiedDiscount > 0 ? verifiedDiscount : undefined,
                        }));
                    } catch { /* ignore */ }
                    navigatingAway.current = true;
                    allowLeaveRef.current = true;
                    shouldGuardRef.current = false;
                    if (checkoutMode !== 'buy_now') {
                        removeItemsFromCart(selectedCartKeys);
                    }
                    clearCheckoutSession();
                    try { sessionStorage.removeItem('checkout_coupon'); } catch { /* ignore */ }
                    invalidateRewardsCache();
                    window.location.replace('/checkout/cod-confirmed');
                } else {
                    setError(data.error || 'Failed to place order');
                    setPaying(false);
                }
            } else {
                const res = await fetch('/api/payment/init', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Idempotency-Key': idempotencyKey,
                    },
                    body: JSON.stringify(orderPayload),
                });
                const data = await res.json();
                if (data.url) {
                    savePostPaymentCleanup({
                        mode: checkoutMode,
                        purchasedCartKeys: checkoutMode === 'buy_now' ? [] : selectedCartKeys,
                        eligibleAmount: Math.max(0, checkoutSubtotal - promoDiscount),
                        createdAt: getCurrentTimestampMs(),
                    });
                    navigatingAway.current = true;
                    allowLeaveRef.current = true;
                    shouldGuardRef.current = false;
                    window.location.assign(data.url);
                } else {
                    setError(data.error || 'Payment initiation failed');
                    setPaying(false);
                }
            }
        } catch {
            setError('Network error. Please try again.');
            setPaying(false);
        }
    };

    if (authLoading || !isHydrated || !sessionHydrated) {
        return <CheckoutPageSkeleton />;
    }

    return (
        <div className="co-root">
            {/* ── Header ── */}
            <div className="co-header">
                <div className="co-header-inner">
                    <Link href={returnHref} className="co-back-link">
                        <ArrowLeft size={15} /> {checkoutMode === 'buy_now' ? 'Back to Product' : 'Back to Cart'}
                    </Link>
                    <h1 className="co-title" style={{color:'black'}}>Checkout</h1>
                </div>
            </div>

            {/* ── Main Layout ── */}
            <div className="co-layout">
                
                {/* Free Shipping Progress Bar
                {totalPrice > 0 && (
                    <div style={{
                        gridColumn: '1 / -1',
                        background: '#fffbeb',
                        border: '1px solid #fde68a',
                        borderRadius: '12px',
                        padding: '12px 18px',
                        marginBottom: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        fontSize: '13px',
                        color: '#78350f',
                        fontWeight: 600,
                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                        width: '100%',
                        boxSizing: 'border-box'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Truck size={16} color="#d97706" />
                                {totalPrice >= freeShippingThreshold ? (
                                    <span>🎉 Congratulations! You have qualified for <strong>FREE shipping</strong>!</span>
                                ) : (
                                    <span>
                                        Add <strong>৳{(freeShippingThreshold - totalPrice).toLocaleString()}</strong> more for <strong>FREE shipping!</strong>
                                    </span>
                                )}
                            </div>
                        </div>
                        <div style={{
                            width: '100%',
                            height: '6px',
                            background: '#f3f4f6',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            marginTop: '2px'
                        }}>
                            <div style={{
                                width: `${Math.min((totalPrice / freeShippingThreshold) * 100, 100)}%`,
                                height: '100%',
                                background: '#f5c518',
                                borderRadius: '10px',
                                transition: 'width 0.4s ease-out'
                            }} />
                        </div>
                    </div>
                )} */}
                

                {/* Step 1: Address */}
                <motion.div className="co-address-section" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                        <div ref={addressSectionRef} className="co-card">
                            <div className="co-step-header">
                                <div className="co-step-num">1</div>
                                <h2 className="co-step-title">Delivery Address</h2>
                            </div>

                            {addrLoading ? (
                                <div className="co-center-pad">
                                    <Loader2 size={20} color="#f5c518" className="co-spinner" />
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                    {/* Select Saved Address Dropdown */}
                                    {user && addresses.length > 0 && (
                                        <div style={{ marginBottom: '6px' }}>
                                            <label className="co-label">Select Saved Address</label>
                                            <select
                                                className="co-input"
                                                value={selectedAddr || ''}
                                                onChange={e => {
                                                    const addrId = e.target.value;
                                                    setSelectedAddr(addrId);
                                                    const selected = addresses.find(a => a.id === addrId);
                                                    if (selected) {
                                                        const seeded: AddressFormData = {
                                                            label: selected.label || 'Home',
                                                            full_name: selected.full_name || '',
                                                            phone: selected.phone || '',
                                                            email: guestEmail || user?.email || '',
                                                            address_line_1: selected.address_line_1 || '',
                                                            address_line_2: selected.address_line_2 || '',
                                                            city: selected.city || '',
                                                            state: selected.state || '',
                                                            postal_code: selected.postal_code || '',
                                                            country: selected.country || 'Bangladesh',
                                                            landmark: selected.landmark || '',
                                                            is_default: selected.is_default || false,
                                                        };
                                                        setAddrForm(seeded);
                                                        setSeedAddrData(seeded);
                                                        setEditingAddrId(selected.id);
                                                    } else {
                                                        const cleared: AddressFormData = { ...emptyAddress, email: guestEmail || user?.email || '' };
                                                        setAddrForm(cleared);
                                                        setSeedAddrData(cleared);
                                                        setEditingAddrId(null);
                                                    }
                                                }}
                                            >
                                                <option value="">-- Choose a saved address --</option>
                                                {addresses.map(a => (
                                                    <option key={a.id} value={a.id}>
                                                        {a.label} ({a.full_name} - {a.city})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    <AddressForm
                                        mode="checkout"
                                        initialData={seedAddrData}
                                        isEdit={Boolean(editingAddrId)}
                                        isSaving={addrSaving}
                                        onChange={handleAddressFieldChange}
                                        onSubmit={handleCheckoutAddressSubmit}
                                        serverError={error}
                                    />
                                </div>
                            )}
                        </div>
                    </motion.div>

                    {/* Interactive Order Items */}
                    <div className="co-checkout-items">
                        {checkoutItems.map((item) => {
                        const key = getCartItemKey(item.id, item.size);
                        const discount = item.originalPrice ? Math.ceil(((item.originalPrice - item.price) / item.originalPrice) * 100) : 0;
                        return (
                            <motion.div
                                key={key}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.3 }}
                                className="co-card"
                                style={{ display: 'flex', gap: '20px', alignItems: 'stretch', padding: '20px 24px', marginTop: '14px' }}
                            >
                                <div style={{ width: '84px', height: '84px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #ebebeb', flexShrink: 0, background: '#f9f9f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <img src={item.image} alt={item.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'stretch', gap: '16px' }}>
                                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start' }}>
                                        <ClampedText
                                            as="h3"
                                            lines={2}
                                            title={item.name}
                                            style={{ fontSize: '15px', fontWeight: 700, color: '#1a1a1a', margin: '0 0 6px 0', fontFamily: "'Inter', sans-serif", lineHeight: 1.4 }}
                                        >
                                            {item.name}
                                        </ClampedText>
                                        {item.size && (
                                            <span style={{ fontSize: '12px', color: '#888' }}>Size: {item.size}</span>
                                        )}
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'flex-end',
                                        justifyContent: 'space-between',
                                        textAlign: 'right',
                                        flexShrink: 0,
                                    }}>
                                        <div>
                                            <span style={{ fontSize: '18px', fontWeight: 800, color: '#1a1a1a', fontFamily: "'Outfit', sans-serif" }}>
                                                ৳{(item.price * item.quantity).toLocaleString()}
                                            </span>
                                            {item.quantity > 1 && (
                                                <div style={{ fontSize: '11px', color: '#888', marginTop: '2px' }}>
                                                    ৳{item.price.toLocaleString()} × {item.quantity}
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid #e0e0e0', borderRadius: '10px', overflow: 'hidden', background: '#fff', marginTop: '12px' }}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (checkoutMode === 'buy_now') {
                                                        if (item.quantity <= 1) {
                                                            navigatingAway.current = true;
                                                            allowLeaveRef.current = true;
                                                            shouldGuardRef.current = false;
                                                            clearCheckoutSession();
                                                            router.push(returnHref);
                                                        } else {
                                                            const nextItems = checkoutItems.map((ci) =>
                                                                getCartItemKey(ci.id, ci.size) === key
                                                                    ? { ...ci, quantity: ci.quantity - 1 }
                                                                    : ci
                                                            );
                                                            updateBuyNowSessionItems(nextItems, returnHref);
                                                            setCheckoutSession((prev) => prev ? { ...prev, items: nextItems } : null);
                                                        }
                                                    } else if (item.quantity <= 1) {
                                                        removeFromCart(item.id, item.size);
                                                    } else {
                                                        updateQuantity(item.id, item.quantity - 1, item.size);
                                                    }
                                                }}
                                                style={{
                                                    width: '28px', height: '28px', border: 'none', background: '#fafafa',
                                                    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    transition: 'background 0.15s',
                                                }}
                                                onMouseEnter={(e) => e.currentTarget.style.background = '#f0f0f0'}
                                                onMouseLeave={(e) => e.currentTarget.style.background = '#fafafa'}
                                            >
                                                <Minus size={12} color="#555" />
                                            </button>
                                            <span style={{ width: '32px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, color: '#1a1a1a', background: '#fff' }}>
                                                {item.quantity}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (checkoutMode === 'buy_now') {
                                                        const maxAllowed = Math.min(item.stockQuantity ?? 10, 10);
                                                        const nextQty = Math.min(item.quantity + 1, maxAllowed);
                                                        const nextItems = checkoutItems.map((ci) =>
                                                            getCartItemKey(ci.id, ci.size) === key
                                                                ? { ...ci, quantity: nextQty }
                                                                : ci
                                                        );
                                                        updateBuyNowSessionItems(nextItems, returnHref);
                                                        setCheckoutSession((prev) => prev ? { ...prev, items: nextItems } : null);
                                                    } else {
                                                        updateQuantity(item.id, item.quantity + 1, item.size);
                                                    }
                                                }}
                                                disabled={item.quantity >= Math.min(item.stockQuantity ?? 10, 10)}
                                                style={{
                                                    width: '28px', height: '28px', border: 'none', background: '#fafafa',
                                                    cursor: item.quantity >= Math.min(item.stockQuantity ?? 10, 10) ? 'not-allowed' : 'pointer',
                                                    opacity: item.quantity >= Math.min(item.stockQuantity ?? 10, 10) ? 0.45 : 1,
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    transition: 'background 0.15s',
                                                }}
                                                onMouseEnter={(e) => e.currentTarget.style.background = '#f0f0f0'}
                                                onMouseLeave={(e) => e.currentTarget.style.background = '#fafafa'}
                                            >
                                                <Plus size={12} color="#555" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                    </div>

                {/* ── Right Column: Summary ── */}
                <motion.div
                    className="co-summary-wrap"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.2 }}
                >
                    <div className="co-card">
                        <h3 className="co-summary-title">Order Summary</h3>

                        {/* Coupon Selector */}
                        <div style={{ position: 'relative', marginBottom: '16px', marginTop: '6px' }}>
                            <div
                                onClick={() => setShowCouponSelector(!showCouponSelector)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '10px',
                                    padding: '10px 14px',
                                    cursor: 'pointer',
                                    background: '#f8fafc',
                                    transition: 'all 0.2s',
                                    userSelect: 'none'
                                }}
                                onMouseEnter={e => {
                                    e.currentTarget.style.borderColor = '#cbd5e1';
                                    e.currentTarget.style.background = '#f1f5f9';
                                }}
                                onMouseLeave={e => {
                                    e.currentTarget.style.borderColor = '#e2e8f0';
                                    e.currentTarget.style.background = '#f8fafc';
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '13px', fontWeight: 500 }}>
                                    <Tag size={15} style={{ color: '#94a3b8' }} />
                                    {promoCode ? (
                                        <span style={{ color: '#0f172a', fontWeight: 700 }}>
                                            {promoCode} Applied
                                        </span>
                                    ) : (
                                        <span>
                                            {availableCoupons.length > 0
                                                ? `${availableCoupons.length} coupons available`
                                                : 'Apply Coupon'
                                            }
                                        </span>
                                    )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {promoCode && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleRemoveCoupon();
                                            }}
                                            style={{
                                                border: 'none',
                                                background: 'none',
                                                color: '#ef4444',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.background = '#fee2e2'}
                                            onMouseLeave={e => e.currentTarget.style.background = 'none'}
                                        >
                                            Remove
                                        </button>
                                    )}
                                    <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center' }}>
                                        <ChevronDown size={14} style={{ transform: showCouponSelector ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                                    </span>
                                </div>
                            </div>

                            {/* Dropdown list of available coupons */}
                            <AnimatePresence>
                                {showCouponSelector && (
                                    <motion.div
                                        initial={{ opacity: 0, y: -10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                        transition={{ duration: 0.15 }}
                                        style={{
                                            position: 'absolute',
                                            top: '100%',
                                            left: 0,
                                            right: 0,
                                            background: '#fff',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '12px',
                                            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                                            zIndex: 50,
                                            marginTop: '6px',
                                            maxHeight: '220px',
                                            overflowY: 'auto',
                                            padding: '8px'
                                        }}
                                    >
                                        {availableCoupons.length === 0 ? (
                                            <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#94a3b8' }}>
                                                No coupons available right now
                                            </div>
                                        ) : (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                {availableCoupons.map((coupon) => {
                                                    const isEligible = checkoutSubtotal >= coupon.minimum_order_value;
                                                    const isSelected = promoCode === coupon.code;
                                                    return (
                                                        <div
                                                            key={coupon.id}
                                                            onClick={() => {
                                                                if (isEligible) {
                                                                    handleApplyCoupon(coupon);
                                                                }
                                                            }}
                                                            style={{
                                                                padding: '10px 12px',
                                                                borderRadius: '8px',
                                                                cursor: isEligible ? 'pointer' : 'not-allowed',
                                                                border: isSelected ? '1.5px solid #f5c518' : '1px solid #f1f5f9',
                                                                background: isSelected ? 'rgba(245,197,24,0.03)' : (isEligible ? '#fff' : '#f8fafc'),
                                                                opacity: isEligible ? 1 : 0.6,
                                                                transition: 'all 0.15s'
                                                            }}
                                                            onMouseEnter={e => {
                                                                if (isEligible && !isSelected) {
                                                                    e.currentTarget.style.borderColor = '#cbd5e1';
                                                                    e.currentTarget.style.background = '#f8fafc';
                                                                }
                                                            }}
                                                            onMouseLeave={e => {
                                                                if (isEligible && !isSelected) {
                                                                    e.currentTarget.style.borderColor = '#f1f5f9';
                                                                    e.currentTarget.style.background = '#fff';
                                                                }
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                                                                <span style={{ fontSize: '13px', fontWeight: 800, color: isEligible ? '#1e293b' : '#64748b', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                                                                    {coupon.code}
                                                                </span>
                                                                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0d6b3d' }}>
                                                                    {coupon.discount_type === 'percentage'
                                                                        ? `${coupon.discount_value}% OFF`
                                                                        : coupon.discount_type === 'free_shipping'
                                                                            ? 'FREE SHIPPING'
                                                                            : `৳${coupon.discount_value} OFF`
                                                                    }
                                                                </span>
                                                            </div>
                                                            <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 4px 0', lineHeight: 1.3 }}>
                                                                {coupon.description}
                                                            </p>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8' }}>
                                                                <span>Min. spend: ৳{coupon.minimum_order_value}</span>
                                                                {!isEligible && (
                                                                    <span style={{ color: '#ef4444', fontWeight: 600 }}>
                                                                        Needs ৳{(coupon.minimum_order_value - checkoutSubtotal).toLocaleString()} more
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        <div className="co-summary-rows">
                            <div className="co-summary-row">
                                <span className="co-summary-label">Subtotal ({checkoutItemCount} {checkoutItemCount === 1 ? 'item' : 'items'})</span>
                                <span className="co-summary-val">৳{checkoutSubtotal.toLocaleString()}</span>
                            </div>
                            {promoCode && promoDiscount > 0 && (
                                <div className="co-summary-row">
                                    <span className="co-summary-label co-summary-label--green">
                                        <Tag size={12} /> Coupon ({promoCode})
                                    </span>
                                    <span className="co-summary-val co-summary-val--green">-৳{promoDiscount.toLocaleString()}</span>
                                </div>
                            )}
                            <div className="co-summary-row">
                                <span className="co-summary-label">Shipping</span>
                                <span className={`co-summary-val${shipping === 0 ? ' co-summary-val--green' : ''}`}>
                                    {shipping === 0 ? 'FREE' : `৳${shipping}`}
                                </span>
                            </div>
                        </div>

                        <div className="co-total-row">
                            <span className="co-total-label">Total</span>
                            <span className="co-total-val">৳{grandTotal.toLocaleString()}</span>
                        </div>

                        {/* {shipping === 0 && (
                            <div className="co-free-ship">
                                <Truck size={13} /> Free shipping on orders ৳{freeShippingThreshold}+
                            </div>
                        )} */}

                        {/* Payment Method */}
                        <div className="co-pay-section">
                            <div className="co-pay-title">Payment Method</div>
                            <label className={`co-pay-option${paymentMethod === 'online' ? ' co-pay-option--on' : ''}`}>
                                <input type="radio" name="paymentMethod" checked={paymentMethod === 'online'} onChange={() => setPaymentMethod('online')} />
                                <CreditCard size={17} color={paymentMethod === 'online' ? '#f5c518' : '#999'} />
                                <div>
                                    <div className="co-pay-name">Online Payment</div>
                                    <div className="co-pay-desc">Cards, bKash, Nagad via SSLCommerz</div>
                                </div>
                            </label>
                            <label className={`co-pay-option${paymentMethod === 'cod' ? ' co-pay-option--on' : ''}`}>
                                <input type="radio" name="paymentMethod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                                <Wallet size={17} color={paymentMethod === 'cod' ? '#f5c518' : '#999'} />
                                <div>
                                    <div className="co-pay-name">Cash on Delivery</div>
                                    <div className="co-pay-desc">Pay when you receive your order</div>
                                </div>
                            </label>
                        </div>

                        {/* Terms & Conditions Checkbox — only for guest users */}
                        {!user && (
                            <motion.label
                                animate={shakeTerms ? {
                                    x: [0, -4, 4, -4, 4, -2, 2, 0],
                                    color: ['#555', '#ef4444', '#ef4444', '#555'],
                                } : {}}
                                transition={{ duration: 0.4 }}
                                style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '8px',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                    color: '#555',
                                    userSelect: 'none',
                                    marginBottom: '14px',
                                    marginTop: '10px',
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={agreedToTerms}
                                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                                    style={{ marginTop: '2px', cursor: 'pointer' }}
                                />
                                <span>
                                    I agree to the{' '}
                                    <Link href="/terms" target="_blank" style={{ color: '#1a1a1a', fontWeight: 600, textDecoration: 'underline' }}>
                                        Terms & Conditions
                                    </Link>{' '}
                                    and{' '}
                                    <Link href="/shipping" target="_blank" style={{ color: '#1a1a1a', fontWeight: 600, textDecoration: 'underline' }}>
                                        Delivery Policy
                                    </Link>
                                    .
                                </span>
                            </motion.label>
                        )}

                        {error && (
                            <motion.div
                                className="co-error"
                                initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                                animate={{
                                    opacity: 1,
                                    height: 'auto',
                                    marginBottom: 12,
                                    x: (shakeWarning && error.includes('address')) ? [0, -10, 10, -10, 10, -5, 5, 0] : 0,
                                    scale: (shakeWarning && error.includes('address')) ? [1, 1.03, 1.03, 1] : 1,
                                }}
                                transition={{ duration: 0.3 }}
                                style={{ overflow: 'hidden' }}
                            >
                                {error}
                            </motion.div>
                        )}

                        <button
                            onClick={handlePay}
                            disabled={paying}
                            className="co-pay-btn"
                        >
                            {paying ? (
                                <><Loader2 size={17} className="co-spinner" /> Processing...</>
                            ) : paymentMethod === 'cod' ? (
                                <><Wallet size={17} /> Place Order (COD)</>
                            ) : (
                                <><CreditCard size={17} /> Pay ৳{grandTotal.toLocaleString()}</>
                            )}
                        </button>

                        <div className="co-secure">
                            <Lock size={11} /> Secured by SSLCommerz
                        </div>

                        <div className="co-trust">
                            <div className="co-trust-item">
                                <Shield size={17} color="#22c55e" />
                                <span>Secure</span>
                            </div>
                            <div className="co-trust-item">
                                <Package size={17} color="#3b82f6" />
                                <span>Returns</span>
                            </div>
                            <div className="co-trust-item">
                                <Truck size={17} color="#f5c518" />
                                <span>Fast Delivery</span>
                            </div>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Unconfirmed Order Leave Confirmation Modal */}
            <CheckoutLeaveModal
                isOpen={showLeaveModal}
                itemCount={checkoutItemCount}
                grandTotal={grandTotal}
                onStay={handleStayOnCheckout}
                onConfirmLeave={handleConfirmLeaveCheckout}
            />

            {/* Delete Confirm Modal */}
            {deleteConfirmId && (
                <div className="co-modal-bg" onClick={() => setDeleteConfirmId(null)}>
                    <div className="co-modal" onClick={e => e.stopPropagation()}>
                        <Trash2 size={30} color="#ef4444" />
                        <h3>Delete Address?</h3>
                        <p>This action cannot be undone.</p>
                        <div className="co-modal-btns">
                            <button onClick={() => setDeleteConfirmId(null)} className="co-modal-cancel">Cancel</button>
                            <button onClick={handleAddrDelete} className="co-modal-delete">Delete</button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                /* ────── Base ────── */
                .co-root {
                    min-height: 100vh;
                    background: #f4f4f0;
                    font-family: 'Inter', sans-serif;
                    overflow-x: hidden;
                    width: 100%;
                }
                @keyframes spin { to { transform: rotate(360deg); } }
                .co-spinner { animation: spin 0.9s linear infinite; }
                .co-loading {
                    min-height: 60vh; display: flex;
                    align-items: center; justify-content: center; background: #f4f4f0;
                }

                /* ────── Header ────── */
                .co-header {
                    padding: 4px 0;
                    background: #f4f4f0;
                }
                .co-header-inner {
                    max-width: 1140px;
                    margin: 0 auto;
                    padding: 0 24px;
                }
                .co-back-link {
                    display: inline-flex; align-items: center; gap: 6px;
                    color: #000000ff; font-size: 14px; font-weight: 600; text-decoration: none;
                    margin-bottom: 10px;
                    margin-top:20px;
                }
                .co-back-link:hover { color: #000000ff; }
                .co-title {
                    font-family: 'Outfit', sans-serif;
                    font-size: 26px; font-weight: 800; color: #1a1a1a; margin: 0;
                }
                .co-subtitle { font-size: 12px; color: rgba(0, 0, 0, 0.45); margin-top: 3px; }

                /* ────── Layout ────── */
                .co-layout {
                    max-width: 1140px;
                    margin: 0 auto;
                    padding: 28px 24px 80px;
                    display: grid;
                    grid-template-columns: 1fr 360px;
                    gap: 24px;
                    align-items: stretch;
                    box-sizing: border-box;
                }
                .co-address-section {
                    grid-column: 1;
                    grid-row: 1;
                    height: 100%;
                }
                .co-address-section .co-card {
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                }
                .co-checkout-items {
                    grid-column: 1;
                    grid-row: 2;
                }
                .co-summary-wrap {
                    grid-column: 2;
                    grid-row: 1;
                    height: 100%;
                }
                .co-summary-wrap .co-card {
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                }

                /* ────── Card ────── */
                .co-card {
                    background: #fff;
                    border-radius: 16px;
                    padding: 22px 24px;
                    border: 1px solid #ebebeb;
                    box-shadow: 0 2px 12px rgba(0,0,0,0.05);
                    box-sizing: border-box;
                    width: 100%;
                }

                /* ────── Step header ────── */
                .co-step-header { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
                .co-step-num {
                    width: 30px; height: 30px; border-radius: 50%;
                    background: #1a1a1a; color: #f5c518;
                    display: flex; align-items: center; justify-content: center;
                    font-size: 13px; font-weight: 800; flex-shrink: 0;
                }
                .co-step-title {
                    font-family: 'Outfit', sans-serif;
                    font-size: 17px; font-weight: 700; color: #1a1a1a; margin: 0;
                }

                /* ────── Address ────── */
                .co-center-pad { display: flex; justify-content: center; padding: 28px 0; }
                .co-empty-addr {
                    text-align: center; padding: 28px 0;
                    display: flex; flex-direction: column; align-items: center; gap: 10px;
                }
                .co-empty-addr p { color: #888; font-size: 14px; font-weight: 600; margin: 0; }
                .co-addr-list { display: flex; flex-direction: column; gap: 10px; }
                .co-addr-card {
                    display: flex; align-items: flex-start; gap: 12px;
                    padding: 12px 14px; border-radius: 12px; cursor: pointer;
                    border: 1px solid #ebebeb; background: #fafafa;
                    transition: border-color 0.2s, background 0.2s;
                }
                 .co-addr-card--selected {
                    border: 1.5px solid #f5c518;
                    background: rgba(245,197,24,0.03);
                }
                @keyframes blink-addr {
                    0%, 100% { border-color: #ebebeb; background: #fafafa; }
                    50% { border-color: #f5c518; background: rgba(245,197,24,0.15); box-shadow: 0 0 8px rgba(245,197,24,0.3); }
                }
                .co-addr-card--blink {
                    animation: blink-addr 0.4s ease-in-out 2;
                }
                .co-radio {
                    width: 17px; height: 17px; border-radius: 50%; flex-shrink: 0; margin-top: 3px;
                    border: 2px solid #ccc; background: #fff; transition: border 0.2s;
                }
                .co-radio--on { border: 5px solid #f5c518; }
                .co-addr-body { flex: 1; min-width: 0; }
                .co-addr-top { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; flex-wrap: wrap; }
                .co-addr-label { font-size: 13px; font-weight: 700; color: #1a1a1a; }
                .co-default-badge {
                    font-size: 9px; font-weight: 700; color: #f5c518;
                    background: rgba(245,197,24,0.12); padding: 1px 6px; border-radius: 10px;
                }
                .co-addr-name { font-size: 13px; font-weight: 600; color: #333; }
                .co-addr-text { font-size: 11px; color: #888; line-height: 1.5; margin-top: 2px; }
                .co-addr-phone { font-size: 11px; color: #aaa; margin-top: 2px; }
                .co-addr-actions { display: flex; gap: 4px; flex-shrink: 0; margin-top: 2px; }
                .co-icon-btn {
                    background: #fff; border: 1px solid #ebebeb; border-radius: 6px;
                    padding: 6px; cursor: pointer; display: flex; align-items: center;
                    transition: border-color 0.2s;
                }
                .co-icon-btn:hover { border-color: #ddd; }
                .co-accent-btn {
                    display: inline-flex; align-items: center; gap: 6px;
                    padding: 9px 18px; background: #1a1a1a; color: #f5c518;
                    border: none; border-radius: 8px; font-size: 12px; font-weight: 700;
                    cursor: pointer; font-family: 'Inter', sans-serif;
                }
                .co-add-btn { margin-top: 12px; }

                /* ────── Address Form ────── */
                .co-form-wrap {
                    margin-top: 16px; padding: 18px 16px;
                    background: #fafafa; border-radius: 12px; border: 1px solid #ebebeb;
                }
                .co-form-header {
                    display: flex; justify-content: space-between; align-items: center;
                    margin-bottom: 14px;
                }
                .co-form-header h3 { font-size: 14px; font-weight: 700; margin: 0; color: #1a1a1a; }
                .co-close-btn { background: none; border: none; cursor: pointer; padding: 2px; }
                .co-form-grid {
                    display: grid; grid-template-columns: 1fr 1fr;
                    gap: 10px; margin-bottom: 10px;
                }
                .co-form-field { margin-bottom: 10px; }
                .co-label {
                    display: block; font-size: 10px; font-weight: 600; color: #999;
                    text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;
                }
                .co-input {
                    width: 100%; padding: 9px 11px;
                    background: #fff; border: 1px solid #e0e0e0; border-radius: 7px;
                    font-size: 13px; font-family: 'Inter', sans-serif; outline: none;
                    color: #1a1a1a; box-sizing: border-box;
                }
                .co-input:focus { border-color: #f5c518; }
                .co-save-btn {
                    display: flex; align-items: center; gap: 6px;
                    padding: 10px 18px; background: #1a1a1a; color: #f5c518;
                    border: none; border-radius: 8px; font-size: 13px; font-weight: 700;
                    cursor: pointer; font-family: 'Inter', sans-serif; margin-top: 4px;
                }
                .co-error {
                    background: rgba(239,68,68,0.07); color: #ef4444;
                    border: 1px solid rgba(239,68,68,0.15); border-radius: 8px;
                    padding: 9px 12px; font-size: 12px; font-weight: 600;
                    margin-bottom: 12px;
                }

                /* ────── Order Items ────── */
                .co-items { display: flex; flex-direction: column; }
                .co-item {
                    display: flex; align-items: flex-start; gap: 12px;
                    padding: 12px 0;
                }
                .co-item--border { border-bottom: 1px solid #f0f0f0; }
                .co-item-img {
                    width: 52px; height: 52px; border-radius: 10px;
                    overflow: hidden; flex-shrink: 0;
                    background: #f5f5f0; border: 1px solid #ebebeb;
                }
                .co-item-img img { width: 100%; height: 100%; object-fit: cover; }
                .co-item-info { flex: 1; min-width: 0; }
                .co-item-top-row {
                    display: flex; align-items: flex-start;
                    justify-content: space-between; gap: 8px;
                    margin-bottom: 4px;
                }
                .co-item-name {
                    font-size: 13px; font-weight: 600; color: #1a1a1a;
                    overflow: hidden; text-overflow: ellipsis;
                    display: -webkit-box; -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical; flex: 1; min-width: 0;
                    line-height: 1.35;
                }
                .co-item-price {
                    font-size: 13px; font-weight: 700; color: #1a1a1a;
                    white-space: nowrap; flex-shrink: 0; padding-top: 1px;
                }
                .co-item-meta {
                    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
                    margin-top: 4px;
                }
                .co-item-size {
                    font-size: 10px; color: #888; background: #f0f0eb;
                    padding: 1px 6px; border-radius: 4px;
                }
                .co-item-qty { font-size: 11px; color: #aaa; }

                /* ────── Summary ────── */
                .co-summary-title {
                    font-family: 'Outfit', sans-serif;
                    font-size: 17px; font-weight: 700; color: #1a1a1a; margin: 0 0 18px;
                }
                .co-summary-rows { display: flex; flex-direction: column; gap: 11px; margin-bottom: 14px; }
                .co-summary-row { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
                .co-summary-label { color: #888; font-weight: 500; display: flex; align-items: center; gap: 4px; }
                .co-summary-label--green { color: #16a34a; }
                .co-summary-val { font-weight: 600; color: #1a1a1a; }
                .co-summary-val--green { color: #16a34a; }
                .co-total-row {
                    border-top: 2px solid #1a1a1a; padding-top: 13px; margin-bottom: 16px;
                    display: flex; justify-content: space-between; align-items: center;
                }
                .co-total-label { font-size: 15px; font-weight: 800; color: #1a1a1a; }
                .co-total-val {
                    font-size: 22px; font-weight: 800; color: #1a1a1a;
                    font-family: 'Outfit', sans-serif;
                }
                .co-free-ship {
                    display: flex; align-items: center; gap: 7px;
                    padding: 9px 11px; background: rgba(34,197,94,0.07);
                    border-radius: 8px; margin-bottom: 14px;
                    font-size: 12px; color: #16a34a; font-weight: 600;
                }

                /* Payment Method */
                .co-pay-section { margin-bottom: 14px; }
                .co-pay-title { font-size: 12px; font-weight: 700; color: #1a1a1a; margin-bottom: 9px; text-transform: uppercase; letter-spacing: 0.4px; }
                .co-pay-option {
                    display: flex; align-items: center; gap: 10px;
                    padding: 11px 12px; border-radius: 10px; cursor: pointer;
                    border: 1px solid #ebebeb; background: #fafafa;
                    transition: all 0.18s; margin-bottom: 8px;
                }
                .co-pay-option input[type=radio] { accent-color: #f5c518; flex-shrink: 0; }
                .co-pay-option--on { border: 1.5px solid #f5c518; background: rgba(245,197,24,0.04); }
                .co-pay-name { font-size: 13px; font-weight: 600; color: #1a1a1a; }
                .co-pay-desc { font-size: 10px; color: #aaa; margin-top: 1px; }

                /* Addr warning */
                .co-addr-warn {
                    display: flex; align-items: center; gap: 7px;
                    padding: 9px 12px; border-radius: 9px; margin-bottom: 12px;
                    font-size: 12px; font-weight: 600; color: #b8960a;
                    background: rgba(245,197,24,0.09); border: 1px solid rgba(245,197,24,0.22);
                }

                /* Pay button */
                .co-pay-btn {
                    width: 100%; padding: 14px; border: none; border-radius: 12px;
                    font-size: 15px; font-weight: 700; cursor: pointer;
                    display: flex; align-items: center; justify-content: center; gap: 9px;
                    font-family: 'Inter', sans-serif; transition: all 0.18s;
                    background: linear-gradient(135deg, #f5c518, #e6b800);
                    color: #1a1a1a;
                    box-shadow: 0 4px 18px rgba(245,197,24,0.3);
                }
                .co-pay-btn--disabled {
                    background: #e0e0e0 !important; color: #aaa !important;
                    box-shadow: none !important; cursor: not-allowed !important;
                }
                .co-pay-btn:not(.co-pay-btn--disabled):hover {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 24px rgba(245,197,24,0.4);
                }

                .co-secure {
                    display: flex; align-items: center; justify-content: center; gap: 5px;
                    margin-top: 12px; font-size: 10px; color: #bbb; font-weight: 500;
                }
                .co-trust {
                    display: flex; justify-content: center; gap: 24px;
                    margin-top: 14px; padding-top: 14px; border-top: 1px solid #f0f0f0;
                }
                .co-trust-item {
                    display: flex; flex-direction: column; align-items: center; gap: 4px;
                }
                .co-trust-item span { font-size: 9px; color: #aaa; font-weight: 600; }

                /* ────── Modal ────── */
                .co-modal-bg {
                    position: fixed; inset: 0; background: rgba(0,0,0,0.5);
                    display: flex; align-items: center; justify-content: center;
                    z-index: 200; padding: 20px;
                }
                .co-modal {
                    background: #fff; border-radius: 16px; padding: 28px 24px;
                    max-width: 360px; width: 100%; text-align: center;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.2);
                    display: flex; flex-direction: column; align-items: center; gap: 8px;
                }
                .co-modal h3 { font-size: 17px; font-weight: 700; color: #1a1a1a; margin: 4px 0 0; }
                .co-modal p { color: #888; font-size: 13px; margin: 0 0 12px; }
                .co-modal-btns { display: flex; gap: 10px; width: 100%; }
                .co-modal-cancel {
                    flex: 1; padding: 10px; background: #f5f5f5; color: #555;
                    border: 1px solid #e0e0e0; border-radius: 8px;
                    font-size: 13px; font-weight: 600; cursor: pointer;
                }
                .co-modal-delete {
                    flex: 1; padding: 10px; background: #ef4444; color: #fff;
                    border: none; border-radius: 8px;
                    font-size: 13px; font-weight: 600; cursor: pointer;
                }

                /* ────── Tablet (≤1024px) ────── */
                @media (max-width: 1024px) {
                    .co-layout {
                        grid-template-columns: 1fr 320px;
                        padding: 20px 20px 80px;
                        gap: 18px;
                    }
                }

                /* ────── Mobile (≤768px) ────── */
                @media (max-width: 768px) {
                    .co-header { padding: 18px 0; }
                    .co-header-inner { padding: 0 16px; }
                    .co-title { font-size: 22px; }
                    .co-layout {
                        grid-template-columns: 1fr;
                        padding: 16px 16px 72px;
                        gap: 14px;
                    }
                    .co-summary-wrap { position: static; }
                    .co-card { padding: 18px 16px; border-radius: 14px; }
                    .co-total-val { font-size: 20px; }
                    .co-trust { gap: 16px; }
                    .co-hide-mobile { display: none !important; }
                    .co-address-section, .co-summary-wrap, .co-checkout-items {
                        grid-column: auto;
                        grid-row: auto;
                        height: auto;
                    }
                    .co-address-section .co-card, .co-summary-wrap .co-card {
                        height: auto;
                    }
                }

                /* ────── Small Mobile (≤480px) ────── */
                @media (max-width: 480px) {
                    .co-header-inner { padding: 0 14px; }
                    .co-title { font-size: 20px; }
                    .co-layout { padding: 12px 12px 72px; gap: 12px; }
                    .co-card { padding: 16px 14px; border-radius: 12px; }
                    .co-item-img { width: 46px; height: 46px; border-radius: 8px; }
                    .co-item-name { font-size: 12px; }
                    .co-item-price { font-size: 12px; }
                    .co-pay-btn { padding: 13px; font-size: 14px; }
                    .co-total-val { font-size: 19px; }
                    .co-item { gap: 10px; }
                    .co-summary-title { font-size: 15px; }
                    .co-pay-name { font-size: 12px; }
                    .co-pay-desc { font-size: 10px; }
                    .co-addr-card { padding: 10px 12px; }
                    .co-addr-label { font-size: 12px; }
                    .co-addr-name { font-size: 12px; }
                    .co-addr-text { font-size: 11px; }
                }
            `}</style>
        </div>
    );
}
