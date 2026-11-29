import { NextResponse } from 'next/server';
import { getNavigationState } from '@/lib/db/queries';

export const revalidate = 60; // Cached via Next ISR / data cache

export async function GET() {
    try {
        const state = await getNavigationState();
        return NextResponse.json({
            enabled: state.enabled,
            items: state.items || [],
        }, { status: 200 });
    } catch (err: unknown) {
        console.error('[GET /api/navigation] Error:', err);
        return NextResponse.json({ error: 'Failed to fetch navigation' }, { status: 500 });
    }
}

