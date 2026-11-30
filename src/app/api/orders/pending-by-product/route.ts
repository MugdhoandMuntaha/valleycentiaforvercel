import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedUserId } from '@/lib/serverSession';
import { getUserOrders } from '@/lib/db/queries/order.queries';
import { getCancellationAutoCancelMinutes } from '@/lib/services/cancellation.service';

export const dynamic = 'force-dynamic';

/**
 * Returns the authenticated user's currently pending orders containing the specified productId
 * so product detail pages can expose "Request Cancellation" strictly while pending.
 */
export async function GET(req: NextRequest) {
    try {
        const userId = await getVerifiedUserId();
        if (!userId) {
            return NextResponse.json({ pendingOrders: [], cancelWindowMinutes: 30 }, { status: 200 });
        }

        const productId = (req.nextUrl.searchParams.get('productId') || '').trim();
        if (!productId) {
            return NextResponse.json({ pendingOrders: [], cancelWindowMinutes: 30 }, { status: 200 });
        }

        const [orders, cancelWindowMinutes] = await Promise.all([
            getUserOrders(userId),
            getCancellationAutoCancelMinutes(),
        ]);

        const matching = orders.filter(
            (ord) =>
                ord.status === 'pending' &&
                Array.isArray(ord.order_items) &&
                ord.order_items.some((it) => String(it.product_id) === productId)
        );

        return NextResponse.json(
            { pendingOrders: matching, cancelWindowMinutes },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'no-store, no-cache, must-revalidate',
                },
            }
        );
    } catch (err) {
        console.error('[GET /api/orders/pending-by-product] Error:', err);
        return NextResponse.json({ pendingOrders: [], cancelWindowMinutes: 30 }, { status: 200 });
    }
}
