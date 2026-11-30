'use client';

import React, { useState } from 'react';
import {
    CheckCircle2,
    XCircle,
    Truck,
    RefreshCw,
    Clock,
    ExternalLink,
    AlertCircle,
    ChevronDown,
    ChevronUp,
} from 'lucide-react';
import type { UserOrder } from '@/lib/db/queries/types';
import {
    buildDeliveryTimeline,
    formatLifecycleStatusLabel,
    type DeliveryTimelineStep,
} from './deliveryTimelineUtils';
import { canCustomerRequestCancellation } from '@/lib/cancellationUtils';
import CancellationStatusBadge from './CancellationStatusBadge';

interface DeliveryTimelineProps {
    order: UserOrder;
    onRefresh?: () => Promise<void> | void;
    onRequestCancel?: () => void;
    refreshing?: boolean;
    variant?: 'light' | 'theme';
}

function formatShortTimestamp(iso: string | null): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function renderStepCircle(step: DeliveryTimelineStep, isTheme: boolean) {
    const isCancelled = step.state === 'cancelled';
    const isCompleted = step.state === 'completed';
    const isCurrent = step.state === 'current';
    const isSkipped = step.state === 'skipped';

    const bg = isCancelled
        ? '#dc2626'
        : isCompleted || isCurrent
            ? '#1a1a1a'
            : isTheme
                ? 'var(--color-bg-tertiary, #1c1c1e)'
                : '#f3f3f3';

    const border = isCancelled
        ? '2px solid #dc2626'
        : isCurrent
            ? '2px solid #f5c518'
            : isCompleted
                ? '2px solid #1a1a1a'
                : isTheme
                    ? '2px solid var(--color-border, #2a2a2e)'
                    : '2px solid #e0e0e0';

    const color = isCancelled
        ? '#ffffff'
        : isCompleted || isCurrent
            ? '#f5c518'
            : isSkipped
                ? '#b0b0b0'
                : isTheme
                    ? 'var(--color-text-muted, #888)'
                    : '#999';

    const ringShadow = isCurrent ? '0 0 0 4px rgba(245, 197, 24, 0.22)' : 'none';

    return (
        <div
            aria-current={isCurrent ? 'step' : undefined}
            style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: bg,
                color,
                border,
                boxShadow: ringShadow,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: 12,
                flexShrink: 0,
                position: 'relative',
                zIndex: 2,
                transition: 'all 0.2s ease',
            }}
        >
            {isCancelled ? (
                <XCircle size={17} />
            ) : isCompleted || isCurrent ? (
                <CheckCircle2 size={17} />
            ) : (
                step.stepNumber
            )}
        </div>
    );
}

export default function DeliveryTimeline({
    order,
    onRefresh,
    onRequestCancel,
    refreshing = false,
    variant = 'light',
}: DeliveryTimelineProps) {
    const [showHistory, setShowHistory] = useState(false);
    const timeline = buildDeliveryTimeline(order);
    const isTheme = variant === 'theme';
    const cancelEligibility = canCustomerRequestCancellation(order);

    const surfaceBg = isTheme ? 'var(--color-bg-secondary)' : '#ffffff';
    const surfaceBorder = isTheme ? '1px solid var(--color-border)' : '1px solid #f0f0f0';
    const textPrimary = isTheme ? 'var(--color-text-primary)' : '#1a1a1a';
    const textMuted = isTheme ? 'var(--color-text-muted)' : '#888888';
    const subCardBg = isTheme ? 'var(--color-bg-tertiary)' : '#fafafa';
    const subCardBorder = isTheme ? '1px solid var(--color-border)' : '1px solid #ededed';
    const trackBg = isTheme ? 'var(--color-border, #2a2a2e)' : '#e5e5e5';

    // Calculate desktop progress bar percentage across the 7 evenly spaced centers
    const reachedSteps = timeline.steps.filter(
        (s) => s.state === 'completed' || s.state === 'current' || s.state === 'cancelled'
    );
    const lastReachedIdx = reachedSteps.length > 0 ? reachedSteps[reachedSteps.length - 1].stepNumber - 1 : 0;
    const progressPercent = Math.min(100, Math.max(0, (lastReachedIdx / (timeline.steps.length - 1)) * 100));

    const historyItems = Array.isArray(order.status_history) ? [...order.status_history].reverse() : [];

    return (
        <div
            className="no-print"
            style={{
                background: surfaceBg,
                borderRadius: 16,
                padding: '24px 28px',
                border: surfaceBorder,
                marginBottom: 24,
                boxShadow: isTheme ? 'none' : '0 2px 10px rgba(0,0,0,0.03)',
            }}
        >
            {/* Header Row */}
            <div
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginBottom: 22,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h2
                        style={{
                            fontFamily: "'Outfit', sans-serif",
                            fontSize: 17,
                            fontWeight: 700,
                            color: textPrimary,
                            margin: 0,
                        }}
                    >
                        Delivery Timeline
                    </h2>
                    <span
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: timeline.isCancelled
                                ? 'rgba(239, 68, 68, 0.12)'
                                : timeline.normalizedStatus === 'delivered'
                                    ? 'rgba(34, 197, 94, 0.12)'
                                    : 'rgba(245, 197, 24, 0.16)',
                            color: timeline.isCancelled
                                ? '#dc2626'
                                : timeline.normalizedStatus === 'delivered'
                                    ? '#16a34a'
                                    : isTheme
                                        ? 'var(--color-accent)'
                                        : '#9a6b00',
                        }}
                    >
                        {timeline.statusLabel}
                    </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {cancelEligibility.allowed && onRequestCancel && (
                        <button
                            type="button"
                            onClick={onRequestCancel}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 12px',
                                borderRadius: 999,
                                border: '1px solid rgba(220, 38, 38, 0.35)',
                                background: '#fff5f5',
                                color: '#dc2626',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            <XCircle size={12} />
                            Request Cancellation
                        </button>
                    )}

                    {onRefresh && (
                        <button
                            type="button"
                            onClick={() => onRefresh()}
                            disabled={refreshing}
                            aria-label="Refresh delivery status"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 12px',
                                borderRadius: 999,
                                border: subCardBorder,
                                background: subCardBg,
                                color: textPrimary,
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: refreshing ? 'wait' : 'pointer',
                            }}
                        >
                            <RefreshCw
                                size={12}
                                style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined}
                            />
                            {refreshing ? 'Syncing...' : 'Sync Status'}
                        </button>
                    )}
                </div>
            </div>

            {order.status === 'pending' && order.cancellation_request?.status === 'pending' && (
                <CancellationStatusBadge
                    cancellationRequest={order.cancellation_request}
                    onExpired={onRefresh}
                />
            )}

            {/* Desktop Horizontal 7-Step Connected Stepper */}
            <div className="delivery-timeline-desktop" style={{ position: 'relative', marginBottom: 22 }}>
                {/* Connector Track between node centers (7 columns -> starts at 7.14%, spans 85.7%) */}
                <div
                    aria-hidden="true"
                    style={{
                        position: 'absolute',
                        top: 16,
                        left: '7.14%',
                        right: '7.14%',
                        height: 3,
                        background: trackBg,
                        borderRadius: 999,
                        zIndex: 1,
                        overflow: 'hidden',
                    }}
                >
                    <div
                        style={{
                            width: `${progressPercent}%`,
                            height: '100%',
                            background: timeline.isCancelled ? '#dc2626' : '#1a1a1a',
                            borderRadius: 999,
                            transition: 'width 0.35s ease',
                        }}
                    />
                </div>

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                        gap: 6,
                        position: 'relative',
                        zIndex: 2,
                    }}
                >
                    {timeline.steps.map((step) => {
                        const formattedTime = formatShortTimestamp(step.timestamp);
                        const isReached =
                            step.state === 'completed' || step.state === 'current' || step.state === 'cancelled';

                        return (
                            <div
                                key={step.key}
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    textAlign: 'center',
                                    minWidth: 0,
                                }}
                            >
                                {renderStepCircle(step, isTheme)}
                                <span
                                    style={{
                                        marginTop: 8,
                                        fontSize: 12,
                                        lineHeight: 1.25,
                                        fontWeight: isReached ? 700 : 500,
                                        color:
                                            step.state === 'cancelled'
                                                ? '#dc2626'
                                                : isReached
                                                    ? textPrimary
                                                    : textMuted,
                                        textDecoration: step.state === 'skipped' ? 'line-through' : 'none',
                                        opacity: step.state === 'skipped' ? 0.65 : 1,
                                    }}
                                >
                                    {step.label}
                                </span>
                                {formattedTime && (
                                    <span
                                        style={{
                                            marginTop: 3,
                                            fontSize: 10,
                                            color: textMuted,
                                            lineHeight: 1.2,
                                        }}
                                    >
                                        {formattedTime}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Mobile Vertical Stepper */}
            <div className="delivery-timeline-mobile" style={{ display: 'none', flexDirection: 'column', gap: 0, marginBottom: 20 }}>
                {timeline.steps.map((step, index) => {
                    const formattedTime = formatShortTimestamp(step.timestamp);
                    const isLast = index === timeline.steps.length - 1;
                    const isReached =
                        step.state === 'completed' || step.state === 'current' || step.state === 'cancelled';

                    return (
                        <div key={step.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                {renderStepCircle(step, isTheme)}
                                {!isLast && (
                                    <div
                                        aria-hidden="true"
                                        style={{
                                            width: 2,
                                            height: 26,
                                            background: isReached && timeline.steps[index + 1]?.state !== 'upcoming'
                                                ? (timeline.isCancelled ? '#dc2626' : '#1a1a1a')
                                                : trackBg,
                                            margin: '3px 0',
                                        }}
                                    />
                                )}
                            </div>
                            <div style={{ paddingTop: 6, paddingBottom: isLast ? 0 : 12, minWidth: 0, flex: 1 }}>
                                <div
                                    style={{
                                        fontSize: 13,
                                        fontWeight: isReached ? 700 : 500,
                                        color:
                                            step.state === 'cancelled'
                                                ? '#dc2626'
                                                : isReached
                                                    ? textPrimary
                                                    : textMuted,
                                        textDecoration: step.state === 'skipped' ? 'line-through' : 'none',
                                        opacity: step.state === 'skipped' ? 0.65 : 1,
                                    }}
                                >
                                    {step.label}
                                </div>
                                {formattedTime && (
                                    <div style={{ fontSize: 11, color: textMuted, marginTop: 2 }}>{formattedTime}</div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Exception / Cancellation / Hold Banner */}
            {timeline.exceptionBanner && (
                <div
                    style={{
                        padding: '12px 16px',
                        borderRadius: 12,
                        marginBottom: 16,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        background:
                            timeline.exceptionBanner.tone === 'error'
                                ? 'rgba(239, 68, 68, 0.08)'
                                : timeline.exceptionBanner.tone === 'warning'
                                    ? 'rgba(245, 158, 11, 0.1)'
                                    : 'rgba(6, 182, 212, 0.1)',
                        border:
                            timeline.exceptionBanner.tone === 'error'
                                ? '1px solid rgba(239, 68, 68, 0.25)'
                                : timeline.exceptionBanner.tone === 'warning'
                                    ? '1px solid rgba(245, 158, 11, 0.3)'
                                    : '1px solid rgba(6, 182, 212, 0.3)',
                        color:
                            timeline.exceptionBanner.tone === 'error'
                                ? '#b91c1c'
                                : timeline.exceptionBanner.tone === 'warning'
                                    ? '#b45309'
                                    : '#0e7490',
                        fontSize: 13,
                    }}
                >
                    <AlertCircle size={16} style={{ marginTop: 1, flexShrink: 0 }} />
                    <div>
                        <div style={{ fontWeight: 700 }}>{timeline.exceptionBanner.title}</div>
                        {timeline.exceptionBanner.detail && (
                            <div style={{ fontSize: 12, marginTop: 2, opacity: 0.9 }}>
                                {timeline.exceptionBanner.detail}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Courier & Tracking Details Banner */}
            <div
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 16,
                    padding: '14px 18px',
                    background: subCardBg,
                    borderRadius: 12,
                    border: subCardBorder,
                }}
            >
                <div style={{ flex: '1 1 180px' }}>
                    <div
                        style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: textMuted,
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                        }}
                    >
                        Tracking Number
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: textPrimary, marginTop: 2 }}>
                        {order.tracking_number ? (
                            <span className="selectable">{order.tracking_number}</span>
                        ) : (
                            'Assigned upon dispatch'
                        )}
                    </div>
                </div>

                {order.courier_provider && (
                    <div style={{ flex: '1 1 160px' }}>
                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: textMuted,
                                textTransform: 'uppercase',
                                letterSpacing: 0.5,
                            }}
                        >
                            Courier Service
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: textPrimary, marginTop: 2, textTransform: 'capitalize' }}>
                            {order.courier_provider}
                            {order.courier_status ? ` · ${formatLifecycleStatusLabel(order.courier_status)}` : ''}
                        </div>
                    </div>
                )}

                {order.estimated_delivery && (
                    <div style={{ flex: '1 1 160px' }}>
                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: textMuted,
                                textTransform: 'uppercase',
                                letterSpacing: 0.5,
                            }}
                        >
                            Estimated Delivery
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: textPrimary, marginTop: 2 }}>
                            {new Date(order.estimated_delivery).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                            })}
                        </div>
                    </div>
                )}

                {order.tracking_url && (
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        <a
                            href={order.tracking_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: 13,
                                fontWeight: 700,
                                color: '#0891b2',
                                textDecoration: 'none',
                            }}
                        >
                            <Truck size={14} /> Open Courier Tracker <ExternalLink size={12} />
                        </a>
                    </div>
                )}
            </div>

            {/* Collapsible Detailed OMS Status Log */}
            {historyItems.length > 0 && (
                <div style={{ marginTop: 14 }}>
                    <button
                        type="button"
                        onClick={() => setShowHistory((prev) => !prev)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: textMuted,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        <Clock size={13} />
                        Order Activity Log ({historyItems.length})
                        {showHistory ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>

                    {showHistory && (
                        <div
                            style={{
                                marginTop: 10,
                                paddingLeft: 12,
                                borderLeft: `2px solid ${trackBg}`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 10,
                            }}
                        >
                            {historyItems.map((entry, idx) => (
                                <div key={`${entry.status}_${idx}`} style={{ fontSize: 12 }}>
                                    <div style={{ fontWeight: 700, color: textPrimary }}>
                                        {formatLifecycleStatusLabel(entry.status)}
                                        {entry.created_at && (
                                            <span style={{ fontWeight: 500, color: textMuted, marginLeft: 8, fontSize: 11 }}>
                                                {formatShortTimestamp(entry.created_at)}
                                            </span>
                                        )}
                                    </div>
                                    {entry.note && (
                                        <div style={{ color: textMuted, marginTop: 2 }}>{entry.note}</div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <style>{`
                @media (max-width: 720px) {
                    .delivery-timeline-desktop { display: none !important; }
                    .delivery-timeline-mobile { display: flex !important; }
                }
            `}</style>
        </div>
    );
}
