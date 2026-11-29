import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { OrderService } from '@/lib/services/order.service';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { sanitizeNoSql } from '@/lib/sanitize';
import { validateCsrfOrigin } from '@/lib/csrf';

/**
 * REST Endpoint: POST /api/payment/cod
 *
 * Production protections:
 * - Rate limiting (max 10 checkout orders per minute per IP)
 * - NoSQL injection sanitization
 * - Server-derived authenticated Clerk userId (ignores client-spoofed userId)
 * - Idempotency via 'Idempotency-Key' header or body
 * - Server-side canonical price re-validation via OrderService
 */
export async function POST(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        // 1. Rate Limiting Protection
        const clientIp = getClientIp(req);
        const rateCheck = checkRateLimit(`cod_${clientIp}`, 10, 60000);
        if (!rateCheck.success) {
            return NextResponse.json(
                { error: 'Too many requests. Please wait a moment before trying again.' },
                {
                    status: 429,
                    headers: {
                        'Retry-After': String(Math.ceil((rateCheck.reset - Date.now()) / 1000)),
                        'X-RateLimit-Limit': String(rateCheck.limit),
                        'X-RateLimit-Remaining': '0',
                    },
                }
            );
        }

        // 2. Resolve verified session user strictly on server
        let sessionUserId: string | null = null;
        try {
            const session = await auth();
            sessionUserId = session?.userId || null;
        } catch {
            sessionUserId = null;
        }

        // 3. Parse & Sanitize Input
        const rawBody = await req.json();
        const body = sanitizeNoSql(rawBody);
        const { email, items, address, shipping, couponCode, checkoutMode } = body;

        if (!items?.length || !address) {
            return NextResponse.json({ error: 'Missing required delivery or item fields' }, { status: 400 });
        }

        const idempotencyKey = req.headers.get('idempotency-key') || body.idempotencyKey || null;
        const normalizedMode =
            checkoutMode === 'buy_now' || checkoutMode === 'selected' ? checkoutMode : 'cart';

        // 4. Delegate to Domain Service
        const userAgent = req.headers.get('user-agent') || null;
        const result = await OrderService.createCodOrder({
            userId: sessionUserId || 'guest',
            email,
            items,
            address,
            shipping,
            couponCode,
            checkoutMode: normalizedMode,
            idempotencyKey,
            ip: clientIp,
            userAgent,
        });

        return NextResponse.json(result);
    } catch (err) {
        console.error('COD order error:', err);
        const msg = err instanceof Error ? err.message : 'Internal server error';
        const status = msg.startsWith('403:') || /suspended|restricted|blocked/i.test(msg)
            ? 403
            : /insufficient stock/i.test(msg)
                ? 409
                : /invalid|missing|coupon|minimum order|not available|no longer available|at least one item|selected size/i.test(msg)
                    ? 400
                    : 500;
        const clientError = status === 500 ? 'Internal server error' : msg.replace(/^403:\s*/, '');
        return NextResponse.json({ error: clientError }, { status });
    }
}
