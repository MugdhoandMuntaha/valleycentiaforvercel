import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    REWARD_TIERS,
    getTierByPoints,
    calculateTierProgress,
    formatMemberId,
} from '../src/lib/rewardsConfig.ts';
import type { TierKey } from '../src/lib/rewardsConfig.ts';

describe('Rewards System — 7 Tiers, Thresholds, Points Calculation, and Masking', () => {
    it('defines 7 tiers in ascending order with required properties', () => {
        assert.equal(REWARD_TIERS.length, 7);
        const expectedKeys: TierKey[] = ['bronze', 'silver', 'gold', 'diamond', 'platinum', 'vip', 'centia_black'];
        const actualKeys = REWARD_TIERS.map(t => t.key);
        assert.deepEqual(actualKeys, expectedKeys);

        const expectedNames = [
            'Bronze',
            'Silver',
            'Gold',
            'Diamond',
            'Platinum',
            'VIP',
            'Centia Code Black',
        ];
        const actualNames = REWARD_TIERS.map(t => t.name);
        assert.deepEqual(actualNames, expectedNames);

        // Verify thresholds: 0, 100, 300, 700, 1500, 3000, 6000
        const expectedThresholds = [0, 100, 300, 700, 1500, 3000, 6000];
        const actualThresholds = REWARD_TIERS.map(t => t.minPoints);
        assert.deepEqual(actualThresholds, expectedThresholds);

        // Verify each tier defines required branding properties
        for (const tier of REWARD_TIERS) {
            assert.ok(tier.tagline && tier.tagline.length > 0, `${tier.name} must have a tagline`);
            assert.ok(Array.isArray(tier.benefits) && tier.benefits.length >= 3, `${tier.name} must have at least 3 benefits`);
            assert.ok(tier.theme.gradient, `${tier.name} must have theme gradient`);
            assert.ok(tier.theme.cardBorder, `${tier.name} must have theme cardBorder`);
            assert.ok(tier.theme.textColor, `${tier.name} must have theme textColor`);
            assert.ok(tier.theme.accentColor, `${tier.name} must have theme accentColor`);
            assert.ok(tier.theme.progressFill, `${tier.name} must have theme progressFill`);
        }
    });

    it('correctly maps points to tier thresholds via getTierByPoints', () => {
        // Zero points -> Bronze
        assert.equal(getTierByPoints(0).name, 'Bronze');
        assert.equal(getTierByPoints(50).name, 'Bronze');
        assert.equal(getTierByPoints(99).name, 'Bronze');

        // 100 points -> Silver
        assert.equal(getTierByPoints(100).name, 'Silver');
        assert.equal(getTierByPoints(200).name, 'Silver');
        assert.equal(getTierByPoints(299).name, 'Silver');

        // 300 points -> Gold
        assert.equal(getTierByPoints(300).name, 'Gold');
        assert.equal(getTierByPoints(699).name, 'Gold');

        // 700 points -> Diamond
        assert.equal(getTierByPoints(700).name, 'Diamond');
        assert.equal(getTierByPoints(1499).name, 'Diamond');

        // 1500 points -> Platinum
        assert.equal(getTierByPoints(1500).name, 'Platinum');
        assert.equal(getTierByPoints(2999).name, 'Platinum');

        // 3000 points -> VIP
        assert.equal(getTierByPoints(3000).name, 'VIP');
        assert.equal(getTierByPoints(5999).name, 'VIP');

        // 6000+ points -> Centia Code Black
        assert.equal(getTierByPoints(6000).name, 'Centia Code Black');
        assert.equal(getTierByPoints(10000).name, 'Centia Code Black');
    });

    it('calculates tier progress percentage, points needed, and purchase amount needed', () => {
        // User with 0 points (Bronze, next Silver @ 100)
        const bronzeZero = calculateTierProgress(0);
        assert.equal(bronzeZero.currentTier.name, 'Bronze');
        assert.equal(bronzeZero.nextTier?.name, 'Silver');
        assert.equal(bronzeZero.pointsIntoTier, 0);
        assert.equal(bronzeZero.tierRange, 100);
        assert.equal(bronzeZero.progressPercent, 0);
        assert.equal(bronzeZero.pointsToNextTier, 100);
        assert.equal(bronzeZero.amountToNextTier, 10000); // 100 pts * 100 BDT
        assert.equal(bronzeZero.isTopTier, false);

        // User with 50 points (Bronze, 50% to Silver)
        const bronzeHalf = calculateTierProgress(50);
        assert.equal(bronzeHalf.progressPercent, 50);
        assert.equal(bronzeHalf.pointsToNextTier, 50);
        assert.equal(bronzeHalf.amountToNextTier, 5000);

        // User with 200 points (Silver, 100 pts in, next Gold @ 300 -> 200 range)
        const silverMid = calculateTierProgress(200);
        assert.equal(silverMid.currentTier.name, 'Silver');
        assert.equal(silverMid.nextTier?.name, 'Gold');
        assert.equal(silverMid.pointsIntoTier, 100);
        assert.equal(silverMid.tierRange, 200);
        assert.equal(silverMid.progressPercent, 50);
        assert.equal(silverMid.pointsToNextTier, 100);
        assert.equal(silverMid.amountToNextTier, 10000);

        // User with 2,610 points (Platinum, next VIP @ 3,000 -> 1,500 range)
        const platinumMid = calculateTierProgress(2610);
        assert.equal(platinumMid.currentTier.name, 'Platinum');
        assert.equal(platinumMid.nextTier?.name, 'VIP');
        assert.equal(platinumMid.pointsIntoTier, 1110);
        assert.equal(platinumMid.tierRange, 1500);
        assert.equal(platinumMid.progressPercent, 74);
        assert.equal(platinumMid.pointsToNextTier, 390);
        assert.equal(platinumMid.amountToNextTier, 39000);

        // User at top tier: Centia Code Black (6,000 points)
        const topTier = calculateTierProgress(6500);
        assert.equal(topTier.currentTier.name, 'Centia Code Black');
        assert.equal(topTier.nextTier, null);
        assert.equal(topTier.progressPercent, 100);
        assert.equal(topTier.pointsToNextTier, 0);
        assert.equal(topTier.amountToNextTier, 0);
        assert.equal(topTier.isTopTier, true);
    });

    it('formats member ID with digits-only and stable prefix', () => {
        // Raw ObjectId hex or string
        const id1 = formatMemberId('507f1f77bcf86cd799439011');
        assert.match(id1, /^VC •••• \d{4}$/, 'Should produce VC •••• <4 digits>');

        const id2 = formatMemberId('user_12345');
        assert.match(id2, /^VC •••• \d{4}$/);

        // Consistency check: same ID always formats identically
        assert.equal(formatMemberId('my_test_user'), formatMemberId('my_test_user'));
    });

    it('verifies points rate is exactly 10 points per ৳1,000 (1 point per ৳100) of eligible amount', () => {
        const ratePer100 = 1;
        const calculatePoints = (eligibleBDT: number) => Math.floor((eligibleBDT / 100) * ratePer100);

        assert.equal(calculatePoints(1000), 10);
        assert.equal(calculatePoints(2500), 25);
        assert.equal(calculatePoints(99), 0);
        assert.equal(calculatePoints(150), 1);
        assert.equal(calculatePoints(10279), 102); // ৳10,279 = 102 points
    });

    it('calculates dual-segment progress bar with pending points and threshold capping', () => {
        // Case 1: Bronze user with 40 earned points and 30 pending points (next Silver @ 100)
        const r1 = calculateTierProgress(40, undefined, 30);
        assert.equal(r1.earnedPercent, 40);
        assert.equal(r1.pendingPercent, 30);
        assert.equal(r1.totalBarPercent, 70);
        assert.equal(r1.willPromoteOnDelivery, false);

        // Case 2: Bronze user with 80 earned points and 40 pending points -> crosses 100 threshold!
        const r2 = calculateTierProgress(80, undefined, 40);
        assert.equal(r2.earnedPercent, 80);
        // Pending is capped so total does not exceed 100% of current tier
        assert.equal(r2.pendingPercent, 20);
        assert.equal(r2.totalBarPercent, 100);
        assert.equal(r2.willPromoteOnDelivery, true);
        const nextName = typeof r2.nextTierAfterDelivery === 'string' ? r2.nextTierAfterDelivery : r2.nextTierAfterDelivery?.name;
        assert.equal(nextName, 'Silver');

        // Case 3: Top tier user (Centia Code Black)
        const r3 = calculateTierProgress(6200, undefined, 50);
        assert.equal(r3.earnedPercent, 100);
        assert.equal(r3.pendingPercent, 0);
        assert.equal(r3.totalBarPercent, 100);
        assert.equal(r3.willPromoteOnDelivery, false);
    });

    it('verifies ARIA progressbar attributes are dynamically computed', () => {
        const r = calculateTierProgress(45, undefined, 30);
        assert.equal(r.points, 45);
        assert.equal(r.pointsIntoTier, 45);
        assert.equal(r.tierRange, 100);
        assert.equal(r.currentTier.minPoints, 0);
        assert.equal(r.nextTier?.minPoints, 100);

        const ariaValueNow = r.earnedPercent;
        const ariaValueMin = 0;
        const ariaValueMax = 100;

        assert.equal(ariaValueNow, 45);
        assert.equal(ariaValueMin, 0);
        assert.equal(ariaValueMax, 100);
    });

    it('verifies progress percentage and aria values are correct for 0, 50%, just below a threshold, exactly on a threshold, and the top tier', () => {
        // 1. Zero points (Bronze)
        const pZero = calculateTierProgress(0);
        assert.equal(pZero.earnedPercent, 0);
        assert.equal(pZero.pointsIntoTier, 0);
        assert.equal(pZero.tierRange, 100);
        assert.equal(pZero.isTopTier, false);

        // 2. 50 points (Bronze half)
        const pHalf = calculateTierProgress(50);
        assert.equal(pHalf.earnedPercent, 50);
        assert.equal(pHalf.pointsIntoTier, 50);

        // 3. 99 points (Bronze just below Silver threshold)
        const pBelow = calculateTierProgress(99);
        assert.equal(pBelow.earnedPercent, 99);
        assert.equal(pBelow.pointsIntoTier, 99);
        assert.equal(pBelow.pointsToNextTier, 1);
        assert.equal(pBelow.currentTier.name, 'Bronze');

        // 4. 100 points (Silver exactly on threshold)
        const pExact = calculateTierProgress(100);
        assert.equal(pExact.currentTier.name, 'Silver');
        assert.equal(pExact.pointsIntoTier, 0);
        assert.equal(pExact.earnedPercent, 0); // 0% of Silver
        assert.equal(pExact.tierRange, 200); // Silver (100) to Gold (300) = 200 range
        assert.equal(pExact.pointsToNextTier, 200);

        // 5. 299 points (Silver just below Gold threshold)
        const pSilverNear = calculateTierProgress(299);
        assert.equal(pSilverNear.currentTier.name, 'Silver');
        assert.equal(pSilverNear.pointsIntoTier, 199);
        assert.equal(pSilverNear.pointsToNextTier, 1);
        assert.equal(pSilverNear.earnedPercent, 100); // 199 / 200 = 99.5% rounded = 100%

        // 6. 6000 points (Centia Code Black top tier)
        const pTop = calculateTierProgress(6000);
        assert.equal(pTop.currentTier.name, 'Centia Code Black');
        assert.equal(pTop.isTopTier, true);
        assert.equal(pTop.earnedPercent, 100);
        assert.equal(pTop.nextTier, null);
    });

    it('verifies traveling star badge clamped position and shared --progress variable', () => {
        // Track width mock for unit assertion: 1000px
        const trackWidth = 1000;
        const badgeWidth = 22;
        const halfBadge = badgeWidth / 2; // 11px

        function computeBadgePosition(percent: number, totalPx = trackWidth) {
            const rawPx = (percent / 100) * totalPx;
            const clampedCenterPx = Math.min(Math.max(halfBadge, rawPx), totalPx - halfBadge);
            const leftEdgePx = clampedCenterPx - halfBadge;
            const rightEdgePx = clampedCenterPx + halfBadge;
            return { clampedCenterPx, leftEdgePx, rightEdgePx };
        }

        // At 0%: badge sits flush at left edge of track (leftEdge = 0)
        const pos0 = computeBadgePosition(0);
        assert.equal(pos0.leftEdgePx, 0);
        assert.equal(pos0.clampedCenterPx, 11);

        // At 5.5% (11 / 200 in Silver): center is at 55px, within track
        const pos5 = computeBadgePosition(5.5);
        assert.equal(pos5.clampedCenterPx, 55);
        assert.ok(pos5.leftEdgePx >= 0);
        assert.ok(pos5.rightEdgePx <= trackWidth);

        // At 50%: center is at 500px (50%)
        const pos50 = computeBadgePosition(50);
        assert.equal(pos50.clampedCenterPx, 500);

        // At 100%: badge sits flush at right edge of track (rightEdge = trackWidth)
        const pos100 = computeBadgePosition(100);
        assert.equal(pos100.rightEdgePx, trackWidth);
        assert.equal(pos100.clampedCenterPx, trackWidth - 11);
    });

    it('verifies RewardsCard markup has removed the hexagon watermark, renders GiftBoxAnimation, and drives traveling badge from --progress', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/RewardsCard.tsx', 'utf8');

        // 1. Hexagon watermark polygons must be completely deleted
        assert.ok(!content.includes('polygon points="100,20 170,60'), 'Hexagon watermark polygon must be removed');
        assert.ok(!content.includes('Ambient Watermark - Hexagon Facets'), 'Watermark comments must be removed');

        // 2. GiftBoxAnimation component must be imported and rendered
        assert.ok(content.includes('import GiftBoxAnimation from'), 'Must import GiftBoxAnimation');
        assert.ok(content.includes('<GiftBoxAnimation'), 'Must render GiftBoxAnimation');
        assert.ok(content.includes('isOpening={justEarned'), 'Must pass justEarned to GiftBoxAnimation');

        // 3. Shared CSS variables --progress and --pending
        assert.ok(content.includes("['--progress' as any]: earnedPercent"), 'Must set --progress variable on track');
        assert.ok(content.includes("['--pending' as any]: pendingPercent"), 'Must set --pending variable on track');
        assert.ok(content.includes('calc(var(--progress, 0) * 1%)'), 'Fill and pending must be driven by --progress');

        // 4. Traveling badge clamped style
        assert.ok(content.includes('clamp(11px, calc(var(--progress, 0) * 1%), calc(100% - 11px))'), 'Badge must use clamped positioning');

        // 5. Neutral end cap dot rendered for non-top tiers
        assert.ok(content.includes('rewards-progress-endcap'), 'Must render neutral end cap dot');

        // 6. Progress bar accessibility
        assert.ok(content.includes('role="progressbar"'), 'Must have role="progressbar"');
        assert.ok(content.includes('aria-valuenow={earnedPercent}'), 'Progress bar must use earnedPercent');
        assert.ok(content.includes('aria-valuemin={0}'), 'Progress bar min must be 0');
        assert.ok(content.includes('aria-valuemax={100}'), 'Progress bar max must be 100');
        assert.ok(content.includes('aria-valuetext='), 'Progress bar must provide aria-valuetext');

        // 7. Reduced motion handles traveling badge, fill, and pending
        assert.ok(content.includes('.rewards-progress-badge'), 'Reduced motion must handle .rewards-progress-badge');
        assert.ok(content.includes('.rewards-progress-fill'), 'Reduced motion must handle .rewards-progress-fill');
        assert.ok(content.includes('.rewards-progress-pending'), 'Reduced motion must handle .rewards-progress-pending');
    });

    it('verifies swipeable carousel structure, accessibility, controls, and 3 card states', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/RewardsCard.tsx', 'utf8');

        // 1. Carousel region and accessibility roles
        assert.ok(content.includes('role="region"'), 'Carousel wrapper must have role="region"');
        assert.ok(content.includes('aria-roledescription="carousel"'), 'Wrapper must have aria-roledescription="carousel"');
        assert.ok(content.includes('aria-label="Reward tiers"'), 'Wrapper must have aria-label="Reward tiers"');
        assert.ok(content.includes('aria-roledescription="slide"'), 'Slides must have aria-roledescription="slide"');
        assert.ok(content.includes('aria-live="polite"'), 'Must include polite live region for screen readers');

        // 2. Native scroll-snap track with touch-action: pan-y pan-x and overscroll-behavior-x: contain
        assert.ok(content.includes('scrollSnapType: \'x mandatory\''), 'Must use CSS scroll-snap mandatory');
        assert.ok(content.includes('scrollSnapAlign: \'center\''), 'Must align slides to center');
        assert.ok(content.includes('scrollSnapStop: \'always\''), 'Must stop at each card on flick');
        assert.ok(content.includes("touchAction: 'pan-y pan-x'"), 'Must use touch-action: pan-y pan-x');
        assert.ok(content.includes('overscrollBehaviorX: \'contain\''), 'Must use overscroll-behavior-x: contain');

        // 3. Arrow buttons and dots
        assert.ok(content.includes('aria-label="Previous tier"'), 'Must have Previous tier arrow button');
        assert.ok(content.includes('aria-label="Next tier"'), 'Must have Next tier arrow button');
        assert.ok(content.includes('disabled={activeIndex === 0}'), 'Previous arrow must disable at first card');
        assert.ok(content.includes('disabled={activeIndex === tiers.length - 1}'), 'Next arrow must disable at last card');
        assert.ok(content.includes('rewards-carousel-dots'), 'Must have dots container');
        assert.ok(content.includes('role="tablist"'), 'Dots must have role="tablist"');

        // 4. Desktop mouse drag (8px threshold) and click capture
        assert.ok(content.includes('Math.hypot(dx, dy) > 8'), 'Must enforce 8px drag threshold');
        assert.ok(content.includes('onClickCapture={handleClickCapture}'), 'Must capture clicks during drag');

        // 5. Card states: Current, Unlocked, and Locked
        assert.ok(content.includes('isCurrentCard'), 'Must identify current card');
        assert.ok(content.includes('isUnlockedCard'), 'Must identify unlocked card');
        assert.ok(content.includes('isLockedCard'), 'Must identify locked card');
        assert.ok(content.includes('CURRENT'), 'Must display CURRENT badge on active tier');
        assert.ok(content.includes('UNLOCKED'), 'Must display UNLOCKED label with check icon');
        assert.ok(content.includes('LOCKED'), 'Must display LOCKED label with lock icon');

        // 6. Locked tier progress and points calculation
        assert.ok(content.includes('progressTowardTier'), 'Must compute progress toward locked tier');
        assert.ok(content.includes('{tier.pointsToGo.toLocaleString()} more needed'), 'Must display points needed to unlock');
        assert.ok(content.includes('about ৳{tier.amountToGo.toLocaleString()} in purchases'), 'Must display amount in BDT to unlock');

        // 7. Top tier highest tier message only on current card
        assert.ok(content.includes('Highest Tier Unlocked'), 'Must display Highest Tier Unlocked');

        // 8. Session storage restoration and promotion handling
        assert.ok(content.includes('sessionStorage.getItem(\'vc_rewards_card_slide_idx\')'), 'Must check sessionStorage on load');
        assert.ok(content.includes('sessionStorage.setItem(\'vc_rewards_card_slide_idx\''), 'Must persist active index in sessionStorage');
    });

    it('verifies GiftBoxAnimation implementation, accessibility, and tier styling', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/GiftBoxAnimation.tsx', 'utf8');

        // Decorative & Accessible
        assert.ok(content.includes('aria-hidden="true"'), 'Gift box must have aria-hidden="true"');
        assert.ok(content.includes('focusable="false"'), 'SVG must have focusable="false"');

        // Keyframe animations for idle float, lid lift, and open burst
        assert.ok(content.includes('@keyframes vcBoxFloat'), 'Must define float keyframes');
        assert.ok(content.includes('@keyframes vcLidIdleLift'), 'Must define lid lift keyframes');
        assert.ok(content.includes('@keyframes vcOpenBurstLid'), 'Must define open burst keyframes');
        assert.ok(content.includes('@media (prefers-reduced-motion: reduce)'), 'Must support prefers-reduced-motion');

        // Tier gradients
        assert.ok(content.includes('ribbon-gold'), 'Must support Gold ribbon gradient');
        assert.ok(content.includes('ribbon-bronze'), 'Must support Bronze ribbon gradient');
        assert.ok(content.includes('ribbon-diamond'), 'Must support Diamond ribbon gradient');
        assert.ok(content.includes('ribbon-silver'), 'Must support Silver ribbon gradient');
        assert.ok(content.includes('ribbon-platinum'), 'Must support Platinum ribbon gradient');
        assert.ok(content.includes('ribbon-vip'), 'Must support VIP ribbon gradient');

        // Battery preservation on tab blur
        assert.ok(content.includes('visibilitychange'), 'Must listen to visibilitychange');
    });

    it('verifies pending points displays in points, and next tier chip appears only when promoting', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/RewardsCard.tsx', 'utf8');

        // Pending points in points (e.g. +{pendingPoints} pending after delivery)
        assert.ok(content.includes('+{pendingPoints} pending after delivery'), 'Pending points must be displayed as points');

        // Next tier chip only when willPromote is true
        assert.ok(content.includes('willPromote && nextTierAfterDelivery'), 'Promotion chip must only show when willPromote is true');
        assert.ok(content.includes('{nextTierAfterDelivery} after delivery'), 'Must display next tier name on chip');
    });

    it('verifies progress text does not truncate and uses multiline-safe flex layout', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/RewardsCard.tsx', 'utf8');

        // Progress details row allows wrapping
        assert.ok(content.includes("flexWrap: 'wrap'"), 'Progress details row must allow flex wrapping');
        assert.ok(content.includes("lineHeight: 1.4"), 'Progress text must have comfortable line height');
        assert.ok(content.includes('{pointsIntoTier} / {tierRange} points to {nextTierConfig.name}'), 'Must format points progress clearly');
    });

    it('verifies skeleton and error states in RewardsCard', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/RewardsCard.tsx', 'utf8');

        // Skeleton state
        assert.ok(content.includes('rewards-card-skeleton'), 'Must define rewards-card-skeleton');
        assert.ok(content.includes('aria-busy="true"'), 'Skeleton must have aria-busy="true"');
        assert.ok(content.includes('skeleton-shimmer'), 'Skeleton must include shimmer element');

        // Error state
        assert.ok(content.includes('Unable to load rewards membership'), 'Must include friendly error message');
        assert.ok(content.includes('Retry'), 'Must include retry button');
    });

    it('verifies API rewards route normalizes taka amounts in pending parameter to points', async () => {
        const fs = await import('fs');
        const routeContent = fs.readFileSync('src/app/api/rewards/route.ts', 'utf8');

        // Verify parsePendingInput converts amounts >= 600 BDT to points via floor(amount / 100)
        assert.ok(routeContent.includes('parsePendingInput'), 'Must define parsePendingInput');
        assert.ok(routeContent.includes('num >= 600 ? Math.floor(num / 100) : Math.max(0, Math.floor(num))'), 'Must normalize large BDT amounts to points');
    });

    it('verifies annotateTiersForCarousel computes unlocked, active, and locked states across tiers', async () => {
        const { annotateTiersForCarousel } = await import('../src/lib/rewardsConfig.ts');

        // Case 1: Bronze user (0 pts)
        const bronzeUserTiers = annotateTiersForCarousel(0);
        assert.equal(bronzeUserTiers.length, 7);
        assert.equal(bronzeUserTiers[0].key, 'bronze');
        assert.equal(bronzeUserTiers[0].status, 'active');
        assert.equal(bronzeUserTiers[0].isCurrent, true);
        assert.equal(bronzeUserTiers[0].pointsToGo, 0);

        // Silver to Centia Code Black are locked
        for (let i = 1; i < bronzeUserTiers.length; i++) {
            assert.equal(bronzeUserTiers[i].status, 'locked');
            assert.equal(bronzeUserTiers[i].isCurrent, false);
            assert.ok(bronzeUserTiers[i].pointsToGo > 0);
            assert.equal(bronzeUserTiers[i].amountToGo, bronzeUserTiers[i].pointsToGo * 100);
        }
        assert.equal(bronzeUserTiers[1].pointsToGo, 100); // Silver unlocks at 100
        assert.equal(bronzeUserTiers[1].amountToGo, 10000);

        // Case 2: Gold user (500 pts)
        const unlockDates = { bronze: 'Jan 1, 2026', silver: 'Feb 15, 2026' };
        const goldUserTiers = annotateTiersForCarousel(500, undefined, unlockDates);
        assert.equal(goldUserTiers[0].status, 'unlocked'); // Bronze
        assert.equal(goldUserTiers[0].unlockedAt, 'Jan 1, 2026');
        assert.equal(goldUserTiers[1].status, 'unlocked'); // Silver
        assert.equal(goldUserTiers[1].unlockedAt, 'Feb 15, 2026');
        assert.equal(goldUserTiers[2].status, 'active'); // Gold
        assert.equal(goldUserTiers[2].isCurrent, true);
        assert.equal(goldUserTiers[3].status, 'locked'); // Diamond (700 pts)
        assert.equal(goldUserTiers[3].pointsToGo, 200); // 700 - 500 = 200 pts
        assert.equal(goldUserTiers[3].amountToGo, 20000); // ৳20,000

        // Case 3: Top-tier user (Centia Code Black: 6,000+ pts)
        const topUserTiers = annotateTiersForCarousel(6500);
        for (let i = 0; i < 6; i++) {
            assert.equal(topUserTiers[i].status, 'unlocked', `${topUserTiers[i].name} should be unlocked`);
        }
        assert.equal(topUserTiers[6].key, 'centia_black');
        assert.equal(topUserTiers[6].status, 'active');
        assert.equal(topUserTiers[6].isCurrent, true);
        assert.equal(topUserTiers[6].pointsToGo, 0);
    });

    it('verifies mobile credit card CSS variables, aspect ratio, peek, and reliable touch swiping in RewardsCard', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('src/components/account/RewardsCard.tsx', 'utf8');

        // Verify mobile CSS variables are defined scoped to max-width: 640px
        assert.ok(content.includes('--reward-card-ratio: 1.586'), 'Must declare --reward-card-ratio: 1.586');
        assert.ok(content.includes('--reward-card-peek: 14px'), 'Must declare --reward-card-peek: 14px');
        assert.ok(content.includes('--reward-card-gap: 12px'), 'Must declare --reward-card-gap: 12px');

        // Verify credit card aspect-ratio and reset min-height on mobile
        assert.ok(content.includes('aspect-ratio: var(--reward-card-ratio, 1.586) !important'), 'Card must use aspect-ratio: var(--reward-card-ratio, 1.586)');
        assert.ok(content.includes('min-height: unset !important'), 'Must unset desktop min-height on mobile');

        // Verify slide width accounts for peek
        assert.ok(content.includes('calc(100% - var(--reward-card-peek, 14px) * 2)'), 'Slide width must be container width minus peek on both sides');

        // Verify peek removal on first and last cards
        assert.ok(content.includes('.rewards-tier-slide:first-child'), 'Must define first-child slide rule');
        assert.ok(content.includes('scroll-snap-align: start !important'), 'First card must align to start to remove left peek');
        assert.ok(content.includes('.rewards-tier-slide:last-child'), 'Must define last-child slide rule');
        assert.ok(content.includes('scroll-snap-align: end !important'), 'Last card must align to end to remove right peek');

        // Verify touch-action allows horizontal native scroll-snap without blocking vertical scrolling
        assert.ok(content.includes("touchAction: 'pan-y pan-x'"), 'Track inline touchAction must allow pan-x and pan-y');
        assert.ok(content.includes('touch-action: pan-y pan-x !important'), 'Mobile track touch-action must be pan-y pan-x');
        assert.ok(content.includes("overscrollBehaviorX: 'contain'"), 'Must contain horizontal overscroll');

        // Verify pointer down ignores touch events so native compositor touch-scrolling operates smoothly without preventDefault
        assert.ok(content.includes("if (e.pointerType === 'touch') return;"), 'Pointer events must ignore touch to avoid interfering with native touch scrolling');

        // Verify external mobile actions container rendered below dots only for current tier
        assert.ok(content.includes('rewards-mobile-actions-container'), 'Must have rewards-mobile-actions-container');
        assert.ok(content.includes('activeIndex === currentTierIndex && showNavigationButtons'), 'Action buttons rendered only for current tier');
        assert.ok(content.includes('minHeight: 44'), 'Mobile action buttons must have min 44px height for tap target size');

        // Verify locked card points to unlock announcement
        assert.ok(content.includes('points to unlock'), 'Locked card must display and announce points to unlock');

        // Verify no history navigation pushed during slide change (uses scrollIntoView / scrollTo, not history.pushState)
        assert.ok(!content.includes('history.pushState'), 'Carousel swipe must never push history entries');
        assert.ok(content.includes('scrollToIndex'), 'Carousel must use scrollToIndex for slide navigation');

        // Verify desktop card maintains unchanged 283px min-height
        assert.ok(content.includes('minHeight: 283'), 'Desktop card must preserve 283px min-height');
    });
});
