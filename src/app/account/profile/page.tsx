'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
    User, Mail, Phone, Calendar, UserCircle, Edit3, Save,
    Check, Eye, EyeOff, Loader2, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import AccountPageHeading from '@/components/account/AccountPageHeading';
import PendingOrdersCancellationCard from '@/components/account/PendingOrdersCancellationCard';

const genderOptions = ['Male', 'Female', 'Other', 'Prefer not to say'];

export default function AccountProfilePage() {
    const { user, profile, updateProfile } = useAuth();

    /* ===== Profile fields ===== */
    const [fullName, setFullName] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [phone, setPhone] = useState('');
    const [dob, setDob] = useState('');
    const [gender, setGender] = useState('');
    const [avatarUrl, setAvatarUrl] = useState('');
    const [profileSaving, setProfileSaving] = useState(false);
    const [profileMsg, setProfileMsg] = useState('');
    const [profileEditing, setProfileEditing] = useState(false);

    /* ===== Password fields ===== */
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [pwSaving, setPwSaving] = useState(false);
    const [pwMsg, setPwMsg] = useState('');

    /* eslint-disable react-hooks/set-state-in-effect */
    useEffect(() => {
        if (profile) {
            setFullName(profile.full_name || user?.fullName || user?.name || '');
            setDisplayName(profile.display_name || profile.full_name || user?.displayName || user?.fullName || user?.name || user?.email?.split('@')[0] || '');
            setPhone(profile.phone || '');
            setDob(profile.date_of_birth || '');
            setGender(profile.gender || '');
            setAvatarUrl(profile.avatar_url || '');
        } else if (user) {
            setFullName(user.fullName || user.name || '');
            setDisplayName(user.displayName || user.fullName || user.name || user.email?.split('@')[0] || '');
        } else if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1') {
            setFullName('Mugdho');
            setDisplayName('Mugdho');
        }
    }, [profile, user]);
    /* eslint-enable react-hooks/set-state-in-effect */

    const handleProfileSave = async () => {
        setProfileSaving(true);
        setProfileMsg('');
        const { error } = await updateProfile({
            full_name: fullName || null,
            display_name: displayName || null,
            phone: phone || null,
            date_of_birth: dob || null,
            gender: gender || null,
            avatar_url: avatarUrl || null,
        });
        setProfileSaving(false);
        if (!error) {
            setProfileEditing(false);
        }
        setProfileMsg(error ? 'Failed to save profile' : 'Profile updated successfully!');
        setTimeout(() => setProfileMsg(''), 3000);
    };

    const handlePasswordChange = async () => {
        if (newPassword.length < 8) {
            setPwMsg('Password must be at least 8 characters');
            return;
        }
        if (newPassword !== confirmPassword) {
            setPwMsg('Passwords do not match');
            return;
        }
        setPwSaving(true);
        setPwMsg('');
        try {
            const res = await fetch('/api/auth/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: newPassword }),
            });
            const data = await res.json();
            setPwSaving(false);
            if (!res.ok) {
                setPwMsg(data.error || 'Failed to update password');
            } else {
                setPwMsg('Password updated successfully!');
                setNewPassword('');
                setConfirmPassword('');
            }
        } catch {
            setPwSaving(false);
            setPwMsg('Failed to update password');
        }
        setTimeout(() => setPwMsg(''), 4000);
    };

    const isDevPreview = process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1';
    if (!user && !isDevPreview) return null;

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <AccountPageHeading title="Profile & Authentication" />

            {/* 1. Personal Information Card */}
            <div style={{
                background: '#fff', borderRadius: 16, padding: '24px 28px',
                border: '1px solid #f0f0f0', marginBottom: 20,
                boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 18, fontWeight: 700, color: '#1a1a1a', margin: 0 }}>
                        Personal Information
                    </h2>
                    {!profileEditing ? (
                        <button
                            type="button"
                            onClick={() => setProfileEditing(true)}
                            style={{
                                display: 'flex', alignItems: 'center', gap: 6,
                                padding: '8px 16px', background: '#f8f8f5', border: '1px solid #e8e8e8',
                                borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#333',
                                cursor: 'pointer', fontFamily: "'Inter', sans-serif",
                            }}
                        >
                            <Edit3 size={14} /> Edit Details
                        </button>
                    ) : (
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => setProfileEditing(false)}
                                style={{
                                    padding: '8px 16px', background: '#f8f8f5', border: '1px solid #e8e8e8',
                                    borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#666',
                                    cursor: 'pointer', fontFamily: "'Inter', sans-serif",
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleProfileSave}
                                disabled={profileSaving}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 6,
                                    padding: '8px 18px', background: '#1a1a1a', border: 'none',
                                    borderRadius: 8, fontSize: 13, fontWeight: 700, color: '#f5c518',
                                    cursor: profileSaving ? 'wait' : 'pointer', fontFamily: "'Inter', sans-serif",
                                }}
                            >
                                {profileSaving ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={13} />}
                                Save Changes
                            </button>
                        </div>
                    )}
                </div>

                {profileMsg && (
                    <div style={{
                        padding: '10px 14px', borderRadius: 8, marginBottom: 18, fontSize: 13, fontWeight: 600,
                        background: profileMsg.includes('Failed') ? 'rgba(239,68,68,0.08)' : 'rgba(34,197,94,0.08)',
                        color: profileMsg.includes('Failed') ? '#ef4444' : '#16a34a',
                        border: `1px solid ${profileMsg.includes('Failed') ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)'}`,
                    }}>
                        {!profileMsg.includes('Failed') && <Check size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />}{profileMsg}
                    </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
                    {/* Full Name */}
                    <FieldRow icon={User} label="Full Name">
                        {profileEditing ? (
                            <input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your full name" style={inlineInput} />
                        ) : (
                            <span style={fieldValue}>{fullName || 'Not provided'}</span>
                        )}
                    </FieldRow>

                    {/* Display Name */}
                    <FieldRow icon={UserCircle} label="Display Name">
                        {profileEditing ? (
                            <input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Display name" style={inlineInput} />
                        ) : (
                            <span style={fieldValue}>{displayName || 'Not provided'}</span>
                        )}
                    </FieldRow>

                    {/* Email (read-only with verified status) */}
                    <FieldRow icon={Mail} label="Email Address">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={fieldValue}>{user?.email || (isDevPreview ? 'preview@valleycentia.com' : 'Not provided')}</span>
                            <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: 3,
                                fontSize: 10, fontWeight: 700, color: '#16a34a',
                                background: 'rgba(22,163,74,0.1)', padding: '2px 6px',
                                borderRadius: 10,
                            }}>
                                <ShieldCheck size={11} /> Verified
                            </span>
                        </div>
                    </FieldRow>

                    {/* Phone */}
                    <FieldRow icon={Phone} label="Phone Number">
                        {profileEditing ? (
                            <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+880 1XXXXXXXXX" style={inlineInput} />
                        ) : (
                            <span style={{ ...fieldValue, color: phone ? '#1a1a1a' : '#aaa' }}>{phone || 'Not provided'}</span>
                        )}
                    </FieldRow>

                    {/* Date of Birth */}
                    <FieldRow icon={Calendar} label="Date of Birth">
                        {profileEditing ? (
                            <input type="date" value={dob} onChange={e => setDob(e.target.value)} style={inlineInput} />
                        ) : (
                            <span style={{ ...fieldValue, color: dob ? '#1a1a1a' : '#aaa' }}>
                                {dob ? new Date(dob).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Not provided'}
                            </span>
                        )}
                    </FieldRow>

                    {/* Gender */}
                    <FieldRow icon={User} label="Gender">
                        {profileEditing ? (
                            <select value={gender} onChange={e => setGender(e.target.value)} style={{ ...inlineInput, cursor: 'pointer' }}>
                                <option value="">Select gender</option>
                                {genderOptions.map(g => <option key={g} value={g}>{g}</option>)}
                            </select>
                        ) : (
                            <span style={{ ...fieldValue, color: gender ? '#1a1a1a' : '#aaa' }}>{gender || 'Not specified'}</span>
                        )}
                    </FieldRow>
                </div>
            </div>

            {/* 2. Pending Orders & Cancellation Requests */}
            <PendingOrdersCancellationCard />

            {/* 3. Security & Password Card */}
            <div style={{
                background: '#fff', borderRadius: 16, padding: '24px 28px',
                border: '1px solid #f0f0f0', marginBottom: 20,
                boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            }}>
                <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 18, fontWeight: 700, color: '#1a1a1a', marginBottom: 6 }}>
                    Change Password
                </h2>
                <p style={{ fontSize: 13, color: '#777', margin: '0 0 18px' }}>
                    Ensure your account is using a long, secure password.
                </p>

                {pwMsg && (
                    <div style={{
                        padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13, fontWeight: 600,
                        background: pwMsg.includes('successfully') ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
                        color: pwMsg.includes('successfully') ? '#16a34a' : '#ef4444',
                        border: `1px solid ${pwMsg.includes('successfully') ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
                    }}>
                        {pwMsg}
                    </div>
                )}

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void handlePasswordChange();
                    }}
                    autoComplete="on"
                >
                    {/* Hidden username input for browser & password-manager credential pairing */}
                    <input
                        type="text"
                        name="username"
                        autoComplete="username"
                        value={user?.email || (isDevPreview ? 'preview@valleycentia.com' : '')}
                        readOnly
                        tabIndex={-1}
                        aria-hidden="true"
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
                    />

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, maxWidth: 640 }}>
                        <div>
                            <label htmlFor="new_password" style={formLabel}>New Password</label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    id="new_password"
                                    name="new_password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={e => setNewPassword(e.target.value)}
                                    placeholder="Minimum 8 characters"
                                    style={{ ...formInput, paddingRight: 40 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    style={{
                                        position: 'absolute', right: 10, top: '50%',
                                        transform: 'translateY(-50%)', background: 'none', border: 'none',
                                        cursor: 'pointer', padding: 4,
                                    }}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                >
                                    {showPassword ? <EyeOff size={16} color="#999" /> : <Eye size={16} color="#999" />}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="confirm_password" style={formLabel}>Confirm New Password</label>
                            <input
                                id="confirm_password"
                                name="confirm_password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                placeholder="Re-enter password"
                                style={formInput}
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={pwSaving || !newPassword}
                        style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                            marginTop: 18, padding: '10px 24px', background: '#1a1a1a', border: 'none',
                            borderRadius: 10, fontSize: 13, fontWeight: 700, color: '#f5c518',
                            cursor: pwSaving || !newPassword ? 'not-allowed' : 'pointer',
                            opacity: pwSaving || !newPassword ? 0.5 : 1,
                            fontFamily: "'Inter', sans-serif",
                        }}
                    >
                        {pwSaving ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                        {pwSaving ? 'Updating...' : 'Update Password'}
                    </button>
                </form>
            </div>

            {/* 3. Account Meta Info */}
            <div style={{
                background: '#fff', borderRadius: 16, padding: '20px 28px',
                border: '1px solid #f0f0f0',
                boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            }}>
                <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: 16, fontWeight: 700, color: '#1a1a1a', marginBottom: 12 }}>
                    Account Metadata
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <div style={{ padding: '10px 14px', background: '#fafafa', borderRadius: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 }}>Member Since</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#1a1a1a', marginTop: 2 }}>
                            {new Date(user?.createdAt || new Date()).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                        </div>
                    </div>
                    <div style={{ padding: '10px 14px', background: '#fafafa', borderRadius: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 }}>Account Status</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#16a34a', marginTop: 2 }}>Active</div>
                    </div>
                </div>
            </div>
        </motion.div>
    );
}

function FieldRow({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '12px 16px', background: '#fafafa', borderRadius: 12,
            border: '1px solid #f2f2f2',
        }}>
            <Icon size={18} color="#888" style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
                <div style={{ marginTop: 2 }}>{children}</div>
            </div>
        </div>
    );
}

const fieldValue: React.CSSProperties = {
    fontSize: 14, fontWeight: 600, color: '#1a1a1a',
};

const inlineInput: React.CSSProperties = {
    width: '100%', padding: '6px 10px', background: '#fff',
    border: '1px solid #dcdcdc', borderRadius: 6, color: '#1a1a1a',
    fontSize: 14, fontWeight: 500, outline: 'none', fontFamily: "'Inter', sans-serif",
};

const formLabel: React.CSSProperties = {
    display: 'block', fontSize: 11, fontWeight: 700, color: '#666',
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6,
};

const formInput: React.CSSProperties = {
    width: '100%', padding: '10px 14px', background: '#fafafa',
    border: '1px solid #e0e0e0', borderRadius: 8, color: '#1a1a1a',
    fontSize: 14, fontFamily: "'Inter', sans-serif", outline: 'none',
};
