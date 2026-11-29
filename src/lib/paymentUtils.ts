export type CheckoutModeType = 'cart' | 'selected' | 'buy_now';

export interface SslValidationPayload {
    status?: string | null;
    tran_id?: string | null;
    amount?: string | number | null;
}

export function resolveCanonicalShippingCost(params: {
    subtotal: number;
    isFreeShippingCoupon: boolean;
    shippingCity?: string | null;
    freeShippingThreshold: number;
    dhakaFee: number;
    outsideDhakaFee: number;
}): number {
    if (params.isFreeShippingCoupon || params.subtotal >= params.freeShippingThreshold) {
        return 0;
    }
    const isDhaka = Boolean(params.shippingCity && params.shippingCity.toLowerCase().includes('dhaka'));
    return isDhaka ? params.dhakaFee : params.outsideDhakaFee;
}

/**
 * Validates the server-to-server response from SSLCommerz validation API.
 * Strictly rejects missing status, non-VALID statuses, mismatched tran_id, or underpaid amounts.
 */
export function isValidSslCommerzValidationResponse(params: {
    responseOk: boolean;
    valData: SslValidationPayload | null | undefined;
    expectedTranId: string;
    expectedTotal: number;
}): boolean {
    if (!params.responseOk || !params.valData) return false;
    const status = String(params.valData.status || '').toUpperCase();
    if (status !== 'VALID' && status !== 'VALIDATED') return false;

    if (!params.valData.tran_id || String(params.valData.tran_id) !== params.expectedTranId) {
        return false;
    }

    if (params.valData.amount === undefined || params.valData.amount === null || params.valData.amount === '') {
        return false;
    }
    const paidAmount = Number(params.valData.amount);
    if (!Number.isFinite(paidAmount) || Math.abs(paidAmount - params.expectedTotal) > 1) {
        return false;
    }

    return true;
}

/**
 * Computes which database CartItem records should be removed after order placement/capture.
 * - 'buy_now': preserve existing cart completely (returns null)
 * - 'selected': delete only the ordered (productId, sizeId) items
 * - 'cart': delete all CartItem rows for the user
 */
export function buildSelectiveCartDeletePlan(params: {
    userId: string;
    checkoutMode?: string | null;
    orderItems: Array<{ productId: unknown; sizeId?: unknown }>;
}): { action: 'skip' | 'delete_all' | 'delete_selected'; filter?: Record<string, unknown> } {
    const mode = params.checkoutMode || 'cart';
    if (mode === 'buy_now') {
        return { action: 'skip' };
    }
    if (mode === 'selected' && params.orderItems.length > 0) {
        return {
            action: 'delete_selected',
            filter: {
                userId: params.userId,
                $or: params.orderItems.map((item) => ({
                    productId: item.productId,
                    sizeId: item.sizeId || null,
                })),
            },
        };
    }
    return {
        action: 'delete_all',
        filter: { userId: params.userId },
    };
}
