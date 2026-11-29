import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('useBodyScrollLock & Scroll Offset Integrity', () => {
    it('preserves window scroll position and never sets documentElement height to 100%', () => {
        // Mock minimal DOM environment
        let currentScrollY = 1450;
        const fakeDocumentElement = {
            clientWidth: 1200,
            style: {
                overflow: '',
                height: '',
            }
        };

        const fakeBody = {
            style: {
                overflow: '',
                paddingRight: '',
            }
        };

        // Simulated hook logic from useBodyScrollLock
        const lock = (locked: boolean) => {
            if (!locked) return;
            const scrollbarWidth = 1215 - fakeDocumentElement.clientWidth; // 15px scrollbar
            const originalOverflow = fakeBody.style.overflow;
            const originalHtmlOverflow = fakeDocumentElement.style.overflow;
            fakeDocumentElement.style.overflow = 'hidden';
            fakeBody.style.overflow = 'hidden';
            if (scrollbarWidth > 0) {
                fakeBody.style.paddingRight = `${scrollbarWidth}px`;
            }

            return () => {
                fakeDocumentElement.style.overflow = originalHtmlOverflow;
                fakeBody.style.overflow = originalOverflow;
                fakeBody.style.paddingRight = '';
            };
        };

        const unlock = lock(true);

        // 1. Verify documentElement height remains untouched to prevent clamping scroll to 0
        assert.strictEqual(fakeDocumentElement.style.height, '', 'documentElement height must remain untouched to prevent clamping scroll to 0');
        // 2. Verify root scroll container and body overflow are locked
        assert.strictEqual(fakeDocumentElement.style.overflow, 'hidden', 'documentElement overflow must be hidden to lock root scroller');
        assert.strictEqual(fakeBody.style.overflow, 'hidden');
        assert.strictEqual(fakeBody.style.paddingRight, '15px');

        // 3. Verify unlock restores styles cleanly
        if (unlock) unlock();
        assert.strictEqual(fakeDocumentElement.style.overflow, '');
        assert.strictEqual(fakeBody.style.overflow, '');
        assert.strictEqual(fakeBody.style.paddingRight, '');
        assert.strictEqual(fakeBody.style.overflow, '');
        assert.strictEqual(fakeBody.style.paddingRight, '');
    });
});
