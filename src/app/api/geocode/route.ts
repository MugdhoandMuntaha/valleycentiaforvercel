import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
    try {
        const clientIp = getClientIp(req);
        const rateCheck = checkRateLimit(`geo_${clientIp}`, 20, 60_000);
        if (!rateCheck.success) {
            return NextResponse.json({ error: 'Too many geolocation requests. Please wait a minute.' }, { status: 429 });
        }

        const { searchParams } = new URL(req.url);
        const latRaw = searchParams.get('lat');
        const lonRaw = searchParams.get('lon');

        if (!latRaw || !lonRaw) {
            return NextResponse.json({ error: 'Missing coordinates (lat, lon)' }, { status: 400 });
        }

        const lat = Number(latRaw);
        const lon = Number(lonRaw);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            return NextResponse.json({ error: 'Invalid coordinate range (lat must be -90..90, lon -180..180)' }, { status: 400 });
        }

        // Call OSM Nominatim API with identifying User-Agent headers
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&accept-language=en`;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6_000);
        let response: Response;
        try {
            response = await fetch(url, {
                headers: {
                    'User-Agent': 'ValleyCentiaApp/1.0 (contact@valleycentia.com)',
                },
                signal: controller.signal,
            });
        } finally {
            clearTimeout(timer);
        }

        if (!response.ok) {
            console.error('Nominatim request failed:', response.statusText);
            return NextResponse.json({ error: 'Failed to retrieve address details from geolocation service.' }, { status: 502 });
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (err) {
        console.error('Reverse geocoding error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
