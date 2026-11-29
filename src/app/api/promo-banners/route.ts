import { NextResponse } from 'next/server';
import { getPromoBanners } from '@/lib/db/queries';

export const revalidate = 60; // Cached via Next ISR / data cache

export async function GET() {
    try {
        const banners = await getPromoBanners();
        return NextResponse.json({ banners }, { status: 200 });
    } catch (err: unknown) {
        console.error('[GET /api/promo-banners] Error:', err);
        return NextResponse.json({ error: 'Failed to fetch promo banners' }, { status: 500 });
    }
}

