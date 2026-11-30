export const CANCELLATION_PRESET_REASONS = [
    'Ordered by mistake',
    'Need to change delivery address or phone number',
    'Want to change products, sizes, or quantities',
    'Delivery timeline does not match my schedule',
    'Found a better offer or no longer need the items',
] as const;

export function canCustomerCancelOrder(order: {
    status?: string | null;
}): { allowed: boolean; code: 'ok' | 'already_cancelled' | 'not_pending'; message?: string } {
    const status = (order.status || '').toLowerCase().trim();
    if (status === 'cancelled') {
        return {
            allowed: false,
            code: 'already_cancelled',
            message: 'This order is already cancelled.',
        };
    }

    if (status !== 'pending') {
        return {
            allowed: false,
            code: 'not_pending',
            message:
                status === 'confirmed' || ['processing', 'shipped', 'in_transit', 'delivered'].includes(status)
                    ? 'This order has already been confirmed and can no longer be cancelled.'
                    : `Orders in "${status.replace(/_/g, ' ')}" status cannot be cancelled.`,
        };
    }

    return { allowed: true, code: 'ok' };
}
