import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { processExpiredCancellationRequestsInternal } from '@/lib/db/omsInternal';

/**
 * Automated Cron Sweep: Cancels any pending orders whose customer cancellation request
 * exceeded the OMS Admin SLA time limit. Protected by CRON_SECRET.
 */
export async function GET(req: NextRequest) {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const expectedSecret = process.env.CRON_SECRET;

    if (!expectedSecret) {
        return NextResponse.json({ error: 'CRON_SECRET is not configured' }, { status: 500 });
    }

    const expectedBuf = Buffer.from(expectedSecret);
    const givenBuf = Buffer.from(token);

    if (expectedBuf.length !== givenBuf.length || !crypto.timingSafeEqual(expectedBuf, givenBuf)) {
        return NextResponse.json({ error: 'Unauthorized: Invalid cron secret' }, { status: 401 });
    }

    try {
        const result = await processExpiredCancellationRequestsInternal();
        return NextResponse.json({
            success: true,
            processedCount: result.processedCount,
            cancelledOrderNumbers: result.cancelledOrderNumbers,
        });
    } catch (err) {
        console.error('[Cron cancellation-auto-cancel] Error:', err);
        return NextResponse.json(
            { success: false, error: 'Failed to process expired cancellation requests' },
            { status: 500 }
        );
    }
}
