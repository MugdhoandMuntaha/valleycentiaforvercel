import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { OrderService } from '@/lib/services/order.service';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { sanitizeNoSql } from '@/lib/sanitize';
import { validateCsrfOrigin } from '@/lib/csrf';

/**
 * Controller: Initiate Online Gateway Payment
 *
 * Production protections:
 * - Rate limiting (max 15 payment session inits per minute per IP)
 * - NoSQL injection sanitization
 * - Server-derived authenticated Clerk userId (ignores client-spoofed userId)
 * - Delegates canonical pricing & gateway initialization to OrderService
 */
export async function POST(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        // 1. Rate Limiting Protection
        const clientIp = getClientIp(req);
        const rateCheck = checkRateLimit(`pay_init_${clientIp}`, 15, 60000);
        if (!rateCheck.success) {
            return NextResponse.json(
                { error: 'Too many payment requests. Please wait a moment before trying again.' },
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
        const { items, address, shipping, couponCode, email, checkoutMode } = body;
        const idempotencyKey = req.headers.get('x-idempotency-key') || req.headers.get('idempotency-key') || body.idempotencyKey || null;

        if (!items?.length || !address) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
        const userAgent = req.headers.get('user-agent') || null;
        const normalizedMode =
            checkoutMode === 'buy_now' || checkoutMode === 'selected' ? checkoutMode : 'cart';

        const result = await OrderService.initiateOnlinePayment({
            userId: sessionUserId || 'guest',
            email,
            items,
            address,
            shipping,
            couponCode,
            checkoutMode: normalizedMode,
            idempotencyKey,
            baseUrl,
            ip: clientIp,
            userAgent,
        });

        if (!result.success || !result.gatewayUrl) {
            return NextResponse.json(
                { error: result.error || 'Payment gateway initialization failed' },
                { status: 500 }
            );
        }

        return NextResponse.json({
            url: result.gatewayUrl,
            orderNumber: result.orderNumber,
        });
    } catch (err) {
        console.error('[PaymentInitControllerError]', err);
        const msg = err instanceof Error ? err.message : 'Internal server error';
        const status = msg.startsWith('403:') || /suspended|restricted|blocked/i.test(msg)
            ? 403
            : /insufficient stock/i.test(msg)
                ? 409
                : /invalid|missing|coupon|minimum order|not available|no longer available|at least one item|selected size/i.test(msg)
                    ? 400
                    : 500;
        const clientError = status === 500 ? 'Internal server error' : msg.replace(/^403:\s*/, '');
        return NextResponse.json(
            { error: clientError },
            { status }
        );
    }
}
