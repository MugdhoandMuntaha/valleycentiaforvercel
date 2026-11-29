import fs from 'fs';
import path from 'path';
import nextEnv from '@next/env';
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

import { connectToDatabase } from '../src/lib/mongodb.ts';
import Product from '../src/lib/models/Product.ts';

export async function backupProducts(): Promise<string> {
    console.log('[Backup] Connecting to database...');
    await connectToDatabase();

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }

    const backupFilePath = path.join(backupDir, `products_backup_${timestamp}.json`);
    console.log(`[Backup] Fetching products for backup...`);
    const products = await Product.find({}).lean();

    fs.writeFileSync(backupFilePath, JSON.stringify(products, null, 2), 'utf-8');
    console.log(`[Backup] Successfully exported ${products.length} products to ${backupFilePath}`);
    return backupFilePath;
}

if (process.argv[1]?.endsWith('backup-products.ts')) {
    backupProducts()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('[Backup] Failed:', err);
            process.exit(1);
        });
}

