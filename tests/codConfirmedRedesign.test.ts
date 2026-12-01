import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

describe('COD Confirmation Page Redesign (No Black Banner / Invoice Preserved / No Micro-Timeline)', () => {
    it('removes the dark slab banner and micro-timeline while preserving #printable-invoice unchanged', () => {
        const src = fs.readFileSync(path.join(ROOT, 'src/app/checkout/cod-confirmed/page.tsx'), 'utf8');

        // Black hero banner and negative card overlap must be gone
        assert.equal(src.includes('linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)'), false);
        assert.equal(src.includes("margin: '-24px auto 0'"), false);

        // No micro-timeline strip
        assert.equal(src.includes('What Happens Next'), false);
        assert.equal(src.includes('OMS Verification'), false);

        // Invoice card and export mechanics preserved
        assert.ok(src.includes('id="printable-invoice"'));
        assert.ok(src.includes('ref={invoiceRef}'));
        assert.ok(src.includes('className="cod-items-grid"'));
        assert.ok(src.includes('Payment due on delivery'));
        assert.ok(src.includes('Total Due'));

        // New editorial light header & two-column sticky workspace
        assert.ok(src.includes('#F7F6F2'));
        assert.ok(src.includes('cod-confirm-header'));
        assert.ok(src.includes('cod-confirmed-workspace'));
        assert.ok(src.includes('cod-confirmed-rail'));
        assert.ok(src.includes('handleCopyOrderNumber'));
        assert.equal(src.includes('OrderRewardsBox'), false);
        assert.ok(src.includes("gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'"));
        assert.ok(src.includes('> PDF<') || src.includes('/> PDF</>'));
        assert.ok(src.includes('/> Image</>'));
        assert.ok(src.includes('/> Print'));
        assert.ok(src.includes('/track?order='));
        assert.equal(src.includes('lottie.host'), false);
        assert.ok(src.includes('pathLength: 1'));
        assert.ok(src.includes('prefers-reduced-motion: reduce'));
    });
});
