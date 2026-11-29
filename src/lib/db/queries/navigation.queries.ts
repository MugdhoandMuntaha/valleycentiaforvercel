"use server";

import connectToDatabase from '@/lib/mongodb';
import NavLinkModel from '@/lib/models/NavLink';
import Category from '@/lib/models/Category';
import SiteSetting from '@/lib/models/SiteSetting';
import { safeCache } from '@/lib/cache';
import type { NavLinkItem } from './types';

export interface NavigationState {
    enabled: boolean;
    items: NavLinkItem[];
}

export async function isCategoryNavigationEnabled(): Promise<boolean> {
    await connectToDatabase();
    const setting = await SiteSetting.findOne({ key: 'navigation_settings' }).lean();
    if (setting && typeof setting.value === 'object' && setting.value !== null) {
        const val = setting.value as Record<string, unknown>;
        if (typeof val.enabled === 'boolean') {
            return val.enabled;
        }
    }
    // Default to true
    return true;
}

const fetchNavLinks = async (): Promise<NavLinkItem[]> => {
    await connectToDatabase();

    const isEnabled = await isCategoryNavigationEnabled();
    if (!isEnabled) {
        return [];
    }

    const all = await NavLinkModel.find({ isActive: true }).sort('sortOrder').lean();

    const topLevel = all.filter(n => !n.parentId);
    const manualChildren = all.filter(n => n.parentId);

    // Get linked category children
    const linkedCategoryIds = topLevel.map(n => n.linkedCategoryId).filter(Boolean);

    const categoryChildrenMap: Record<string, { name: string; slug: string }[]> = {};
    if (linkedCategoryIds.length > 0) {
        const catChildren = await Category.find({
            parentId: { $in: linkedCategoryIds },
            isActive: true,
        }).sort('name').lean();

        for (const child of catChildren) {
            const parentKey = String(child.parentId);
            if (!categoryChildrenMap[parentKey]) categoryChildrenMap[parentKey] = [];
            categoryChildrenMap[parentKey].push({ name: child.name, slug: child.slug });
        }
    }

    return topLevel.map(item => {
        let children: { label: string; href: string }[] = [];

        if (item.linkedCategoryId && categoryChildrenMap[String(item.linkedCategoryId)]) {
            children = categoryChildrenMap[String(item.linkedCategoryId)].map(c => ({
                label: c.name,
                href: `/shop?type=${c.slug}`,
            }));
        }

        const manual = manualChildren
            .filter(c => String(c.parentId) === String(item._id))
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map(c => ({ label: c.label, href: c.href }));

        children = [...children, ...manual];

        return {
            id: String(item._id),
            label: item.label,
            href: item.href,
            highlight: item.highlight,
            children,
        };
    });
};

const cachedNavLinks = safeCache(
    fetchNavLinks,
    ['nav-links-active'],
    { tags: ['navigation', 'categories'], revalidate: 3600 }
);

export async function getNavLinks(): Promise<NavLinkItem[]> {
    return cachedNavLinks();
}

export async function getNavigationState(): Promise<NavigationState> {
    const isEnabled = await isCategoryNavigationEnabled();
    if (!isEnabled) {
        return { enabled: false, items: [] };
    }
    const items = await cachedNavLinks();
    return { enabled: true, items };
}
