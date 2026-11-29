'use client';

import React, { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
    Plus, Edit3, Trash2, Home, Briefcase, Tag,
    X, Loader2,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useOverlayHistory } from '@/hooks/useOverlayHistory';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import AccountPageHeading from '@/components/account/AccountPageHeading';
import EmptyAddressIllustration from '@/components/account/EmptyAddressIllustration';
import AddressForm from '@/components/account/AddressForm';
import {
    getUserAddresses, createAddress, updateAddress, deleteAddress,
} from '@/lib/db/queries';
import type { UserAddress, AddressFormData } from '@/lib/db/queries';

const emptyAddress: AddressFormData = {
    label: 'Home', full_name: '', phone: '', email: '', address_line_1: '',
    address_line_2: '', city: '', state: '', postal_code: '', country: 'Bangladesh',
    landmark: '', is_default: false,
};

const emptySubscribe = () => () => {};
const resizeSubscribe = (callback: () => void) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('resize', callback);
    return () => window.removeEventListener('resize', callback);
};

export default function AccountAddressesPage() {
    const { user } = useAuth();
    const [addresses, setAddresses] = useState<UserAddress[]>([]);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState<string | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState<AddressFormData>(emptyAddress);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [deleteId, setDeleteId] = useState<string | null>(null);

    const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const isMobile = useSyncExternalStore(resizeSubscribe, () => window.innerWidth < 768, () => false);

    const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

    // Close on Escape key
    useEffect(() => {
        if (!modalOpen && !deleteId) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (deleteId) {
                    setDeleteId(null);
                } else if (modalOpen) {
                    setModalOpen(false);
                    if (triggerBtnRef.current) triggerBtnRef.current.focus();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [modalOpen, deleteId]);

    // Lock body scroll cleanly whenever address modal or delete dialog is open
    useBodyScrollLock(modalOpen || Boolean(deleteId));

    useOverlayHistory({
        overlayId: 'profile-address-form-modal',
        isOpen: modalOpen,
        onClose: () => {
            setModalOpen(false);
            if (triggerBtnRef.current) triggerBtnRef.current.focus();
        },
    });

    useOverlayHistory({
        overlayId: 'profile-address-delete-dialog',
        isOpen: Boolean(deleteId),
        onClose: () => setDeleteId(null),
    });

    const loadAddresses = useCallback(async () => {
        if (!user?.id) return;
        try {
            setFetchError(null);
            const data = await getUserAddresses(user.id);
            setAddresses(data);
        } catch (err: unknown) {
            setFetchError(err instanceof Error ? err.message : 'Failed to load addresses');
            setAddresses([]);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        let active = true;
        const fetchAddresses = async () => {
            if (!user?.id) {
                if (active) setLoading(false);
                return;
            }
            try {
                if (active) setFetchError(null);
                const data = await getUserAddresses(user.id);
                if (active) setAddresses(data);
            } catch (err: unknown) {
                if (active) {
                    setFetchError(err instanceof Error ? err.message : 'Failed to load addresses');
                    setAddresses([]);
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchAddresses();
        return () => {
            active = false;
        };
    }, [user?.id]);

    const openCreate = (e?: React.MouseEvent<HTMLButtonElement>) => {
        if (e?.currentTarget) triggerBtnRef.current = e.currentTarget;
        setEditId(null);
        setForm({
            ...emptyAddress,
            // If user has 0 addresses, first address is automatically default
            is_default: addresses.length === 0,
        });
        setError('');
        setModalOpen(true);
    };

    const openEdit = (addr: UserAddress, e?: React.MouseEvent<HTMLButtonElement>) => {
        if (e?.currentTarget) triggerBtnRef.current = e.currentTarget;
        setEditId(addr.id);
        setForm({
            label: addr.label || 'Home',
            full_name: addr.full_name,
            phone: addr.phone,
            email: addr.email || '',
            address_line_1: addr.address_line_1,
            address_line_2: addr.address_line_2 || '',
            city: addr.city,
            state: addr.state || '',
            postal_code: addr.postal_code || '',
            country: addr.country || 'Bangladesh',
            landmark: addr.landmark || '',
            is_default: addr.is_default,
        });
        setError('');
        setModalOpen(true);
    };

    const handleAddressSubmit = async (data: AddressFormData) => {
        if (!user?.id) {
            setError('User session required');
            return { error: 'User session required' };
        }
        setSaving(true);
        setError('');
        const res = editId
            ? await updateAddress(editId, user.id, data)
            : await createAddress(user.id, data);

        setSaving(false);
        if ('error' in res && res.error) {
            setError(res.error);
            return res;
        }
        setModalOpen(false);
        if (triggerBtnRef.current) triggerBtnRef.current.focus();
        await loadAddresses();
    };

    const handleDelete = async () => {
        if (!deleteId) return;
        const res = await deleteAddress(deleteId, user?.id);
        setDeleteId(null);
        if (res && 'error' in res && res.error) {
            setFetchError(res.error);
            return;
        }
        await loadAddresses();
    };

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <AccountPageHeading title="Saved Addresses" />

            <div style={{
                background: '#fff', borderRadius: 16, padding: '24px 28px',
                border: '1px solid #f0f0f0', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            }}>
                {loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0' }}>
                        <Loader2 size={28} color="#f5c518" style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
                        <span style={{ fontSize: 14, color: '#888' }}>Loading addresses...</span>
                    </div>
                ) : fetchError ? (
                    <div style={{ textAlign: 'center', padding: '48px 16px', color: '#888' }}>
                        <p style={{ fontSize: 14, fontWeight: 600, color: '#ef4444', margin: '0 0 14px' }}>{fetchError}</p>
                        <button
                            type="button"
                            onClick={() => { setFetchError(null); setLoading(true); void loadAddresses(); }}
                            className="account-empty-btn"
                        >
                            Retry
                        </button>
                    </div>
                ) : addresses.length === 0 ? (
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        padding: '48px 16px',
                        color: '#888',
                    }}>
                        <EmptyAddressIllustration />
                        <h2 style={{ fontSize: 16, fontWeight: 700, color: '#1a1a1a', margin: '0 0 4px' }}>No saved addresses</h2>
                        <p style={{ fontSize: 13, color: '#999', margin: '0 0 16px', maxWidth: 360, marginInline: 'auto' }}>
                            Add your primary delivery location to streamline checkout.
                        </p>
                        <button
                            type="button"
                            onClick={openCreate}
                            className="account-empty-btn"
                        >
                            <Plus size={14} /> Add Address Now
                        </button>
                    </div>
                ) : (
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                            <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 18, fontWeight: 700, color: '#1a1a1a', margin: 0 }}>
                                Your Addresses {addresses.length > 0 ? `(${addresses.length})` : ''}
                            </h2>
                            <button
                                type="button"
                                onClick={openCreate}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 8,
                                    padding: '9px 16px', background: '#1a1a1a', color: '#ffffff',
                                    borderRadius: 10, fontSize: 13, fontWeight: 700, border: 'none',
                                    cursor: 'pointer', fontFamily: "'Inter', sans-serif",
                                    minHeight: '40px',
                                }}
                            >
                                <Plus size={16} /> Add New Address
                            </button>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                        {addresses.map((addr) => (
                            <div
                                key={addr.id}
                                style={{
                                    padding: '18px 20px', background: '#fafafa', borderRadius: 14,
                                    border: addr.is_default ? '1.5px solid #f5c518' : '1px solid #ebebeb',
                                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                                }}
                            >
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, flexWrap: 'nowrap' }}>
                                        {addr.label ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 auto' }}>
                                                <div style={{
                                                    width: 32, height: 32, minWidth: 32, borderRadius: 8,
                                                    background: addr.label === 'Office'
                                                        ? 'rgba(59,130,246,0.1)'
                                                        : addr.label === 'Home'
                                                            ? 'rgba(245,197,24,0.15)'
                                                            : 'rgba(100,116,139,0.12)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    flexShrink: 0,
                                                }}>
                                                    {addr.label === 'Office' ? (
                                                        <Briefcase size={16} color="#2563eb" />
                                                    ) : addr.label === 'Home' ? (
                                                        <Home size={16} color="#b45309" />
                                                    ) : (
                                                        <Tag size={16} color="#475569" />
                                                    )}
                                                </div>
                                                <span
                                                    title={addr.label}
                                                    style={{
                                                        fontSize: 14,
                                                        fontWeight: 800,
                                                        color: '#1a1a1a',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                        maxWidth: 140,
                                                    }}
                                                >
                                                    {addr.label}
                                                </span>
                                            </div>
                                        ) : <div />}
                                        {addr.is_default && (
                                            <span style={{
                                                fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5,
                                                padding: '3px 8px', borderRadius: 12, background: '#f5c518', color: '#1a1a1a',
                                                flexShrink: 0,
                                            }}>
                                                Default
                                            </span>
                                        )}
                                    </div>

                                    <div style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', marginBottom: 4 }}>
                                        {addr.full_name}
                                    </div>
                                    <div style={{ fontSize: 13, color: '#555', lineHeight: 1.5 }} className="selectable">
                                        {addr.address_line_1}{addr.address_line_2 ? `, ${addr.address_line_2}` : ''}<br />
                                        {addr.city}{addr.state ? `, ${addr.state}` : ''} {addr.postal_code}<br />
                                        {addr.country}
                                    </div>
                                    <div style={{ fontSize: 12, fontWeight: 600, color: '#777', marginTop: 6 }} className="selectable">
                                        📞 {addr.phone}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: 8, marginTop: 16, paddingTop: 12, borderTop: '1px solid #eee' }}>
                                    <button
                                        type="button"
                                        onClick={(e) => openEdit(addr, e)}
                                        style={{
                                            display: 'inline-flex', alignItems: 'center', gap: 6,
                                            padding: '6px 14px', background: '#fff', border: '1px solid #ddd',
                                            borderRadius: 8, fontSize: 12, fontWeight: 600, color: '#333', cursor: 'pointer',
                                            minHeight: 36,
                                        }}
                                    >
                                        <Edit3 size={13} /> Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeleteId(addr.id)}
                                        style={{
                                            display: 'inline-flex', alignItems: 'center', gap: 6,
                                            padding: '6px 14px', background: '#fff', border: '1px solid #fecaca',
                                            borderRadius: 8, fontSize: 12, fontWeight: 600, color: '#ef4444', cursor: 'pointer',
                                            minHeight: 36,
                                        }}
                                    >
                                        <Trash2 size={13} /> Delete
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                )}
            </div>

            {/* Address Form Modal — Portal-Rendered, Responsive Bottom Sheet / Centered Dialog */}
            {mounted && modalOpen && createPortal(
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="address-modal-title"
                    className="account-modal-backdrop"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: isMobile ? 'flex-end' : 'center',
                        justifyContent: 'center',
                        zIndex: 10000,
                        overscrollBehavior: 'contain',
                        boxSizing: 'border-box',
                        padding: isMobile ? 0 : 16,
                    }}
                    onClick={() => {
                        setModalOpen(false);
                        if (triggerBtnRef.current) triggerBtnRef.current.focus();
                    }}
                >
                    <div
                        className="account-modal-container"
                        style={{
                            background: '#fff',
                            borderRadius: isMobile ? '16px 16px 0 0' : 16,
                            width: '100%',
                            maxWidth: isMobile ? '100%' : 500,
                            maxHeight: isMobile
                                ? 'calc(100dvh - env(safe-area-inset-top, 0px) - 16px)'
                                : 'calc(100dvh - 48px)',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            boxShadow: isMobile ? '0 -10px 40px rgba(0,0,0,0.2)' : '0 20px 40px rgba(0,0,0,0.25)',
                            boxSizing: 'border-box',
                            margin: isMobile ? 0 : 'auto',
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Fixed Header */}
                        <div
                            style={{
                                flexShrink: 0,
                                position: 'sticky',
                                top: 0,
                                background: '#fff',
                                zIndex: 10,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '16px 20px',
                                borderBottom: '1px solid #f0f0f0',
                            }}
                        >
                            <h3
                                id="address-modal-title"
                                style={{
                                    fontFamily: "'Outfit', sans-serif",
                                    fontSize: 18,
                                    fontWeight: 700,
                                    margin: 0,
                                    color: '#1a1a1a', // High-contrast title >= 4.5:1
                                }}
                            >
                                {editId ? 'Edit Address' : 'Add New Address'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setModalOpen(false);
                                    if (triggerBtnRef.current) triggerBtnRef.current.focus();
                                }}
                                aria-label="Close address form modal"
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: 8,
                                    minWidth: 44,
                                    minHeight: 44,
                                    borderRadius: 8,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <X size={20} color="#666" />
                            </button>
                        </div>

                        {/* Address Form (Scrollable body + sticky footer) */}
                        <AddressForm
                            mode="account"
                            initialData={form}
                            isEdit={Boolean(editId)}
                            hasExistingAddresses={addresses.length > 0}
                            isSaving={saving}
                            onSubmit={handleAddressSubmit}
                            onCancel={() => {
                                setModalOpen(false);
                                if (triggerBtnRef.current) triggerBtnRef.current.focus();
                            }}
                            serverError={error}
                        />
                    </div>
                </div>,
                document.body
            )}

            {/* Delete Confirmation Dialog */}
            {mounted && deleteId && createPortal(
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="address-delete-title"
                    className="account-modal-backdrop"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 10000,
                        overscrollBehavior: 'contain',
                        padding: 16,
                        boxSizing: 'border-box',
                    }}
                    onClick={() => setDeleteId(null)}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            padding: 28,
                            maxWidth: 380,
                            width: '100%',
                            textAlign: 'center',
                            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                            boxSizing: 'border-box',
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        <Trash2 size={32} color="#ef4444" style={{ marginBottom: 12 }} />
                        <h3 id="address-delete-title" style={{ fontSize: 18, fontWeight: 700, marginBottom: 8, fontFamily: "'Outfit', sans-serif", color: '#1a1a1a' }}>
                            Delete Address?
                        </h3>
                        <p style={{ color: '#666', fontSize: 13, marginBottom: 20 }}>
                            Are you sure you want to remove this delivery address?
                        </p>
                        <div style={{ display: 'flex', gap: 12 }}>
                            <button
                                type="button"
                                onClick={() => setDeleteId(null)}
                                style={{
                                    flex: 1, padding: '11px 0', background: '#f5f5f5', color: '#666',
                                    border: '1px solid #e5e5e5', borderRadius: 8, fontSize: 13, fontWeight: 600,
                                    cursor: 'pointer', fontFamily: "'Inter', sans-serif", minHeight: 44,
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                style={{
                                    flex: 1, padding: '11px 0', background: '#ef4444', color: '#fff',
                                    border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700,
                                    cursor: 'pointer', fontFamily: "'Inter', sans-serif", minHeight: 44,
                                }}
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </motion.div>
    );
}

