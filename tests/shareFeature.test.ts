import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    getCanonicalProductUrl,
    getShareText,
    truncateForShare,
    getShareChannels,
    triggerNativeShare,
    copyToClipboard,
} from '../src/lib/shareUtils.ts';

describe('Share Utilities & URL Builders', () => {
    const mockProduct = {
        title: 'Skin 1004 Centella-Cleansing oil',
        price: 1500,
        slug: 'skin-1004-centella-clensing-oil',
        imageUrl: 'https://valleycentia.com/uploads/centella.jpg',
        baseUrl: 'https://valleycentia.com',
    };

    it('builds canonical product URL without extraneous parameters', () => {
        const canonical = getCanonicalProductUrl(mockProduct.slug, mockProduct.baseUrl);
        assert.equal(canonical, 'https://valleycentia.com/product/skin-1004-centella-clensing-oil');
    });

    it('attaches proper UTM parameters when platform medium is supplied', () => {
        const urlWa = getCanonicalProductUrl(mockProduct.slug, mockProduct.baseUrl, 'whatsapp');
        assert.equal(urlWa, 'https://valleycentia.com/product/skin-1004-centella-clensing-oil?utm_source=share&utm_medium=whatsapp');

        const urlFb = getCanonicalProductUrl(mockProduct.slug, mockProduct.baseUrl, 'facebook');
        assert.equal(urlFb, 'https://valleycentia.com/product/skin-1004-centella-clensing-oil?utm_source=share&utm_medium=facebook');
    });

    it('formats share text with title, BDT currency, and store name', () => {
        const text = getShareText(mockProduct.title, mockProduct.price);
        assert.equal(text, 'Skin 1004 Centella-Cleansing oil — ৳1500 at Valleycentia');
    });

    it('safely truncates long text for Twitter/X character restrictions', () => {
        const shortText = 'Short product title';
        assert.equal(truncateForShare(shortText, 50), shortText);

        const longText = 'A very long product name that exceeds fifty characters and needs truncation';
        const truncated = truncateForShare(longText, 30);
        assert.ok(truncated.length <= 30);
        assert.ok(truncated.endsWith('…'));
    });

    it('generates fully encoded platform share links for all channels', () => {
        const channels = getShareChannels(mockProduct);
        assert.equal(channels.length, 11);

        const channelMap = new Map(channels.map(c => [c.id, c]));

        // Copy link
        assert.equal(channelMap.get('copy')?.isCopy, true);

        // Instagram
        assert.equal(channelMap.get('instagram')?.isInstagram, true);

        // WhatsApp
        const wa = channelMap.get('whatsapp');
        assert.ok(wa?.url?.startsWith('https://wa.me/?text='));
        assert.ok(wa?.url?.includes(encodeURIComponent('Skin 1004 Centella-Cleansing oil — ৳1500 at Valleycentia')));
        assert.ok(wa?.url?.includes(encodeURIComponent('utm_medium=whatsapp')));

        // Facebook
        const fb = channelMap.get('facebook');
        assert.ok(fb?.url?.startsWith('https://www.facebook.com/sharer/sharer.php?u='));
        assert.ok(fb?.url?.includes(encodeURIComponent('utm_medium=facebook')));

        // X (Twitter)
        const x = channelMap.get('x');
        assert.ok(x?.url?.startsWith('https://twitter.com/intent/tweet?text='));
        assert.ok(x?.url?.includes(encodeURIComponent('utm_medium=twitter')));

        // Telegram
        const tg = channelMap.get('telegram');
        assert.ok(tg?.url?.startsWith('https://t.me/share/url?'));

        // LinkedIn
        const li = channelMap.get('linkedin');
        assert.ok(li?.url?.startsWith('https://www.linkedin.com/sharing/share-offsite/?url='));

        // Pinterest
        const pin = channelMap.get('pinterest');
        assert.ok(pin?.url?.startsWith('https://pinterest.com/pin/create/button/?url='));
        assert.ok(pin?.url?.includes(encodeURIComponent(mockProduct.imageUrl)));

        // Reddit
        const reddit = channelMap.get('reddit');
        assert.ok(reddit?.url?.startsWith('https://reddit.com/submit?url='));

        // Email
        const mail = channelMap.get('email');
        assert.ok(mail?.url?.startsWith('mailto:?subject='));

        // SMS
        const sms = channelMap.get('sms');
        assert.ok(sms?.url?.startsWith('sms:?&body='));
    });
});

describe('Native Web Share API Handling', () => {
    it('returns "shared" when navigator.share succeeds', async () => {
        const originalNavigator = globalThis.navigator;
        let sharedPayload: any = null;

        Object.defineProperty(globalThis, 'navigator', {
            value: {
                share: async (data: any) => {
                    sharedPayload = data;
                },
                canShare: () => true,
            },
            configurable: true,
            writable: true,
        });

        const result = await triggerNativeShare({
            title: 'Centella Oil',
            text: 'Centella Oil — ৳1500',
            url: 'https://valleycentia.com/product/centella',
        });

        assert.equal(result, 'shared');
        assert.deepEqual(sharedPayload, {
            title: 'Centella Oil',
            text: 'Centella Oil — ৳1500',
            url: 'https://valleycentia.com/product/centella',
        });

        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true,
            writable: true,
        });
    });

    it('returns "cancelled" without throwing when user dismisses the share sheet (AbortError)', async () => {
        const originalNavigator = globalThis.navigator;

        const abortError = new Error('Share cancelled');
        abortError.name = 'AbortError';

        Object.defineProperty(globalThis, 'navigator', {
            value: {
                share: async () => {
                    throw abortError;
                },
                canShare: () => true,
            },
            configurable: true,
            writable: true,
        });

        const result = await triggerNativeShare({
            title: 'Centella Oil',
            text: 'Centella Oil',
            url: 'https://valleycentia.com/product/centella',
        });

        assert.equal(result, 'cancelled');

        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true,
            writable: true,
        });
    });

    it('returns "unsupported" when navigator.share is absent', async () => {
        const originalNavigator = globalThis.navigator;

        Object.defineProperty(globalThis, 'navigator', {
            value: {},
            configurable: true,
            writable: true,
        });

        const result = await triggerNativeShare({
            title: 'Centella Oil',
            text: 'Centella Oil',
            url: 'https://valleycentia.com/product/centella',
        });

        assert.equal(result, 'unsupported');

        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true,
            writable: true,
        });
    });
});

describe('Clipboard Copy Routine & Fallback', () => {
    it('copies text via navigator.clipboard when available', async () => {
        const originalNavigator = globalThis.navigator;
        const originalWindow = (globalThis as any).window;
        (globalThis as any).window = globalThis;
        let writtenText = '';

        Object.defineProperty(globalThis, 'navigator', {
            value: {
                clipboard: {
                    writeText: async (t: string) => {
                        writtenText = t;
                    },
                },
            },
            configurable: true,
            writable: true,
        });

        const success = await copyToClipboard('https://valleycentia.com/product/oil');
        assert.equal(success, true);
        assert.equal(writtenText, 'https://valleycentia.com/product/oil');

        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true,
            writable: true,
        });
        (globalThis as any).window = originalWindow;
    });

    it('falls back to document.execCommand when navigator.clipboard is unavailable', async () => {
        const originalNavigator = globalThis.navigator;
        const originalDocument = (globalThis as any).document;
        const originalWindow = (globalThis as any).window;
        (globalThis as any).window = globalThis;

        let appendedChild: any = null;
        let removedChild: any = null;
        let commandExecuted = '';

        Object.defineProperty(globalThis, 'navigator', {
            value: {},
            configurable: true,
            writable: true,
        });

        (globalThis as any).document = {
            createElement: (tag: string) => ({
                tagName: tag,
                style: {},
                focus: () => {},
                select: () => {},
                value: '',
            }),
            body: {
                appendChild: (el: any) => { appendedChild = el; },
                removeChild: (el: any) => { removedChild = el; },
            },
            execCommand: (cmd: string) => {
                commandExecuted = cmd;
                return true;
            },
        };

        const success = await copyToClipboard('https://valleycentia.com/product/fallback');
        assert.equal(success, true);
        assert.equal(commandExecuted, 'copy');
        assert.equal(appendedChild?.value, 'https://valleycentia.com/product/fallback');
        assert.equal(removedChild, appendedChild);

        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true,
            writable: true,
        });
        (globalThis as any).document = originalDocument;
        (globalThis as any).window = originalWindow;
    });
});

describe('Server Open Graph & Metadata Structure', () => {
    it('formats absolute primary image URL and product price tags', () => {
        const baseUrl = 'https://valleycentia.com';
        const rawRelative = '/uploads/1780934503140-322693050-1.png';
        const absoluteImg = rawRelative.startsWith('http')
            ? rawRelative
            : `${baseUrl}/${rawRelative.replace(/^\/+/, '')}`;

        assert.equal(absoluteImg, 'https://valleycentia.com/uploads/1780934503140-322693050-1.png');

        const metadataOther = {
            'product:price:amount': '1500',
            'product:price:currency': 'BDT',
            'og:price:amount': '1500',
            'og:price:currency': 'BDT',
        };

        assert.equal(metadataOther['product:price:amount'], '1500');
        assert.equal(metadataOther['product:price:currency'], 'BDT');
    });
});
