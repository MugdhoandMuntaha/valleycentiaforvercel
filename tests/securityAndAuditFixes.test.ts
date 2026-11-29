import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeHtml } from '../src/lib/sanitizeHtml.ts';
import { isValidSslCommerzValidationResponse } from '../src/lib/paymentUtils.ts';

describe('Cross-App Security & Logic Audit Regression Suite', () => {
    describe('Storefront sanitizeHtml allowlist sanitizer', () => {
        it('strips slash-separated event handlers, nested scripts, svg/style/form tags, and encoded javascript URIs', () => {
            assert.equal(sanitizeHtml('<img/onerror=alert(1) src=x>Safe'), 'Safe');
            const nestedOut = sanitizeHtml('<scr<script>ipt>alert(1)</script>Hello');
            assert.ok(!nestedOut.toLowerCase().includes('<script'));
            assert.ok(!nestedOut.includes('alert(1)'));
            assert.ok(nestedOut.includes('Hello'));
            assert.equal(sanitizeHtml('<svg onload=alert(1)><circle/></svg>OK'), 'OK');
            assert.equal(sanitizeHtml('<style>body{display:none}</style><p>Visible</p>'), '<p>Visible</p>');
            assert.equal(
                sanitizeHtml('<a href="&#106;avascript:alert(1)">Click</a>'),
                '<a>Click</a>'
            );
            assert.equal(
                sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">Bad</a>'),
                '<a>Bad</a>'
            );
        });

        it('preserves safe formatting tags and http/https/mailto/relative links', () => {
            assert.equal(
                sanitizeHtml('<p><strong>Bold</strong> &amp; <em>Italic</em><br></p>'),
                '<p><strong>Bold</strong> &amp; <em>Italic</em><br></p>'
            );
            assert.equal(
                sanitizeHtml('<a href="https://valleycentia.com/shop" onclick="alert(1)">Shop</a>'),
                '<a href="https://valleycentia.com/shop" rel="noopener noreferrer">Shop</a>'
            );
            assert.equal(
                sanitizeHtml('<a href="/track">Track</a>'),
                '<a href="/track" rel="noopener noreferrer">Track</a>'
            );
        });
    });

    describe('SSLCommerz validation response strictness', () => {
        it('rejects responses missing tran_id or amount even when status is VALID', () => {
            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'VALID', amount: 1200 },
                    expectedTranId: 'VC-1001',
                    expectedTotal: 1200,
                }),
                false
            );
            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'VALID', tran_id: 'VC-1001' },
                    expectedTranId: 'VC-1001',
                    expectedTotal: 1200,
                }),
                false
            );
            assert.equal(
                isValidSslCommerzValidationResponse({
                    responseOk: true,
                    valData: { status: 'VALID', tran_id: 'VC-1001', amount: 1200 },
                    expectedTranId: 'VC-1001',
                    expectedTotal: 1200,
                }),
                true
            );
        });
    });

    describe('Cross-app regression contracts', () => {
        it('enforces OMS suspended-admin auth helper, phone blacklist normalization, and forceRefresh fraud recompute', () => {
            const pollSrc = fs.readFileSync(path.join(process.cwd(), 'oms-panel/src/app/api/admin/orders/poll/route.ts'), 'utf8');
            const streamSrc = fs.readFileSync(path.join(process.cwd(), 'oms-panel/src/app/api/admin/orders/stream/route.ts'), 'utf8');
            const omsQueriesSrc = fs.readFileSync(path.join(process.cwd(), 'oms-panel/src/lib/db/omsQueries.ts'), 'utf8');

            assert.ok(pollSrc.includes('getAuthorizedAdminOrNull()'));
            assert.ok(streamSrc.includes('getAuthorizedAdminOrNull()'));
            assert.ok(omsQueriesSrc.includes('evaluateOrderRisk(orderId, true)'));
            assert.ok(omsQueriesSrc.includes("if (payload.type === 'phone')"));
            assert.ok(omsQueriesSrc.includes('normalizeBdPhone(cleanVal)'));
        });

        it('enforces Admin Panel NoSQL sanitization, deleteProduct visible-changes tag, and promo-banner mobile_image guard', () => {
            const usersRouteSrc = fs.readFileSync(path.join(process.cwd(), 'admin-panel/src/app/api/admin/users/route.ts'), 'utf8');
            const adminQueriesSrc = fs.readFileSync(path.join(process.cwd(), 'admin-panel/src/lib/db/adminQueries.ts'), 'utf8');

            assert.ok(usersRouteSrc.includes('sanitizeNoSql'));
            assert.ok(usersRouteSrc.includes("typeof userId !== 'string'"));
            assert.ok(adminQueriesSrc.includes("'visible-changes'"));
            assert.ok(adminQueriesSrc.includes('Cannot remove mobile image: at least one image or video is required.'));
        });
    });
});
