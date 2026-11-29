'use client';

import React from 'react';
import Link from 'next/link';

/**
 * Validates that a markdown link href is a safe relative route on the storefront.
 * Rejects javascript:, data:, vbscript:, protocol-relative //, and arbitrary external URLs.
 */
export function isSafeInternalHref(href: string): boolean {
    if (!href || typeof href !== 'string') return false;
    const trimmed = href.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return false;
    // Allow printable path + query/hash chars only
    return /^\/[a-zA-Z0-9\-._~:/?#[\]@!$&'()*+,;=%]*$/.test(trimmed);
}

/**
 * Parses inline markdown tokens (**bold**, `code`, [label](/safe-path)) into pure React nodes.
 */
function renderInlineNodes(text: string, keyPrefix: string, onNavigate?: () => void): React.ReactNode[] {
    const nodes: React.ReactNode[] = [];
    // Match **bold**, `code`, or [label](href)
    const tokenRegex = /(\*\*[^*\n]+?\*\*|`[^`\n]+?`|\[[^\]\n]+\]\([^)\s\n]+\))/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let partIdx = 0;

    while ((match = tokenRegex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            nodes.push(text.slice(lastIndex, match.index));
        }

        const token = match[0];
        if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
            nodes.push(
                <strong key={`${keyPrefix}-b-${partIdx++}`} style={{ fontWeight: 700, color: '#fafafa' }}>
                    {token.slice(2, -2)}
                </strong>
            );
        } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
            nodes.push(
                <code
                    key={`${keyPrefix}-c-${partIdx++}`}
                    style={{
                        background: 'rgba(201, 169, 110, 0.14)',
                        color: '#e2c992',
                        padding: '1px 5px',
                        borderRadius: 4,
                        fontSize: '0.88em',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    }}
                >
                    {token.slice(1, -1)}
                </code>
            );
        } else if (token.startsWith('[')) {
            const closeBracket = token.indexOf('](');
            const label = closeBracket > 1 ? token.slice(1, closeBracket) : '';
            const href = closeBracket > 1 ? token.slice(closeBracket + 2, -1) : '';
            if (label && isSafeInternalHref(href)) {
                nodes.push(
                    <Link
                        key={`${keyPrefix}-l-${partIdx++}`}
                        href={href}
                        onClick={onNavigate}
                        style={{
                            color: '#e2c992',
                            textDecoration: 'underline',
                            textUnderlineOffset: 2,
                            fontWeight: 500,
                        }}
                    >
                        {label}
                    </Link>
                );
            } else {
                nodes.push(label || token);
            }
        } else {
            nodes.push(token);
        }

        lastIndex = match.index + token.length;
    }

    if (lastIndex < text.length) {
        nodes.push(text.slice(lastIndex));
    }

    return nodes.length > 0 ? nodes : [text];
}

interface SafeChatMarkdownProps {
    content: string;
    onNavigate?: () => void;
}

export default function SafeChatMarkdown({ content, onNavigate }: SafeChatMarkdownProps) {
    const rawLines = (content || '').split(/\r?\n/);
    const blocks: React.ReactNode[] = [];
    let idx = 0;

    while (idx < rawLines.length) {
        const line = rawLines[idx].trim();

        if (!line) {
            idx++;
            continue;
        }

        // Markdown heading (# Heading .. #### Heading)
        const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
            blocks.push(
                <div
                    key={`h-${idx}`}
                    style={{
                        fontWeight: 700,
                        fontSize: 13.5,
                        color: '#e2c992',
                        margin: '4px 0 4px',
                    }}
                >
                    {renderInlineNodes(headingMatch[2], `h-${idx}`, onNavigate)}
                </div>
            );
            idx++;
            continue;
        }

        // Unordered bullet list
        if (/^[-*•]\s+/.test(line)) {
            const items: string[] = [];
            while (idx < rawLines.length && /^[-*•]\s+/.test(rawLines[idx].trim())) {
                items.push(rawLines[idx].trim().replace(/^[-*•]\s+/, ''));
                idx++;
            }
            blocks.push(
                <ul
                    key={`ul-${idx}`}
                    style={{
                        margin: '4px 0 6px',
                        paddingLeft: 18,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                    }}
                >
                    {items.map((item, itemIdx) => (
                        <li key={itemIdx} style={{ lineHeight: 1.5 }}>
                            {renderInlineNodes(item, `ul-${idx}-${itemIdx}`, onNavigate)}
                        </li>
                    ))}
                </ul>
            );
            continue;
        }

        // Ordered list
        if (/^\d+\.\s+/.test(line)) {
            const items: string[] = [];
            while (idx < rawLines.length && /^\d+\.\s+/.test(rawLines[idx].trim())) {
                items.push(rawLines[idx].trim().replace(/^\d+\.\s+/, ''));
                idx++;
            }
            blocks.push(
                <ol
                    key={`ol-${idx}`}
                    style={{
                        margin: '4px 0 6px',
                        paddingLeft: 18,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                    }}
                >
                    {items.map((item, itemIdx) => (
                        <li key={itemIdx} style={{ lineHeight: 1.5 }}>
                            {renderInlineNodes(item, `ol-${idx}-${itemIdx}`, onNavigate)}
                        </li>
                    ))}
                </ol>
            );
            continue;
        }

        // Paragraph line
        blocks.push(
            <p key={`p-${idx}`} style={{ margin: '0 0 6px', lineHeight: 1.55 }}>
                {renderInlineNodes(line, `p-${idx}`, onNavigate)}
            </p>
        );
        idx++;
    }

    return <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>{blocks}</div>;
}
