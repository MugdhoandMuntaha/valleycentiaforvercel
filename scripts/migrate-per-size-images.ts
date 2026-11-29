import nextEnv from '@next/env';
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

import { connectToDatabase } from '../src/lib/mongodb.ts';
import Product from '../src/lib/models/Product.ts';

export async function runMigration(): Promise<{ productsUpdated: number; imagesUpdated: number }> {
    console.log('[Migration] Connecting to database...');
    await connectToDatabase();

    console.log('[Migration] Ensuring compound indexes...');
    await Product.syncIndexes();

    console.log('[Migration] Scanning products for image backfill...');
    const result = await Product.updateMany(
        { 'images.variantId': { $exists: false } },
        { $set: { 'images.$[elem].variantId': null } },
        { arrayFilters: [{ 'elem.variantId': { $exists: false } }] }
    );

    console.log(`[Migration] Completed successfully: ${result.modifiedCount} products explicitly backfilled with variantId: null.`);
    return { productsUpdated: result.modifiedCount, imagesUpdated: result.modifiedCount };
}

if (process.argv[1]?.endsWith('migrate-per-size-images.ts')) {
    runMigration()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('[Migration] Failed:', err);
            process.exit(1);
        });
}
