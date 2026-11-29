import nextEnv from '@next/env';
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

import { connectToDatabase } from '../src/lib/mongodb.ts';
import Product from '../src/lib/models/Product.ts';

export async function runRollback(): Promise<{ productsUpdated: number }> {
    console.log('[Rollback] Connecting to database...');
    await connectToDatabase();

    console.log('[Rollback] Unsetting variantId across all product images...');
    const result = await Product.updateMany(
        { 'images.variantId': { $exists: true } },
        { $unset: { 'images.$[].variantId': '' } }
    );

    console.log(`[Rollback] Completed successfully: ${result.modifiedCount} products rolled back.`);
    return { productsUpdated: result.modifiedCount };
}

if (process.argv[1]?.endsWith('rollback-per-size-images.ts')) {
    runRollback()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('[Rollback] Failed:', err);
            process.exit(1);
        });
}

