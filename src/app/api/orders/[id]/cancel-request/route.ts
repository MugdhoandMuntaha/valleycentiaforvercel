import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedUserId } from '@/lib/serverSession';
import { validateCsrfOrigin } from '@/lib/csrf';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { submitCustomerCancellationRequest } from '@/lib/services/cancellation.service';
import { getUserOrderById } from '@/lib/db/queries/order.queries';

export const dynamic = 'force-dynamic';

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const userId = await getVerifiedUserId();
        if (!userId) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        if (process.env.NODE_ENV !== 'test') {
            const clientIp = getClientIp(req);
            const rateCheck = checkRateLimit(`cancel_req_${userId}_${clientIp}`, 15, 60_000);
            if (!rateCheck.success) {
                return NextResponse.json(
                    { error: 'Too many cancellation requests. Please wait a minute and try again.' },
                    { status: 429 }
                );
            }
        }

        const body = (await req.json().catch(() => null)) as {
            reason?: unknown;
            productId?: unknown;
            productName?: unknown;
        } | null;

        const { id } = await context.params;
        const result = await submitCustomerCancellationRequest({
            orderId: id,
            sessionUserId: userId,
            reason: typeof body?.reason === 'string' ? body.reason : '',
            productId: typeof body?.productId === 'string' ? body.productId : null,
            productName: typeof body?.productName === 'string' ? body.productName : null,
        });

        if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: result.status });
        }

        const freshOrder = await getUserOrderById(id, userId);
        return NextResponse.json(
            {
                success: true,
                autoCancelMinutes: result.autoCancelMinutes,
                order: freshOrder,
            },
            { status: 200 }
        );
    } catch (err) {
        console.error('[POST /api/orders/[id]/cancel-request] Error:', err);
        return NextResponse.json({ error: 'Failed to submit cancellation request' }, { status: 500 });
    }
}
