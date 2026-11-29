/**
 * Allowlist-based HTML sanitizer (zero external dependencies).
 * Removes dangerous elements (and their contents), comments, inline event handlers,
 * and unsafe URL schemes while preserving safe formatting tags.
 */

const ALLOWED_TAGS = new Set([
    'p',
    'br',
    'strong',
    'em',
    'b',
    'i',
    'u',
    's',
    'ul',
    'ol',
    'li',
    'span',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'a',
]);

const VOID_TAGS = new Set(['br']);

const STRIP_CONTENT_TAGS = [
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'svg',
    'math',
    'noscript',
    'template',
    'form',
];

function decodeHtmlEntities(input: string): string {
    return input
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCodePoint(code) : '';
        })
        .replace(/&#([0-9]+);?/g, (_, dec: string) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : '';
        })
        .replace(/&colon;/gi, ':')
        .replace(/&tab;/gi, '\t')
        .replace(/&newline;/gi, '\n')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'");
}

function escapeAttr(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function sanitizeHref(rawHref: string): string | null {
    const decoded = decodeHtmlEntities(rawHref).replace(/[\u0000-\u001f\u007f\s]+/g, '');
    if (!decoded) return null;
    const lower = decoded.toLowerCase();
    if (
        lower.startsWith('https://') ||
        lower.startsWith('http://') ||
        lower.startsWith('mailto:') ||
        (lower.startsWith('/') && !lower.startsWith('//')) ||
        lower.startsWith('#')
    ) {
        return rawHref.trim();
    }
    return null;
}

function extractHrefAttribute(attrString: string): string | null {
    const match = /(?:^|[\s/])href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(attrString);
    if (!match) return null;
    const raw = match[1] ?? match[2] ?? match[3] ?? '';
    return sanitizeHref(raw);
}

export function sanitizeHtml(html: string): string {
    if (!html || typeof html !== 'string') return '';

    let cleaned = html;

    // Iteratively remove HTML comments and dangerous tags (with their inner content)
    // to defeat nested-tag bypasses like <scr<script>ipt>.
    let prev = '';
    while (cleaned !== prev) {
        prev = cleaned;
        cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
        for (const tag of STRIP_CONTENT_TAGS) {
            const blockRe = new RegExp(`<${tag}(?:[\\s/][^>]*)?>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
            const openRe = new RegExp(`<${tag}(?:[\\s/][^>]*)?\\/?>`, 'gi');
            cleaned = cleaned.replace(blockRe, '').replace(openRe, '');
        }
    }

    // Tokenize remaining HTML tags and emit only allowlisted tags with sanitized attributes
    return cleaned.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g, (full, rawTag: string, attrs: string) => {
        const tag = rawTag.toLowerCase();
        if (!ALLOWED_TAGS.has(tag)) {
            return '';
        }

        const isClosing = full.startsWith('</');
        if (isClosing) {
            return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
        }

        if (VOID_TAGS.has(tag)) {
            return full.trim().endsWith('/>') ? `<${tag} />` : `<${tag}>`;
        }

        if (tag === 'a') {
            const safeHref = extractHrefAttribute(attrs || '');
            if (safeHref) {
                return `<a href="${escapeAttr(safeHref)}" rel="noopener noreferrer">`;
            }
            return '<a>';
        }

        return `<${tag}>`;
    });
}
