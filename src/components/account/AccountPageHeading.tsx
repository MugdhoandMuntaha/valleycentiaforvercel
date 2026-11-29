import React from 'react';

interface AccountPageHeadingProps {
    title: string;
}

/**
 * Shared accessible heading for account area sections.
 * Renders the section title as a visually hidden (sr-only) <h1>
 * to preserve screen-reader landmark navigation while allowing content
 * cards to align flush with the account sidebar.
 */
export default function AccountPageHeading({ title }: AccountPageHeadingProps) {
    return (
        <h1
            className="sr-only"
            style={{
                position: 'absolute',
                width: '1px',
                height: '1px',
                padding: 0,
                margin: '-1px',
                overflow: 'hidden',
                clip: 'rect(0, 0, 0, 0)',
                whiteSpace: 'nowrap',
                border: 0,
            }}
        >
            {title}
        </h1>
    );
}

