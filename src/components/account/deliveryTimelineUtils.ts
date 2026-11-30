import type { OrderStatusHistoryItem, UserOrder } from '@/lib/db/queries/types';

export type TimelineStepState = 'completed' | 'current' | 'upcoming' | 'cancelled' | 'skipped';

export interface DeliveryTimelineStep {
    key:
        | 'placed'
        | 'pending'
        | 'decision'
        | 'processing'
        | 'shipped'
        | 'in_transit'
        | 'delivered';
    stepNumber: number;
    label: string;
    state: TimelineStepState;
    timestamp: string | null;
    note: string | null;
}

export interface DeliveryTimelineViewModel {
    steps: DeliveryTimelineStep[];
    normalizedStatus: string;
    statusLabel: string;
    isCancelled: boolean;
    isTerminal: boolean;
    exceptionBanner: {
        tone: 'error' | 'warning' | 'info';
        title: string;
        detail: string | null;
    } | null;
}

const PROGRESSIVE_ORDER = ['pending', 'confirmed', 'processing', 'shipped', 'in_transit', 'delivered'] as const;

const EARLY_PENDING_ALIASES = new Set(['pending', 'on_hold', 'scheduled', 'incomplete']);
const POST_DELIVERY_OR_PARTIAL = new Set([
    'partial_delivered',
    'return_requested',
    'returning',
    'returned',
    'return_received',
    'return_missing',
    'refunded',
]);
const TERMINAL_STATUSES = new Set([
    'delivered',
    'cancelled',
    'failed',
    'refunded',
    'returned',
    'return_received',
    'return_missing',
]);

export function isLiveTrackableStatus(status: string | null | undefined): boolean {
    const clean = (status || 'pending').toLowerCase().trim();
    return !TERMINAL_STATUSES.has(clean);
}

export function formatLifecycleStatusLabel(status: string | null | undefined): string {
    const clean = (status || 'pending').toLowerCase().trim();
    return clean.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function findHistoryEntry(
    history: OrderStatusHistoryItem[] | undefined,
    statuses: string[]
): OrderStatusHistoryItem | null {
    if (!Array.isArray(history) || history.length === 0) return null;
    const set = new Set(statuses.map((s) => s.toLowerCase()));
    for (let i = history.length - 1; i >= 0; i--) {
        const entry = history[i];
        if (entry && set.has((entry.status || '').toLowerCase())) {
            return entry;
        }
    }
    return null;
}

function getEffectiveProgressionIndex(order: Pick<UserOrder, 'status' | 'status_history'>): number {
    const clean = (order.status || 'pending').toLowerCase().trim();

    if (EARLY_PENDING_ALIASES.has(clean)) return 0; // pending
    if (clean === 'confirmed') return 1;
    if (clean === 'processing') return 2;
    if (clean === 'shipped') return 3;
    if (clean === 'in_transit' || clean === 'courier_hold') return 4;
    if (clean === 'delivered' || clean === 'partial_delivered') return 5;

    // For cancelled/failed or return/refund flows, inspect status_history to preserve genuine prior milestones
    let maxIdx = 0; // Order was always at least Pending once placed
    for (const entry of order.status_history || []) {
        const st = (entry.status || '').toLowerCase().trim();
        const idx = PROGRESSIVE_ORDER.indexOf(st as (typeof PROGRESSIVE_ORDER)[number]);
        if (idx > maxIdx) maxIdx = idx;
    }

    if (POST_DELIVERY_OR_PARTIAL.has(clean) && maxIdx < 3) {
        // Return statuses occur post-dispatch at minimum
        return 3;
    }
    return maxIdx;
}

export function buildDeliveryTimeline(order: UserOrder): DeliveryTimelineViewModel {
    const rawStatus = (order.status || 'pending').toLowerCase().trim();
    const history = Array.isArray(order.status_history) ? order.status_history : [];

    const isCancelled = rawStatus === 'cancelled' || rawStatus === 'failed';
    const isPostCancelRefund = rawStatus === 'refunded' && !findHistoryEntry(history, ['delivered', 'partial_delivered', 'shipped', 'in_transit']);
    const effectiveCancelled = isCancelled || isPostCancelRefund;

    const maxProgressIdx = getEffectiveProgressionIndex(order);

    const placedEntry = findHistoryEntry(history, ['pending', 'on_hold', 'scheduled', 'incomplete']);
    const pendingEntry = findHistoryEntry(history, ['pending', 'on_hold', 'scheduled']);
    const confirmedEntry = findHistoryEntry(history, ['confirmed']);
    const cancelledEntry = findHistoryEntry(history, ['cancelled', 'failed']);
    const processingEntry = findHistoryEntry(history, ['processing']);
    const shippedEntry = findHistoryEntry(history, ['shipped']);
    const inTransitEntry = findHistoryEntry(history, ['in_transit', 'courier_hold']);
    const deliveredEntry = findHistoryEntry(history, ['delivered', 'partial_delivered']);

    const resolveNormalState = (stageIdx: number, currentIdx: number): TimelineStepState => {
        if (effectiveCancelled) {
            return stageIdx <= maxProgressIdx ? 'completed' : 'skipped';
        }
        if (stageIdx < currentIdx) return 'completed';
        if (stageIdx === currentIdx) {
            return rawStatus === 'delivered' && stageIdx === 5 ? 'completed' : 'current';
        }
        return 'upcoming';
    };

    const currentProgressIdx =
        EARLY_PENDING_ALIASES.has(rawStatus) ? 0
        : rawStatus === 'confirmed' ? 1
        : rawStatus === 'processing' ? 2
        : rawStatus === 'shipped' ? 3
        : rawStatus === 'in_transit' || rawStatus === 'courier_hold' ? 4
        : rawStatus === 'delivered' || rawStatus === 'partial_delivered' ? 5
        : maxProgressIdx;

    // Step 3 (Confirmed / Cancelled) carries special branching display semantics
    let decisionLabel = 'Confirmed / Cancelled';
    let decisionState: TimelineStepState = 'upcoming';
    let decisionTimestamp: string | null = null;
    let decisionNote: string | null = null;

    if (effectiveCancelled) {
        const hadConfirmedBeforeCancel = Boolean(confirmedEntry) || maxProgressIdx >= 1;
        if (hadConfirmedBeforeCancel && maxProgressIdx >= 2) {
            // Cancelled later during fulfillment: mark Confirmed completed; surface cancellation banner below
            decisionLabel = 'Confirmed';
            decisionState = 'completed';
            decisionTimestamp = confirmedEntry?.created_at || null;
            decisionNote = confirmedEntry?.note || null;
        } else {
            decisionLabel = rawStatus === 'failed' ? 'Failed' : 'Cancelled';
            decisionState = 'cancelled';
            decisionTimestamp = cancelledEntry?.created_at || order.cancelled_at || null;
            decisionNote = order.cancellation_reason || cancelledEntry?.note || null;
        }
    } else if (currentProgressIdx >= 1) {
        decisionLabel = 'Confirmed';
        decisionState = resolveNormalState(1, currentProgressIdx);
        decisionTimestamp = confirmedEntry?.created_at || null;
        decisionNote = confirmedEntry?.note || null;
    }

    const steps: DeliveryTimelineStep[] = [
        {
            key: 'placed',
            stepNumber: 1,
            label: 'Order Placed',
            state: 'completed',
            timestamp: order.created_at || placedEntry?.created_at || null,
            note: placedEntry?.note || null,
        },
        {
            key: 'pending',
            stepNumber: 2,
            label: 'Pending',
            state: effectiveCancelled
                ? 'completed'
                : currentProgressIdx === 0
                    ? 'current'
                    : 'completed',
            timestamp: pendingEntry?.created_at || order.created_at || null,
            note: pendingEntry?.note || null,
        },
        {
            key: 'decision',
            stepNumber: 3,
            label: decisionLabel,
            state: decisionState,
            timestamp: decisionTimestamp,
            note: decisionNote,
        },
        {
            key: 'processing',
            stepNumber: 4,
            label: 'Processing',
            state: resolveNormalState(2, currentProgressIdx),
            timestamp: processingEntry?.created_at || null,
            note: processingEntry?.note || null,
        },
        {
            key: 'shipped',
            stepNumber: 5,
            label: 'Shipped',
            state: resolveNormalState(3, currentProgressIdx),
            timestamp: shippedEntry?.created_at || null,
            note: shippedEntry?.note || null,
        },
        {
            key: 'in_transit',
            stepNumber: 6,
            label: 'In Transit',
            state: resolveNormalState(4, currentProgressIdx),
            timestamp: inTransitEntry?.created_at || null,
            note: inTransitEntry?.note || null,
        },
        {
            key: 'delivered',
            stepNumber: 7,
            label: 'Delivered',
            state: resolveNormalState(5, currentProgressIdx),
            timestamp: order.delivered_at || deliveredEntry?.created_at || null,
            note: deliveredEntry?.note || null,
        },
    ];

    let exceptionBanner: DeliveryTimelineViewModel['exceptionBanner'] = null;
    if (effectiveCancelled) {
        exceptionBanner = {
            tone: 'error',
            title: `Order ${formatLifecycleStatusLabel(rawStatus)}`,
            detail: order.cancellation_reason || cancelledEntry?.note || 'This order has been cancelled.',
        };
    } else if (rawStatus === 'on_hold' || rawStatus === 'courier_hold') {
        exceptionBanner = {
            tone: 'warning',
            title: `Order Status: ${formatLifecycleStatusLabel(rawStatus)}`,
            detail:
                findHistoryEntry(history, [rawStatus])?.note ||
                (rawStatus === 'courier_hold'
                    ? 'Courier reported a delivery hold and is awaiting resolution.'
                    : 'Your order is temporarily on hold for verification.'),
        };
    } else if (rawStatus === 'scheduled') {
        exceptionBanner = {
            tone: 'info',
            title: 'Scheduled Delivery',
            detail: findHistoryEntry(history, ['scheduled'])?.note || 'Dispatch has been scheduled by our fulfillment team.',
        };
    } else if (POST_DELIVERY_OR_PARTIAL.has(rawStatus)) {
        exceptionBanner = {
            tone: rawStatus === 'partial_delivered' ? 'info' : 'warning',
            title: `Fulfillment Update: ${formatLifecycleStatusLabel(rawStatus)}`,
            detail: findHistoryEntry(history, [rawStatus])?.note || null,
        };
    }

    return {
        steps,
        normalizedStatus: rawStatus,
        statusLabel: formatLifecycleStatusLabel(rawStatus),
        isCancelled: effectiveCancelled,
        isTerminal: TERMINAL_STATUSES.has(rawStatus),
        exceptionBanner,
    };
}
