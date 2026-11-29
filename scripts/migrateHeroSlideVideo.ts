import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

export interface HeroSlideMigrationTarget {
    updateMany: (
        filter: Record<string, unknown>,
        update: Record<string, unknown>
    ) => Promise<{ matchedCount?: number; modifiedCount?: number }>;
}

/**
 * Reversible UP migration:
 * 1. Ensures videoUrl, videoPosterUrl, and mobileVideoUrl exist and default to null.
 * 2. Normalizes any empty string ("") values on imageUrl, mobileImageUrl, videoUrl,
 *    videoPosterUrl, and mobileVideoUrl to null so "no image" / "no video" is stored consistently.
 */
export async function migrateHeroSlideVideoUp(model: HeroSlideMigrationTarget) {
    const res1 = await model.updateMany(
        { videoUrl: { $exists: false } },
        { $set: { videoUrl: null } }
    );
    const res2 = await model.updateMany(
        { videoPosterUrl: { $exists: false } },
        { $set: { videoPosterUrl: null } }
    );
    const res3 = await model.updateMany(
        { mobileVideoUrl: { $exists: false } },
        { $set: { mobileVideoUrl: null } }
    );
    const res4 = await model.updateMany(
        { imageUrl: { $in: ['', undefined] } },
        { $set: { imageUrl: null } }
    );
    const res5 = await model.updateMany(
        { mobileImageUrl: '' },
        { $set: { mobileImageUrl: null } }
    );
    const res6 = await model.updateMany(
        { videoUrl: '' },
        { $set: { videoUrl: null } }
    );
    const res7 = await model.updateMany(
        { videoPosterUrl: '' },
        { $set: { videoPosterUrl: null } }
    );
    const res8 = await model.updateMany(
        { mobileVideoUrl: '' },
        { $set: { mobileVideoUrl: null } }
    );

    return {
        direction: 'up' as const,
        modifiedCount:
            (res1.modifiedCount || 0) +
            (res2.modifiedCount || 0) +
            (res3.modifiedCount || 0) +
            (res4.modifiedCount || 0) +
            (res5.modifiedCount || 0) +
            (res6.modifiedCount || 0) +
            (res7.modifiedCount || 0) +
            (res8.modifiedCount || 0),
    };
}

/**
 * Reversible DOWN migration:
 * Restores null imageUrl to "" if needed for legacy NOT NULL compatibility and unsets video fields.
 */
export async function migrateHeroSlideVideoDown(model: HeroSlideMigrationTarget) {
    await model.updateMany(
        { imageUrl: null },
        { $set: { imageUrl: '' } }
    );
    const res = await model.updateMany(
        {},
        {
            $unset: {
                videoUrl: '',
                videoPosterUrl: '',
                mobileVideoUrl: '',
            },
        }
    );

    return {
        direction: 'down' as const,
        modifiedCount: res.modifiedCount || 0,
    };
}

async function runCli() {
    const direction = (process.argv[2] || 'up').toLowerCase();
    const envPath = path.join(process.cwd(), '.env.local');
    let mongoUri = process.env.MONGODB_URI || '';

    if (!mongoUri && fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf8');
        const match = content.match(/^MONGODB_URI=(.+)$/m);
        if (match) {
            mongoUri = match[1].trim().replace(/^["']|["']$/g, '');
        }
    }

    if (!mongoUri) {
        throw new Error('MONGODB_URI is required to run migration');
    }

    await mongoose.connect(mongoUri);
    try {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database connection not established');
        const collection = db.collection('heroslides');

        // Back up existing slides before migrating
        const backupDir = path.join(process.cwd(), 'backups');
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }
        const existingDocs = await collection.find({}).toArray();
        const backupPath = path.join(backupDir, `heroslides_backup_${Date.now()}.json`);
        fs.writeFileSync(backupPath, JSON.stringify(existingDocs, null, 2), 'utf8');
        console.log(`[Migration] Backed up ${existingDocs.length} hero slide(s) to ${backupPath}`);

        if (direction === 'down') {
            const out = await migrateHeroSlideVideoDown(collection as unknown as HeroSlideMigrationTarget);
            console.log('[Migration] DOWN completed:', out);
        } else {
            const out = await migrateHeroSlideVideoUp(collection as unknown as HeroSlideMigrationTarget);
            console.log('[Migration] UP completed:', out);
        }
    } finally {
        await mongoose.disconnect();
    }
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
    runCli().catch((err) => {
        console.error('[Migration] Failed:', err);
        process.exit(1);
    });
}
