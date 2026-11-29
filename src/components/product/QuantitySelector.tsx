'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';

interface QuantitySelectorProps {
    quantity: number;
    onChange: (quantity: number) => void;
    min?: number;
    max?: number;
}

export default function QuantitySelector({ quantity, onChange, min = 1, max }: QuantitySelectorProps) {
    const atMax = max !== undefined && quantity >= max;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span
                style={{
                    fontFamily: "'Inter', sans-serif",
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#1a1a1a',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                }}
            >
                Quantity
            </span>
            <div
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    background: '#f5f5f5',
                    borderRadius: '12px',
                    padding: '4px',
                    width: 'fit-content',
                }}
            >
                <button
                    type="button"
                    onClick={() => onChange(Math.max(min, quantity - 1))}
                    disabled={quantity <= min}
                    style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: quantity <= min ? 'not-allowed' : 'pointer',
                        color: quantity <= min ? '#bbb' : '#1a1a1a',
                        transition: 'background 0.2s',
                    }}
                    onMouseEnter={(e) => {
                        if (quantity > min) e.currentTarget.style.background = '#e5e5e5';
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                    }}
                    aria-label="Decrease quantity"
                >
                    <Minus size={16} />
                </button>
                <span
                    style={{
                        width: '40px',
                        textAlign: 'center',
                        fontFamily: "'Outfit', sans-serif",
                        fontSize: '16px',
                        fontWeight: 700,
                        color: '#1a1a1a',
                    }}
                >
                    {quantity}
                </span>
                <button
                    type="button"
                    onClick={() => onChange(max !== undefined ? Math.min(max, quantity + 1) : quantity + 1)}
                    disabled={atMax}
                    style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: atMax ? 'not-allowed' : 'pointer',
                        color: atMax ? '#bbb' : '#1a1a1a',
                        transition: 'background 0.2s',
                    }}
                    onMouseEnter={(e) => {
                        if (!atMax) e.currentTarget.style.background = '#e5e5e5';
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                    }}
                    aria-label="Increase quantity"
                >
                    <Plus size={16} />
                </button>
            </div>
        </div>
    );
}
