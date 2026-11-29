import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { sanitizeNoSql } from '@/lib/sanitize';
import { sanitizeChatHistory, type ChatPageContext } from '@/lib/ai/chatbotTypes';
import { gatherChatbotToolContext } from '@/lib/ai/chatbotTools';
import { generateChatResponse } from '@/lib/ai/chatbotEngine';

export async function POST(req: NextRequest) {
    try {
        const clientIp = getClientIp(req);
        const rateCheck = checkRateLimit(`ai_chat_${clientIp}`, 25, 60_000);
        if (!rateCheck.success) {
            return NextResponse.json(
                { error: 'Rate limit exceeded. Please wait a minute before sending more messages.' },
                {
                    status: 429,
                    headers: {
                        'Retry-After': String(Math.max(1, Math.ceil((rateCheck.reset - Date.now()) / 1000))),
                    },
                }
            );
        }

        let rawBody: unknown;
        try {
            rawBody = await req.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
        }

        const body = sanitizeNoSql(rawBody) as Record<string, unknown> | null;
        if (!body || typeof body !== 'object') {
            return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
        }

        const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
        if (!rawMessage) {
            return NextResponse.json({ error: 'Please enter a message.' }, { status: 400 });
        }
        const message = rawMessage.slice(0, 1000);

        const history = sanitizeChatHistory(body.history);

        const rawCtx = (body.pageContext && typeof body.pageContext === 'object'
            ? body.pageContext
            : {}) as Record<string, unknown>;
        const pageContext: ChatPageContext = {
            pathname: typeof rawCtx.pathname === 'string' ? rawCtx.pathname.slice(0, 200) : undefined,
            productSlug: typeof rawCtx.productSlug === 'string' && /^[a-z0-9-]+$/i.test(rawCtx.productSlug)
                ? rawCtx.productSlug.slice(0, 140)
                : null,
            cartCount: typeof rawCtx.cartCount === 'number' && Number.isFinite(rawCtx.cartCount)
                ? Math.max(0, Math.min(999, Math.floor(rawCtx.cartCount)))
                : 0,
            cartSubtotal: typeof rawCtx.cartSubtotal === 'number' && Number.isFinite(rawCtx.cartSubtotal)
                ? Math.max(0, Math.round(rawCtx.cartSubtotal))
                : 0,
            cartItemNames: Array.isArray(rawCtx.cartItemNames)
                ? rawCtx.cartItemNames.filter((x): x is string => typeof x === 'string').map(s => s.slice(0, 80)).slice(0, 8)
                : [],
        };

        const context = await gatherChatbotToolContext(message, pageContext);
        const response = await generateChatResponse(message, history, context);

        return NextResponse.json(response);
    } catch (err) {
        console.error('[AI Chat API] Unexpected error:', err);
        return NextResponse.json(
            { error: 'Unable to process your request right now. Please try again.' },
            { status: 500 }
        );
    }
}
