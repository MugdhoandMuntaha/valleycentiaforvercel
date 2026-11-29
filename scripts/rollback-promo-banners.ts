import * as nextEnvModule from '@next/env';
const loadEnvConfig = (nextEnvModule as any).loadEnvConfig || (nextEnvModule as any).default?.loadEnvConfig || (nextEnvModule as any).default;
if (typeof loadEnvConfig === 'function') {
    loadEnvConfig(process.cwd());
}

import { rollbackPromoBannersMigration } from './migrate-promo-banners.ts';

const isDryRun = process.argv.includes('--dry-run');

rollbackPromoBannersMigration({ dryRun: isDryRun })
    .then(() => process.exit(0))
    .catch(err => {
        console.error('[Promo Banners Rollback] Error:', err);
        process.exit(1);
    });
