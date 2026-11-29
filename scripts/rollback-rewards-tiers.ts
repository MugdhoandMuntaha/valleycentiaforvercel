import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

import connectToDatabase from '../src/lib/mongodb';
import SiteSetting from '../src/lib/models/SiteSetting';

export async function rollbackRewardsMigration() {
    console.log('[Rewards Rollback] Connecting to database...');
    await connectToDatabase();

    const backup = await SiteSetting.findOne({ key: 'rewards_settings_backup' }).lean();
    if (backup) {
        await SiteSetting.findOneAndUpdate(
            { key: 'rewards_settings' },
            { $set: { value: backup.value, updatedAt: new Date() } }
        );
        await SiteSetting.deleteOne({ key: 'rewards_settings_backup' });
        console.log('[Rewards Rollback] Restored original rewards_settings from backup.');
    } else {
        await SiteSetting.deleteOne({ key: 'rewards_settings' });
        console.log('[Rewards Rollback] Removed rewards_settings from sitesettings collection.');
    }

    return { success: true };
}

if (process.argv[1]?.endsWith('rollback-rewards-tiers.ts')) {
    rollbackRewardsMigration()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('[Rewards Rollback] Error:', err);
            process.exit(1);
        });
}
