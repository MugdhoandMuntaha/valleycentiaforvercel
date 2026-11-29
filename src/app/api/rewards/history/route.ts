import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getUserRewardHistory } from '@/lib/db/rewards.queries';

export async function GET(req: NextRequest) {
    try {
        const { userId } = await auth();
        const isPreview = req.nextUrl.searchParams.get('preview') === '1';

        const isDev = process.env.NODE_ENV === 'development';
        let effectiveUserId = userId;
        if (!effectiveUserId && isDev && isPreview) {
            effectiveUserId = 'preview_mugdho';
        }

        if (!effectiveUserId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        if (isDev && effectiveUserId === 'preview_mugdho') {
            // Mock sample history for preview
            const history = [
                {
                    id: 'tx_1',
                    _id: 'tx_1',
                    points: 50,
                    type: 'earned',
                    description: 'Order #VC-8921 Delivery Complete (৳5,000)',
                    orderId: 'VC-8921',
                    eligibleAmount: 5000,
                    createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
                },
                {
                    id: 'tx_2',
                    _id: 'tx_2',
                    points: 83,
                    type: 'earned',
                    description: 'Order #VC-8742 Delivery Complete (৳8,300)',
                    orderId: 'VC-8742',
                    eligibleAmount: 8300,
                    createdAt: new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString(),
                },
            ];
            return NextResponse.json({ success: true, history });
        }

        const history = await getUserRewardHistory(effectiveUserId);
        return NextResponse.json({ success: true, history });
    } catch (err) {
        console.error('Error fetching rewards history:', err);
        return NextResponse.json({ error: 'Failed to fetch rewards history' }, { status: 500 });
    }
}

