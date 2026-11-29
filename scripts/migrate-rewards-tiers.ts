import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

import connectToDatabase from '../src/lib/mongodb';
import SiteSetting from '../src/lib/models/SiteSetting';
import { REWARD_TIERS } from '../src/lib/rewardsConfig';

export async function runRewardsMigration(options: { dryRun?: boolean } = {}) {
    console.log('[Rewards Migration] Connecting to database...');
    await connectToDatabase();

    const existing = await SiteSetting.findOne({ key: 'rewards_settings' }).lean();
    console.log('[Rewards Migration] Existing rewards_settings found:', Boolean(existing));

    const payload = {
        key: 'rewards_settings',
        value: {
            pointsPer1000BDT: 10,
            pointsPer100BDT: 1,
            tiers: REWARD_TIERS,
            updatedAt: new Date().toISOString(),
        },
        description: 'Valley Centia 7-tier membership reward ladder & points configuration',
        updatedAt: new Date(),
    };

    if (options.dryRun) {
        console.log('[Rewards Migration] DRY RUN: Would persist the following configuration:');
        console.log(JSON.stringify(payload, null, 2));
        return { success: true, dryRun: true };
    }

    if (existing) {
        // Save backup copy to a temporary key
        await SiteSetting.findOneAndUpdate(
            { key: 'rewards_settings_backup' },
            { $set: { value: existing.value, updatedAt: new Date(), description: 'Backup before 7-tier migration' } },
            { upsert: true }
        );
        console.log('[Rewards Migration] Backed up existing rewards_settings to rewards_settings_backup.');
    }

    await SiteSetting.findOneAndUpdate(
        { key: 'rewards_settings' },
        { $set: payload },
        { upsert: true, new: true }
    );

    console.log('[Rewards Migration] Successfully stored 7-tier rewards configuration in sitesettings collection.');
    return { success: true, dryRun: false };
}

if (process.argv[1]?.endsWith('migrate-rewards-tiers.ts')) {
    const isDryRun = process.argv.includes('--dry-run');
    runRewardsMigration({ dryRun: isDryRun })
        .then(() => process.exit(0))
        .catch(err => {
            console.error('[Rewards Migration] Error:', err);
            process.exit(1);
        });
}
