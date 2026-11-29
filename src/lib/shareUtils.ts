/**
 * Pure Share Utilities
 * Provides canonical URL formatting, platform share links, native Web Share API coordination,
 * and robust clipboard fallback routines.
 */

export interface ShareProductData {
    title: string;
    price: number;
    slug: string;
    imageUrl?: string;
    baseUrl?: string;
}

export interface ShareChannel {
    id: string;
    name: string;
    url?: string;
    isCopy?: boolean;
    isInstagram?: boolean;
    brandColor: string;
    iconColor: string;
    bgColor: string;
}

/**
 * Returns clean canonical product URL with optional UTM parameters.
 */
export function getCanonicalProductUrl(
    slug: string,
    baseUrl?: string,
    utmMedium?: string
): string {
    const origin = baseUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://valleycentia.com');
    const cleanOrigin = origin.replace(/\/+$/, '');
    const cleanSlug = slug.replace(/^\/+/, '');
    const baseProductUrl = `${cleanOrigin}/product/${cleanSlug}`;

    if (!utmMedium) {
        return baseProductUrl;
    }

    const separator = baseProductUrl.includes('?') ? '&' : '?';
    return `${baseProductUrl}${separator}utm_source=share&utm_medium=${encodeURIComponent(utmMedium)}`;
}

/**
 * Builds formatted product share text, ensuring it displays title, price and brand.
 */
export function getShareText(title: string, price: number, currency: string = '৳'): string {
    return `${title} — ${currency}${price} at Valleycentia`;
}

/**
 * Truncates text safely to fit within character limits (e.g. for Twitter/X).
 */
export function truncateForShare(text: string, maxLength: number = 200): string {
    if (text.length <= maxLength) return text;
    return `${text.slice(0, maxLength - 1).trim()}…`;
}

/**
 * Generates all platform-specific share URLs and channel metadata.
 */
export function getShareChannels(product: ShareProductData): ShareChannel[] {
    const rawUrl = getCanonicalProductUrl(product.slug, product.baseUrl);
    const fullText = getShareText(product.title, product.price);
    const twitterText = truncateForShare(fullText, 180);
    const primaryImage = product.imageUrl || '';

    // Channel specific URLs with UTM tracking
    const waUrl = `https://wa.me/?text=${encodeURIComponent(fullText + ' ' + getCanonicalProductUrl(product.slug, product.baseUrl, 'whatsapp'))}`;
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getCanonicalProductUrl(product.slug, product.baseUrl, 'facebook'))}`;
    const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(twitterText)}&url=${encodeURIComponent(getCanonicalProductUrl(product.slug, product.baseUrl, 'twitter'))}`;
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(getCanonicalProductUrl(product.slug, product.baseUrl, 'telegram'))}&text=${encodeURIComponent(fullText)}`;
    const inUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(getCanonicalProductUrl(product.slug, product.baseUrl, 'linkedin'))}`;
    const pinUrl = `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(getCanonicalProductUrl(product.slug, product.baseUrl, 'pinterest'))}&media=${encodeURIComponent(primaryImage)}&description=${encodeURIComponent(fullText)}`;
    const redditUrl = `https://reddit.com/submit?url=${encodeURIComponent(getCanonicalProductUrl(product.slug, product.baseUrl, 'reddit'))}&title=${encodeURIComponent(fullText)}`;
    const mailUrl = `mailto:?subject=${encodeURIComponent(product.title + ' — Valleycentia')}&body=${encodeURIComponent(fullText + '\n\nCheck it out here:\n' + getCanonicalProductUrl(product.slug, product.baseUrl, 'email'))}`;
    const smsUrl = `sms:?&body=${encodeURIComponent(fullText + ' ' + getCanonicalProductUrl(product.slug, product.baseUrl, 'sms'))}`;

    return [
        {
            id: 'copy',
            name: 'Copy Link',
            isCopy: true,
            brandColor: '#1a1a1a',
            iconColor: '#1a1a1a',
            bgColor: '#f3f4f6',
        },
        {
            id: 'whatsapp',
            name: 'WhatsApp',
            url: waUrl,
            brandColor: '#25D366',
            iconColor: '#ffffff',
            bgColor: '#25D366',
        },
        {
            id: 'facebook',
            name: 'Facebook',
            url: fbUrl,
            brandColor: '#1877F2',
            iconColor: '#ffffff',
            bgColor: '#1877F2',
        },
        {
            id: 'x',
            name: 'X (Twitter)',
            url: xUrl,
            brandColor: '#000000',
            iconColor: '#ffffff',
            bgColor: '#000000',
        },
        {
            id: 'telegram',
            name: 'Telegram',
            url: tgUrl,
            brandColor: '#229ED9',
            iconColor: '#ffffff',
            bgColor: '#229ED9',
        },
        {
            id: 'instagram',
            name: 'Instagram',
            isInstagram: true,
            brandColor: '#E4405F',
            iconColor: '#ffffff',
            bgColor: 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
        },
        {
            id: 'linkedin',
            name: 'LinkedIn',
            url: inUrl,
            brandColor: '#0A66C2',
            iconColor: '#ffffff',
            bgColor: '#0A66C2',
        },
        {
            id: 'pinterest',
            name: 'Pinterest',
            url: pinUrl,
            brandColor: '#E60023',
            iconColor: '#ffffff',
            bgColor: '#E60023',
        },
        {
            id: 'reddit',
            name: 'Reddit',
            url: redditUrl,
            brandColor: '#FF4500',
            iconColor: '#ffffff',
            bgColor: '#FF4500',
        },
        {
            id: 'email',
            name: 'Email',
            url: mailUrl,
            brandColor: '#4b5563',
            iconColor: '#ffffff',
            bgColor: '#4b5563',
        },
        {
            id: 'sms',
            name: 'SMS',
            url: smsUrl,
            brandColor: '#059669',
            iconColor: '#ffffff',
            bgColor: '#059669',
        },
    ];
}

/**
 * Robust clipboard write implementation with fallback.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
    if (typeof window === 'undefined' && typeof document === 'undefined') return false;

    // Modern asynchronous clipboard API
    if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to legacy fallback
        }
    }

    // Legacy fallback using textarea and execCommand('copy')
    try {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.top = '0';
        textArea.style.left = '0';
        textArea.style.width = '2em';
        textArea.style.height = '2em';
        textArea.style.padding = '0';
        textArea.style.border = 'none';
        textArea.style.outline = 'none';
        textArea.style.boxShadow = 'none';
        textArea.style.background = 'transparent';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        const success = document.execCommand('copy');
        document.body.removeChild(textArea);
        return success;
    } catch {
        return false;
    }
}

/**
 * Detects whether the current device is a mobile or tablet client.
 */
export function isMobileDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isTouchWithSmallScreen = (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0) && window.innerWidth <= 768;
    return isMobileUA || isTouchWithSmallScreen;
}

/**
 * Triggers native share if supported, handling cancellation cleanly without throwing.
 */
export async function triggerNativeShare(data: {
    title: string;
    text: string;
    url: string;
}): Promise<'shared' | 'cancelled' | 'unsupported'> {
    if (typeof navigator === 'undefined' || !navigator.share) {
        return 'unsupported';
    }

    if (navigator.canShare && !navigator.canShare(data)) {
        return 'unsupported';
    }

    try {
        await navigator.share(data);
        return 'shared';
    } catch (err: unknown) {
        const error = err as { name?: string };
        if (error && (error.name === 'AbortError' || error.name === 'NotAllowedError')) {
            return 'cancelled';
        }
        return 'unsupported';
    }
}
