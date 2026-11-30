import { NextRequest, NextResponse } from 'next/server';
import { getUserOrderById } from '@/lib/db/queries/order.queries';
import { getVerifiedUserId } from '@/lib/serverSession';

export const dynamic = 'force-dynamic';

/**
 * Live customer order detail endpoint (no-store) so Storefront timelines stay in sync with OMS updates.
 */
export async function GET(
    _req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const userId = await getVerifiedUserId();
        if (!userId) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        const { id } = await context.params;
        const order = await getUserOrderById(id, userId);
        if (!order) {
            return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        }

        return NextResponse.json(
            { order },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'no-store, no-cache, must-revalidate',
                },
            }
        );
    } catch (err) {
        console.error('[GET /api/orders/[id]] Error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
