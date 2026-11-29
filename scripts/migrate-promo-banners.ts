import * as nextEnvModule from '@next/env';
const loadEnvConfig = (nextEnvModule as any).loadEnvConfig || (nextEnvModule as any).default?.loadEnvConfig || (nextEnvModule as any).default;
if (typeof loadEnvConfig === 'function') {
    loadEnvConfig(process.cwd());
}

import mongoose from 'mongoose';
import connectToDatabase from '../src/lib/mongodb.ts';
import PromoBanner from '../src/lib/models/PromoBanner.ts';

export const DEFAULT_PROMO_BANNERS = [
    {
        position: 1,
        title: 'Your Glow Essentials',
        imageUrl: '/ads/ad-skincare.jpg',
        mobileImageUrl: null,
        videoUrl: null,
        videoPosterUrl: null,
        linkUrl: '/shop?category=skincare',
        altText: 'Your Glow Essentials – Premium Skincare Collection',
        isActive: true,
        updatedBy: 'system:migration',
    },
    {
        position: 2,
        title: 'Makeup Meets Skincare',
        imageUrl: '/ads/ad-makeup.jpg',
        mobileImageUrl: null,
        videoUrl: null,
        videoPosterUrl: null,
        linkUrl: '/shop?category=makeup',
        altText: 'Makeup Meets Skincare – Radiant Beauty',
        isActive: true,
        updatedBy: 'system:migration',
    },
    {
        position: 3,
        title: 'Gentle Care Happy Baby',
        imageUrl: '/ads/ad-babycare.jpg',
        mobileImageUrl: null,
        videoUrl: null,
        videoPosterUrl: null,
        linkUrl: '/shop?category=baby-care',
        altText: 'Gentle Care Happy Baby – Organic & Nurturing',
        isActive: true,
        updatedBy: 'system:migration',
    },
    {
        position: 4,
        title: 'Healthy Hair Starts Here',
        imageUrl: '/ads/ad-haircare.svg',
        mobileImageUrl: null,
        videoUrl: null,
        videoPosterUrl: null,
        linkUrl: '/shop?category=hair-care',
        altText: 'Healthy Hair Starts Here – Hair Care Collection',
        isActive: true,
        updatedBy: 'system:migration',
    },
];

export async function runPromoBannersMigration(options: { dryRun?: boolean } = {}) {
    console.log('[Promo Banners Migration] Connecting to database...');
    await connectToDatabase();

    const existingCount = await PromoBanner.countDocuments();
    console.log(`[Promo Banners Migration] Existing banners found: ${existingCount}`);

    if (options.dryRun) {
        console.log('[Promo Banners Migration] DRY RUN: Would ensure 4 banners exist:');
        console.log(JSON.stringify(DEFAULT_PROMO_BANNERS, null, 2));
        return { success: true, dryRun: true, count: DEFAULT_PROMO_BANNERS.length };
    }

    // Backup existing records if any exist
    if (existingCount > 0) {
        const db = mongoose.connection.db;
        if (db) {
            const backupCol = db.collection('promo_banners_backup');
            await backupCol.deleteMany({});
            const existingDocs = await PromoBanner.find().lean();
            if (existingDocs.length > 0) {
                await backupCol.insertMany(existingDocs as any);
                console.log(`[Promo Banners Migration] Backed up ${existingDocs.length} existing banners to promo_banners_backup`);
            }
        }
    }

    // Upsert each of the 4 default banners by position
    for (const banner of DEFAULT_PROMO_BANNERS) {
        await PromoBanner.findOneAndUpdate(
            { position: banner.position },
            {
                $setOnInsert: {
                    title: banner.title,
                    imageUrl: banner.imageUrl,
                    mobileImageUrl: banner.mobileImageUrl,
                    videoUrl: banner.videoUrl,
                    videoPosterUrl: banner.videoPosterUrl,
                    linkUrl: banner.linkUrl,
                    altText: banner.altText,
                    isActive: banner.isActive,
                    updatedBy: banner.updatedBy,
                },
            },
            { upsert: true, new: true }
        );
    }

    const finalCount = await PromoBanner.countDocuments();
    console.log(`[Promo Banners Migration] Migration complete. Total promo banners: ${finalCount}`);
    return { success: true, dryRun: false, count: finalCount };
}

export async function rollbackPromoBannersMigration(options: { dryRun?: boolean } = {}) {
    console.log('[Promo Banners Rollback] Connecting to database...');
    await connectToDatabase();

    if (options.dryRun) {
        console.log('[Promo Banners Rollback] DRY RUN: Would delete seeded promo banners or restore from backup.');
        return { success: true, dryRun: true };
    }

    const db = mongoose.connection.db;
    if (db) {
        const backupCol = db.collection('promo_banners_backup');
        const backupCount = await backupCol.countDocuments();
        if (backupCount > 0) {
            await PromoBanner.deleteMany({});
            const backupDocs = await backupCol.find().toArray();
            await PromoBanner.insertMany(backupDocs as any);
            console.log(`[Promo Banners Rollback] Restored ${backupCount} records from promo_banners_backup`);
            return { success: true, restored: true, count: backupCount };
        }
    }

    // If no backup existed, remove the collection entries
    const res = await PromoBanner.deleteMany({});
    console.log(`[Promo Banners Rollback] Removed ${res.deletedCount} promo banners.`);
    return { success: true, restored: false, count: res.deletedCount };
}

if (process.argv[1]?.endsWith('migrate-promo-banners.ts')) {
    const isDryRun = process.argv.includes('--dry-run');
    runPromoBannersMigration({ dryRun: isDryRun })
        .then(() => process.exit(0))
        .catch(err => {
            console.error('[Promo Banners Migration] Error:', err);
            process.exit(1);
        });
}
