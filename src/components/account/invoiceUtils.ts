export function formatMoney(amount: number): string {
    return `৳${Number(amount || 0).toLocaleString()}`;
}

export function maskReference(ref?: string | null): string {
    if (!ref) return '••••';
    const clean = ref.trim();
    if (clean.length <= 4) return '••••';
    return `••••${clean.slice(-4)}`;
}

export interface PaymentBannerInfo {
    kind: 'cod' | 'paid' | 'cancelled' | 'refunded' | 'failed' | 'pending';
    title: string;
    subtitle: string;
    totalLabel: string;
    cashNote: boolean;
}

export function resolvePaymentBanner(
    status?: string | null,
    paymentStatus?: string | null,
    paymentMethod?: string | null,
    transactionId?: string | null,
    cancellationReason?: string | null
): PaymentBannerInfo {
    const rawStatus = (status || '').toLowerCase();
    const rawPaymentStatus = (paymentStatus || '').toLowerCase();
    const rawMethod = (paymentMethod || '').toLowerCase();

    if (rawStatus === 'cancelled') {
        return {
            kind: 'cancelled',
            title: 'Order Cancelled',
            subtitle: cancellationReason || 'No payment due',
            totalLabel: 'Total',
            cashNote: false,
        };
    }

    if (rawStatus === 'failed' || rawPaymentStatus === 'failed') {
        return {
            kind: 'failed',
            title: 'Payment Failed',
            subtitle: cancellationReason || 'Online payment was not completed',
            totalLabel: 'Total',
            cashNote: false,
        };
    }

    if (rawStatus === 'refunded' || rawPaymentStatus === 'refunded') {
        return {
            kind: 'refunded',
            title: 'Payment Refunded',
            subtitle: cancellationReason || 'Refund processed to original method',
            totalLabel: 'Total Refunded',
            cashNote: false,
        };
    }

    const isPaid =
        rawPaymentStatus === 'paid' ||
        rawPaymentStatus === 'captured' ||
        rawPaymentStatus === 'success' ||
        (Boolean(transactionId) && rawMethod !== 'cod' && rawPaymentStatus !== 'failed' && rawPaymentStatus !== 'pending');

    if (isPaid) {
        let methodLabel = 'Card / Online';
        if (rawMethod.includes('bkash')) methodLabel = 'bKash';
        else if (rawMethod.includes('nagad')) methodLabel = 'Nagad';
        else if (rawMethod.includes('card') || rawMethod.includes('visa') || rawMethod.includes('master')) methodLabel = 'Debit/Credit Card';
        else if (rawMethod.includes('ssl') || transactionId) methodLabel = 'Online Gateway';
        else if (paymentMethod) methodLabel = paymentMethod;

        return {
            kind: 'paid',
            title: `Paid via ${methodLabel}`,
            subtitle: `Ref: ${maskReference(transactionId)}`,
            totalLabel: 'Total Paid',
            cashNote: false,
        };
    }

    const isCOD =
        rawMethod === 'cod' ||
        rawMethod.includes('cash') ||
        !paymentMethod;

    if (isCOD) {
        return {
            kind: 'cod',
            title: 'Cash on Delivery',
            subtitle: 'Payment due on delivery',
            totalLabel: 'Total Due',
            cashNote: true,
        };
    }

    return {
        kind: 'pending',
        title: `Payment: ${paymentStatus || 'Pending'}`,
        subtitle: `Method: ${paymentMethod || 'Online'}`,
        totalLabel: 'Total Due',
        cashNote: false,
    };
}

