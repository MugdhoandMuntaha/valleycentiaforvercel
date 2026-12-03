import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { syncAllClerkUsersFromApi } from '@/lib/syncClerkUsers';

function timingSafeCompare(a: string, b: string): boolean {
    if (!a || !b) return false;
    const bufA = Buffer.from(a, 'utf-8');
    const bufB = Buffer.from(b, 'utf-8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Internal server-to-server endpoint allowing admin-panel to trigger a Clerk -> MongoDB user sync
 * using the shared REVALIDATE_SECRET when CLERK_SECRET_KEY lives on the storefront service.
 */
export async function POST(req: NextRequest) {
    try {
        const configuredSecret = process.env.REVALIDATE_SECRET;
        if (!configuredSecret) {
            return NextResponse.json({ error: 'REVALIDATE_SECRET not configured' }, { status: 500 });
        }

        const headerSecret = req.headers.get('x-revalidate-secret') || '';
        const authHeader = req.headers.get('authorization') || '';
        const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const providedSecret = headerSecret.trim() || bearerSecret;

        if (!timingSafeCompare(providedSecret, configuredSecret)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const result = await syncAllClerkUsersFromApi();
        return NextResponse.json(result, { status: result.ok ? 200 : 502 });
    } catch (err) {
        console.error('[Internal Sync Clerk Users] Error:', err);
        return NextResponse.json({ error: 'Failed to sync Clerk users' }, { status: 500 });
    }
}
