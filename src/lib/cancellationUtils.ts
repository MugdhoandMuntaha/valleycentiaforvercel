export const DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES = 30;
export const MIN_CANCELLATION_AUTO_CANCEL_MINUTES = 1;
export const MAX_CANCELLATION_AUTO_CANCEL_MINUTES = 1440;

export const CANCELLATION_PRESET_REASONS = [
    'Ordered by mistake',
    'Need to change delivery address or phone number',
    'Want to change products, sizes, or quantities',
    'Delivery timeline does not match my schedule',
    'Found a better offer or no longer need the items',
] as const;

export function clampCancellationWindowMinutes(raw: unknown): number {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return DEFAULT_CANCELLATION_AUTO_CANCEL_MINUTES;
    }
    return Math.min(
        MAX_CANCELLATION_AUTO_CANCEL_MINUTES,
        Math.max(MIN_CANCELLATION_AUTO_CANCEL_MINUTES, Math.round(parsed))
    );
}

export function canCustomerRequestCancellation(order: {
    status?: string | null;
    cancellation_request?: { status?: string | null } | null;
    cancellationRequest?: { status?: string | null } | null;
}): { allowed: boolean; code: 'ok' | 'already_requested' | 'not_pending'; message?: string } {
    const status = (order.status || '').toLowerCase().trim();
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

    const reqStatus = (
        order.cancellation_request?.status ||
        order.cancellationRequest?.status ||
        'none'
    )
        .toLowerCase()
        .trim();

    if (reqStatus === 'pending') {
        return {
            allowed: false,
            code: 'already_requested',
            message: 'A cancellation request is already pending OMS review.',
        };
    }

    return { allowed: true, code: 'ok' };
}

export function isCancellationDeadlineExpired(
    order: {
        status?: string | null;
        cancellationRequest?: { status?: string | null; deadlineAt?: Date | string | null } | null;
        cancellation_request?: { status?: string | null; deadline_at?: string | null } | null;
    },
    nowMs = Date.now()
): boolean {
    const status = (order.status || '').toLowerCase().trim();
    if (status !== 'pending') return false;

    const reqStatus = (
        order.cancellationRequest?.status ||
        order.cancellation_request?.status ||
        'none'
    )
        .toLowerCase()
        .trim();
    if (reqStatus !== 'pending') return false;

    const rawDeadline =
        order.cancellationRequest?.deadlineAt ?? order.cancellation_request?.deadline_at ?? null;
    if (!rawDeadline) return false;

    const deadlineMs = new Date(rawDeadline).getTime();
    if (Number.isNaN(deadlineMs)) return false;

    return deadlineMs <= nowMs;
}

export function formatCountdownRemaining(
    deadlineIso: string | Date | null | undefined,
    nowMs = Date.now()
): { expired: boolean; remainingMs: number; label: string } {
    if (!deadlineIso) {
        return { expired: false, remainingMs: 0, label: 'Calculating...' };
    }
    const deadlineMs = new Date(deadlineIso).getTime();
    if (Number.isNaN(deadlineMs)) {
        return { expired: false, remainingMs: 0, label: 'Calculating...' };
    }
    const remainingMs = Math.max(0, deadlineMs - nowMs);
    if (remainingMs <= 0) {
        return { expired: true, remainingMs: 0, label: 'Auto-cancelling...' };
    }

    const totalSec = Math.ceil(remainingMs / 1000);
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;

    if (hours > 0) {
        return {
            expired: false,
            remainingMs,
            label: `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`,
        };
    }
    if (minutes > 0) {
        return {
            expired: false,
            remainingMs,
            label: `${minutes}m ${String(seconds).padStart(2, '0')}s`,
        };
    }
    return {
        expired: false,
        remainingMs,
        label: `${seconds}s`,
    };
}
