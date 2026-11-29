"use server";

import connectToDatabase from '@/lib/mongodb';
import SiteSetting from '@/lib/models/SiteSetting';
import AboutContent from '@/lib/models/AboutContent';
import { safeCache } from '@/lib/cache';

const PUBLIC_SITE_SETTING_KEYS = new Set([
    'header_settings',
    'navigation_settings',
    'shipping_fee',
    'free_shipping_threshold',
    'store_info',
    'announcement_bar',
    'social_links',
    'contact_info',
    'seo_settings',
    'maintenance_mode',
    'ad_banners',
    'rewards_settings',
    'max_cart_quantity',
    'contact_email',
    'careers_email',
    'topbar_announcement',
]);

const PUBLIC_SITE_SETTING_PREFIXES = [
    'footer_',
    'policy_',
    'header_',
    'seo_',
    'store_',
    'shipping_',
    'free_shipping_',
    'navigation_',
];

function isPublicSiteSettingKey(key: string): boolean {
    if (!key || typeof key !== 'string') return false;
    if (PUBLIC_SITE_SETTING_KEYS.has(key)) return true;
    return PUBLIC_SITE_SETTING_PREFIXES.some((prefix) => key.startsWith(prefix));
}

const fetchAllSiteSettings = async (): Promise<Record<string, unknown>> => {
    await connectToDatabase();
    const settings = await SiteSetting.find().lean();
    const result: Record<string, unknown> = {};
    settings.forEach((row) => {
        if (isPublicSiteSettingKey(row.key)) {
            result[row.key] = row.value;
        }
    });
    return result;
};

const cachedSiteSettings = safeCache(
    fetchAllSiteSettings,
    ['all-site-settings:v2'],
    { tags: ['site-settings'], revalidate: 3600 }
);

export async function getSiteSettings(): Promise<Record<string, unknown>> {
    return cachedSiteSettings();
}

export async function getSiteSetting(key: string): Promise<unknown> {
    if (!isPublicSiteSettingKey(key)) return null;
    const settings = await cachedSiteSettings();
    return settings[key] || null;
}

const fetchAllAboutContent = async (): Promise<Record<string, unknown>> => {
    await connectToDatabase();
    const data = await AboutContent.find().lean();
    const map: Record<string, unknown> = {};
    data.forEach(row => { map[row.sectionKey] = row.content; });
    return map;
};

const cachedAboutContent = safeCache(
    fetchAllAboutContent,
    ['all-about-content'],
    { tags: ['about'], revalidate: 3600 }
);

export async function getAboutContent(): Promise<Record<string, unknown>> {
    return cachedAboutContent();
}
