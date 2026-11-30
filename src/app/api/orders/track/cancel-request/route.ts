import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedUserId } from '@/lib/serverSession';
import { validateCsrfOrigin } from '@/lib/csrf';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { submitCustomerCancellationRequest } from '@/lib/services/cancellation.service';
import { getOrderByOrderNumber } from '@/lib/db/queries/order.queries';

export const dynamic = 'force-dynamic';

/**
 * Supports Request Cancellation from /track for both signed-in users and verified guest orders.
 */
export async function POST(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const userId = await getVerifiedUserId();

        if (process.env.NODE_ENV !== 'test') {
            const clientIp = getClientIp(req);
            const rateCheck = checkRateLimit(`track_cancel_req_${userId || clientIp}`, 15, 60_000);
            if (!rateCheck.success) {
                return NextResponse.json(
                    { error: 'Too many requests. Please wait a minute and try again.' },
                    { status: 429 }
                );
            }
        }

        const body = (await req.json().catch(() => null)) as {
            orderNumber?: unknown;
            phone?: unknown;
            reason?: unknown;
            productId?: unknown;
            productName?: unknown;
        } | null;

        const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber.trim() : '';
        const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';

        if (!orderNumber) {
            return NextResponse.json({ error: 'Order number is required.' }, { status: 400 });
        }

        const result = await submitCustomerCancellationRequest({
            orderNumber,
            sessionUserId: userId,
            guestPhone: phone || null,
            reason: typeof body?.reason === 'string' ? body.reason : '',
            productId: typeof body?.productId === 'string' ? body.productId : null,
            productName: typeof body?.productName === 'string' ? body.productName : null,
        });

        if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: result.status });
        }

        const freshOrder = await getOrderByOrderNumber(orderNumber, {
            userId,
            phone: phone || null,
        });

        return NextResponse.json(
            {
                success: true,
                autoCancelMinutes: result.autoCancelMinutes,
                order: freshOrder,
            },
            { status: 200 }
        );
    } catch (err) {
        console.error('[POST /api/orders/track/cancel-request] Error:', err);
        return NextResponse.json({ error: 'Failed to submit cancellation request' }, { status: 500 });
    }
}
