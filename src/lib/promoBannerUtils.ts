export const PROMO_BANNER_MEDIA_REQUIRED_MESSAGE = 'Add an image or a video.';

export function isValidBannerLink(url: string | null | undefined): boolean {
    if (!url) return true;
    const trimmed = url.trim();
    if (!trimmed) return true;
    return trimmed.startsWith('/') || trimmed.startsWith('https://');
}

export function validatePromoBannerMedia(media: {
    image_url?: string | null;
    mobile_image_url?: string | null;
    video_url?: string | null;
    video_poster_url?: string | null;
}): {
    valid: boolean;
    error: string | null;
    normalized: {
        image_url: string | null;
        mobile_image_url: string | null;
        video_url: string | null;
        video_poster_url: string | null;
    };
} {
    const normalize = (v: string | null | undefined): string | null => {
        if (typeof v !== 'string') return null;
        const trimmed = v.trim();
        return trimmed.length > 0 ? trimmed : null;
    };
    const normalized = {
        image_url: normalize(media.image_url),
        mobile_image_url: normalize(media.mobile_image_url),
        video_url: normalize(media.video_url),
        video_poster_url: normalize(media.video_poster_url),
    };
    if (!normalized.image_url && !normalized.mobile_image_url && !normalized.video_url) {
        return { valid: false, error: PROMO_BANNER_MEDIA_REQUIRED_MESSAGE, normalized };
    }
    return { valid: true, error: null, normalized };
}

