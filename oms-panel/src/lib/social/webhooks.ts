import crypto from 'crypto';
import { normalizeBdPhone, isValidBdPhone } from '../fraud/phone';
import type { NormalizedInboundMessage, SocialChannel } from './types';

function safeTimingEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Meta Graph API webhook signatures (`X-Hub-Signature-256: sha256=<hex>`).
 * Fails closed whenever appSecret or signatureHeader is missing.
 */
export function verifyMetaSignature(
    rawBody: string,
    signatureHeader: string | null,
    appSecret: string
): boolean {
    if (!appSecret || !signatureHeader || typeof rawBody !== 'string') {
        return false;
    }
    const trimmed = signatureHeader.trim();
    if (!trimmed.toLowerCase().startsWith('sha256=')) {
        return false;
    }
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
    return safeTimingEqual(trimmed.toLowerCase(), expected.toLowerCase());
}

/**
 * Verifies Meta webhook GET handshake `hub.verify_token`.
 */
export function verifyMetaVerifyToken(givenToken: string | null, expectedToken: string): boolean {
    if (!givenToken || !expectedToken) return false;
    return safeTimingEqual(givenToken.trim(), expectedToken.trim());
}

/**
 * Verifies Twilio webhook signature (`X-Twilio-Signature`).
 * concatenates requestUrl + sorted key/value pairs, signs with HMAC-SHA1 base64.
 */
export function verifyTwilioSignature(
    requestUrl: string,
    params: Record<string, string>,
    signatureHeader: string | null,
    authToken: string
): boolean {
    if (!authToken || !signatureHeader || !requestUrl) {
        return false;
    }
    const sortedKeys = Object.keys(params).sort();
    let payload = requestUrl;
    for (const key of sortedKeys) {
        payload += key + (params[key] ?? '');
    }
    const expected = crypto.createHmac('sha1', authToken).update(payload, 'utf8').digest('base64');
    return safeTimingEqual(signatureHeader.trim(), expected);
}

function parseTimestamp(rawTs: unknown): Date {
    const num = Number(rawTs);
    if (Number.isFinite(num) && num > 0) {
        // Meta sends seconds on WhatsApp (10 digits) and ms on Messenger/IG (13 digits)
        const ms = num < 10_000_000_000 ? num * 1000 : num;
        return new Date(ms);
    }
    return new Date();
}

function extractMediaFromMetaAttachments(attachments: unknown): string[] {
    if (!Array.isArray(attachments)) return [];
    const urls: string[] = [];
    for (const att of attachments) {
        if (!att || typeof att !== 'object') continue;
        const url = (att as { payload?: { url?: unknown } }).payload?.url;
        if (typeof url === 'string' && url.trim()) {
            urls.push(url.trim());
        }
    }
    return urls;
}

/**
 * Normalizes Meta Graph API webhooks across Instagram DM, Facebook Messenger,
 * and WhatsApp Cloud API into a unified list of inbound chat messages.
 */
export function parseMetaWebhookPayload(payload: unknown): NormalizedInboundMessage[] {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return [];
    }

    const root = payload as { object?: unknown; entry?: unknown[] };
    const objectType = String(root.object || '').toLowerCase();
    const entries = Array.isArray(root.entry) ? root.entry : [];
    const out: NormalizedInboundMessage[] = [];

    if (objectType === 'instagram' || objectType === 'page') {
        const channel: SocialChannel = objectType === 'instagram' ? 'instagram' : 'messenger';

        for (const rawEntry of entries) {
            if (!rawEntry || typeof rawEntry !== 'object') continue;
            const entry = rawEntry as { id?: unknown; messaging?: unknown[] };
            const messagingList = Array.isArray(entry.messaging) ? entry.messaging : [];

            for (const rawEvent of messagingList) {
                if (!rawEvent || typeof rawEvent !== 'object') continue;
                const ev = rawEvent as {
                    sender?: { id?: unknown; name?: unknown; username?: unknown };
                    recipient?: { id?: unknown };
                    timestamp?: unknown;
                    message?: {
                        mid?: unknown;
                        text?: unknown;
                        is_echo?: unknown;
                        attachments?: unknown;
                    };
                    postback?: { mid?: unknown; title?: unknown; payload?: unknown };
                };

                if (ev.message?.is_echo) continue;
                const senderId = String(ev.sender?.id || '').trim();
                if (!senderId || senderId === String(entry.id || '')) continue;

                const text =
                    (typeof ev.message?.text === 'string' ? ev.message.text.trim() : '') ||
                    (typeof ev.postback?.title === 'string' ? ev.postback.title.trim() : '');
                const mediaUrls = extractMediaFromMetaAttachments(ev.message?.attachments);

                if (!text && mediaUrls.length === 0) continue;

                const msgId = String(
                    ev.message?.mid ||
                    ev.postback?.mid ||
                    `${channel}_${senderId}_${ev.timestamp || Date.now()}`
                );

                out.push({
                    channel,
                    externalMessageId: msgId,
                    threadId: senderId,
                    senderId,
                    senderName: typeof ev.sender?.name === 'string' ? ev.sender.name.trim() || null : null,
                    senderHandle: typeof ev.sender?.username === 'string' ? ev.sender.username.trim() || null : null,
                    senderPhone: null,
                    role: 'customer',
                    text,
                    mediaUrls,
                    timestamp: parseTimestamp(ev.timestamp),
                });
            }
        }
        return out;
    }

    if (objectType === 'whatsapp_business_account') {
        for (const rawEntry of entries) {
            if (!rawEntry || typeof rawEntry !== 'object') continue;
            const entry = rawEntry as { changes?: unknown[] };
            const changes = Array.isArray(entry.changes) ? entry.changes : [];

            for (const rawChange of changes) {
                if (!rawChange || typeof rawChange !== 'object') continue;
                const val = (rawChange as { value?: unknown }).value as
                    | {
                          contacts?: Array<{ wa_id?: unknown; profile?: { name?: unknown } }>;
                          messages?: Array<Record<string, unknown>>;
                      }
                    | undefined;
                if (!val || !Array.isArray(val.messages)) continue;

                const contactByWaId = new Map<string, string>();
                for (const c of val.contacts || []) {
                    const waId = String(c?.wa_id || '').trim();
                    const pName = typeof c?.profile?.name === 'string' ? c.profile.name.trim() : '';
                    if (waId && pName) contactByWaId.set(waId, pName);
                }

                for (const msg of val.messages) {
                    if (!msg || typeof msg !== 'object') continue;
                    const from = String(msg.from || '').trim();
                    const msgId = String(msg.id || '').trim();
                    if (!from || !msgId) continue;

                    const msgType = String(msg.type || 'text').toLowerCase();
                    let text = '';
                    const mediaUrls: string[] = [];

                    if (msgType === 'text') {
                        const t = (msg.text as { body?: unknown } | undefined)?.body;
                        if (typeof t === 'string') text = t.trim();
                    } else if (msgType === 'image' || msgType === 'document' || msgType === 'video') {
                        const mediaObj = msg[msgType] as { caption?: unknown; id?: unknown; link?: unknown } | undefined;
                        if (typeof mediaObj?.caption === 'string') text = mediaObj.caption.trim();
                        if (typeof mediaObj?.link === 'string') mediaUrls.push(mediaObj.link.trim());
                        else if (mediaObj?.id) mediaUrls.push(`whatsapp-media:${String(mediaObj.id)}`);
                    } else if (msgType === 'button') {
                        const btn = msg.button as { text?: unknown } | undefined;
                        if (typeof btn?.text === 'string') text = btn.text.trim();
                    } else if (msgType === 'interactive') {
                        const inter = msg.interactive as {
                            button_reply?: { title?: unknown };
                            list_reply?: { title?: unknown; description?: unknown };
                        } | undefined;
                        text = String(
                            inter?.button_reply?.title ||
                            inter?.list_reply?.title ||
                            ''
                        ).trim();
                    } else if (msgType === 'order') {
                        const ord = msg.order as {
                            text?: unknown;
                            product_items?: Array<{ product_retailer_id?: unknown; quantity?: unknown }>;
                        } | undefined;
                        const itemsText = (ord?.product_items || [])
                            .map(i => `${i.quantity || 1}x ${i.product_retailer_id || 'item'}`)
                            .join(', ');
                        text = [typeof ord?.text === 'string' ? ord.text.trim() : '', itemsText]
                            .filter(Boolean)
                            .join(' — ');
                    }

                    if (!text && mediaUrls.length === 0) continue;

                    const normPhone = normalizeBdPhone(from);
                    const senderPhone = isValidBdPhone(normPhone) ? normPhone : from;

                    out.push({
                        channel: 'whatsapp',
                        externalMessageId: msgId,
                        threadId: from,
                        senderId: from,
                        senderName: contactByWaId.get(from) || null,
                        senderHandle: null,
                        senderPhone,
                        role: 'customer',
                        text,
                        mediaUrls,
                        timestamp: parseTimestamp(msg.timestamp),
                    });
                }
            }
        }
        return out;
    }

    return out;
}

/**
 * Normalizes a Twilio WhatsApp inbound webhook payload (`application/x-www-form-urlencoded`).
 */
export function parseTwilioWhatsAppPayload(params: Record<string, string>): NormalizedInboundMessage | null {
    const rawFrom = String(params.From || '').trim();
    if (!rawFrom.toLowerCase().startsWith('whatsapp:')) {
        return null;
    }

    const strippedFrom = rawFrom.replace(/^whatsapp:/i, '').trim();
    const messageSid = String(params.MessageSid || params.SmsMessageSid || '').trim();
    if (!strippedFrom || !messageSid) {
        return null;
    }

    const bodyText = String(params.Body || '').trim();
    const numMedia = Math.min(10, Math.max(0, parseInt(params.NumMedia || '0', 10) || 0));
    const mediaUrls: string[] = [];
    for (let i = 0; i < numMedia; i++) {
        const u = params[`MediaUrl${i}`];
        if (typeof u === 'string' && u.trim()) {
            mediaUrls.push(u.trim());
        }
    }

    if (!bodyText && mediaUrls.length === 0) {
        return null;
    }

    const normPhone = normalizeBdPhone(strippedFrom);
    const senderPhone = isValidBdPhone(normPhone) ? normPhone : strippedFrom;
    const profileName = String(params.ProfileName || '').trim() || null;

    return {
        channel: 'whatsapp',
        externalMessageId: messageSid,
        threadId: strippedFrom,
        senderId: strippedFrom,
        senderName: profileName,
        senderHandle: null,
        senderPhone,
        role: 'customer',
        text: bodyText,
        mediaUrls,
        timestamp: new Date(),
    };
}
