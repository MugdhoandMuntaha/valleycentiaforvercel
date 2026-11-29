'use client';

import React, { useState, useId, useRef } from 'react';
import { MapPin, Loader2, Check, Home, Briefcase, Tag } from 'lucide-react';
import type { AddressFormData } from '@/lib/db/queries/types';
import {
    normalizeBdPhone,
    isValidBdPhone,
    isValidEmail,
    buildFullAddressString,
    parseLabelOption,
    validateAndCleanLabel,
    serializeAddressInitialData,
} from './addressUtils';

export { normalizeBdPhone, isValidBdPhone, isValidEmail, buildFullAddressString, parseLabelOption, validateAndCleanLabel, serializeAddressInitialData };

export interface AddressFormProps {
    mode: 'checkout' | 'account';
    initialData?: Partial<AddressFormData>;
    isEdit?: boolean;
    hasExistingAddresses?: boolean;
    isSaving?: boolean;
    onChange?: (patch: Partial<AddressFormData>) => void;
    onSubmit: (data: AddressFormData) => Promise<{ id?: string | null; error?: string | null } | void>;
    onCancel?: () => void;
    submitLabel?: string;
    serverError?: string | null;
}

export default function AddressForm({
    mode,
    initialData,
    isEdit = false,
    hasExistingAddresses = true,
    isSaving = false,
    onChange,
    onSubmit,
    onCancel,
    submitLabel,
    serverError,
}: AddressFormProps) {
    const idPrefix = useId();

    // If account has 0 existing addresses and this is a new address, default must be true & locked
    const isFirstAddress = mode === 'account' && !hasExistingAddresses && !isEdit;

    // Concatenate any legacy line2 or postal code if editing an older address
    const buildInitialFullAddress = (): string => {
        if (!initialData) return '';
        return buildFullAddressString(
            initialData.address_line_1,
            initialData.address_line_2,
            initialData.postal_code
        );
    };

    const initialParsedLabel = parseLabelOption(initialData?.label);
    const initialSnapshot = serializeAddressInitialData(initialData);
    const [prevInitialSnapshot, setPrevInitialSnapshot] = useState(initialSnapshot);
    const [labelOption, setLabelOption] = useState<'Home' | 'Office' | 'Custom'>(initialParsedLabel.option);
    const [customLabelText, setCustomLabelText] = useState(initialParsedLabel.customText);
    const customInputRef = useRef<HTMLInputElement>(null);

    const [fullName, setFullName] = useState(initialData?.full_name || '');
    const [phone, setPhone] = useState(initialData?.phone || '');
    const [email, setEmail] = useState(initialData?.email || '');
    const [district, setDistrict] = useState(initialData?.state || '');
    const [city, setCity] = useState(initialData?.city || '');
    const [fullAddress, setFullAddress] = useState(buildInitialFullAddress());
    const [isDefault, setIsDefault] = useState(isFirstAddress ? true : Boolean(initialData?.is_default));

    const [detectingLocation, setDetectingLocation] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    // Adjust state during render only if initialData's actual field values changed
    if (initialSnapshot !== prevInitialSnapshot) {
        setPrevInitialSnapshot(initialSnapshot);
        const parsed = parseLabelOption(initialData?.label);
        setLabelOption(parsed.option);
        setCustomLabelText(parsed.customText);
        setFullName(initialData?.full_name || '');
        setPhone(initialData?.phone || '');
        setEmail(initialData?.email || '');
        setDistrict(initialData?.state || '');
        setCity(initialData?.city || '');
        setFullAddress(buildInitialFullAddress());
        if (mode === 'account') {
            setIsDefault(isFirstAddress ? true : Boolean(initialData?.is_default));
        }
    }

    const handleSelectLabelOption = (opt: 'Home' | 'Office' | 'Custom') => {
        setLabelOption(opt);
        if (opt !== 'Custom') {
            setCustomLabelText('');
        } else {
            setTimeout(() => {
                if (customInputRef.current) {
                    customInputRef.current.focus();
                }
            }, 60);
        }
    };

    const handleDetectLocation = () => {
        if (typeof window !== 'undefined' && !window.isSecureContext) {
            setLocalError('Auto-detect requires a secure (HTTPS) connection on mobile devices. Please enter address details manually or use HTTPS.');
            return;
        }
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setLocalError('Geolocation is not supported by your browser. Please enter details manually.');
            return;
        }

        setDetectingLocation(true);
        setLocalError(null);

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                try {
                    const res = await fetch(`/api/geocode?lat=${latitude}&lon=${longitude}`);
                    if (!res.ok) {
                        throw new Error(`Reverse geocode failed with status ${res.status}`);
                    }
                    const data = await res.json();

                    if (data && data.address) {
                        const addr = data.address;
                        const road = addr.road || addr.street || '';
                        const suburb = addr.suburb || addr.neighbourhood || addr.village || addr.town || '';
                        const detectedCity = addr.city || addr.town || addr.village || addr.municipality || addr.county || '';
                        const detectedDistrict = (addr.state_district || addr.county || addr.state || '')
                            .replace(/\b(District|Division)\b/gi, '')
                            .trim();

                        const line1 = [road, suburb].filter(Boolean).join(', ') || detectedCity;

                        const patch: Partial<AddressFormData> = {};
                        if (line1) {
                            setFullAddress(line1);
                            patch.address_line_1 = line1;
                            patch.address_line_2 = '';
                            patch.postal_code = '';
                        }
                        if (detectedCity) {
                            setCity(detectedCity);
                            patch.city = detectedCity;
                        }
                        if (detectedDistrict) {
                            setDistrict(detectedDistrict);
                            patch.state = detectedDistrict;
                        }
                        if (Object.keys(patch).length > 0) {
                            onChange?.(patch);
                        }
                    } else {
                        setLocalError('Could not retrieve exact address details for your coordinates. Please enter manually.');
                    }
                } catch {
                    setLocalError('Failed to fetch address automatically. Please enter your location details manually.');
                } finally {
                    setDetectingLocation(false);
                }
            },
            (err) => {
                let msg = 'Geolocation access denied. Please fill in your address details manually.';
                if (err.code === 2) {
                    msg = 'Location information is currently unavailable. Please enter details manually.';
                } else if (err.code === 3) {
                    msg = 'Location detection timed out. Please enter details manually.';
                }
                setLocalError(msg);
                setDetectingLocation(false);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLocalError(null);

        const trimmedName = fullName.trim();
        const trimmedPhone = phone.trim();
        const trimmedEmail = email.trim();
        const trimmedDistrict = district.trim();
        const trimmedCity = city.trim();
        const trimmedAddress = fullAddress.trim();

        if (!trimmedName || !trimmedPhone || !trimmedDistrict || !trimmedCity || !trimmedAddress) {
            setLocalError('Please fill all required fields marked with *');
            return;
        }

        if (!isValidBdPhone(trimmedPhone)) {
            setLocalError('Please enter a valid 11-digit mobile number (e.g. 017XXXXXXXX).');
            return;
        }

        if (trimmedEmail && !isValidEmail(trimmedEmail)) {
            setLocalError('Please enter a valid email address or leave it blank.');
            return;
        }

        let resolvedLabel = initialData?.label || 'Home';
        if (mode === 'account') {
            const labelRes = validateAndCleanLabel(labelOption, customLabelText);
            if (!labelRes.valid) {
                setLocalError(labelRes.error || 'Please provide a valid label.');
                if (customInputRef.current) customInputRef.current.focus();
                return;
            }
            resolvedLabel = labelRes.label;
        }

        const normalizedPhone = normalizeBdPhone(trimmedPhone);

        const payload: AddressFormData = {
            label: resolvedLabel,
            full_name: trimmedName,
            phone: normalizedPhone,
            email: trimmedEmail || null,
            address_line_1: trimmedAddress,
            address_line_2: initialData?.address_line_2 || '',
            city: trimmedCity,
            state: trimmedDistrict, // District mapped to state
            postal_code: initialData?.postal_code || '',
            country: initialData?.country || 'Bangladesh',
            landmark: initialData?.landmark || '',
            is_default: isFirstAddress ? true : isDefault,
        };

        const res = await onSubmit(payload);
        if (res && res.error) {
            setLocalError(res.error);
        }
    };

    const displayedError = localError || serverError;

    const defaultSubmitLabel = mode === 'checkout'
        ? 'Save & Use'
        : (isEdit ? 'Update Address' : 'Save Address');

    const formFields = (
        <>
            {displayedError && (
                <div
                    role="alert"
                    aria-live="polite"
                    className="co-error"
                    style={{
                        background: 'rgba(239,68,68,0.07)',
                        color: '#ef4444',
                        border: '1px solid rgba(239,68,68,0.2)',
                        borderRadius: 8,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 14,
                    }}
                >
                    {displayedError}
                </div>
            )}

            {/* Auto Detect Location Button */}
            <button
                type="button"
                disabled={detectingLocation || isSaving}
                onClick={handleDetectLocation}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    width: '100%',
                    padding: 12,
                    background: '#fafafa',
                    border: '1.5px solid #e0e0e0',
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#1a1a1a',
                    cursor: detectingLocation || isSaving ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s ease',
                    fontFamily: "'Inter', sans-serif",
                    marginBottom: 14,
                    minHeight: 44,
                }}
                onMouseEnter={e => {
                    if (!detectingLocation && !isSaving) {
                        e.currentTarget.style.background = '#f0f0f0';
                        e.currentTarget.style.borderColor = '#ccc';
                    }
                }}
                onMouseLeave={e => {
                    if (!detectingLocation && !isSaving) {
                        e.currentTarget.style.background = '#fafafa';
                        e.currentTarget.style.borderColor = '#e0e0e0';
                    }
                }}
            >
                {detectingLocation ? (
                    <>
                        <Loader2 size={16} className="co-spinner" style={{ animation: 'spin 1s linear infinite' }} />
                        <span>Detecting Exact Address...</span>
                    </>
                ) : (
                    <>
                        <MapPin size={16} color="#d4a300" />
                        <span>Auto Detect My Location</span>
                    </>
                )}
            </button>

            {/* Address Label Selector (Account Mode Only) */}
            {mode === 'account' && (
                <div className="co-form-field" style={{ marginBottom: 14 }}>
                    <label
                        id={`${idPrefix}-label-group`}
                        className="co-label"
                        style={{
                            display: 'block',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#666',
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                            marginBottom: 6,
                        }}
                    >
                        Address Label
                    </label>
                    <div
                        role="radiogroup"
                        aria-labelledby={`${idPrefix}-label-group`}
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: 8,
                            marginBottom: labelOption === 'Custom' ? 8 : 0,
                        }}
                    >
                        {(['Home', 'Office', 'Custom'] as const).map((opt) => {
                            const isSelected = labelOption === opt;
                            const Icon = opt === 'Home' ? Home : opt === 'Office' ? Briefcase : Tag;
                            return (
                                <button
                                    key={opt}
                                    type="button"
                                    role="radio"
                                    aria-checked={isSelected}
                                    onClick={() => handleSelectLabelOption(opt)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 6,
                                        padding: '10px 8px',
                                        minHeight: 44,
                                        borderRadius: 8,
                                        border: isSelected ? '1.5px solid #1a1a1a' : '1px solid #dcdcdc',
                                        background: isSelected ? '#1a1a1a' : '#fafafa',
                                        color: isSelected ? '#ffffff' : '#333333',
                                        fontSize: 14,
                                        fontWeight: isSelected ? 700 : 500,
                                        cursor: 'pointer',
                                        fontFamily: "'Inter', sans-serif",
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <Icon size={14} color={isSelected ? '#ffffff' : '#666666'} />
                                    <span>{opt}</span>
                                </button>
                            );
                        })}
                    </div>

                    {labelOption === 'Custom' && (
                        <div style={{ marginTop: 8 }}>
                            <label
                                htmlFor={`${idPrefix}-custom-label`}
                                className="sr-only"
                            >
                                Custom Address Label
                            </label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    ref={customInputRef}
                                    id={`${idPrefix}-custom-label`}
                                    type="text"
                                    maxLength={20}
                                    value={customLabelText}
                                    onChange={e => setCustomLabelText(e.target.value)}
                                    placeholder="Enter a label"
                                    required
                                    style={{
                                        width: '100%',
                                        padding: '10px 52px 10px 12px',
                                        background: '#fff',
                                        border: '1px solid #dcdcdc',
                                        borderRadius: 8,
                                        fontSize: 16,
                                        fontFamily: "'Inter', sans-serif",
                                        color: '#1a1a1a',
                                        boxSizing: 'border-box',
                                        outline: 'none',
                                    }}
                                />
                                <span
                                    style={{
                                        position: 'absolute',
                                        right: 12,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: customLabelText.length >= 20 ? '#ef4444' : '#999',
                                        pointerEvents: 'none',
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {customLabelText.length}/20
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Full Name */}
            <div className="co-form-field" style={{ marginBottom: 12 }}>
                <label
                    htmlFor={`${idPrefix}-fullname`}
                    className="co-label"
                    style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#666',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        marginBottom: 4,
                    }}
                >
                    Full Name *
                </label>
                <input
                    id={`${idPrefix}-fullname`}
                    type="text"
                    value={fullName}
                    onChange={e => { const val = e.target.value; setFullName(val); onChange?.({ full_name: val }); }}
                    className="co-input"
                    placeholder="Your full name"
                    autoComplete="name"
                    required
                    style={{
                        width: '100%',
                        padding: '10px 12px',
                        background: '#fff',
                        border: '1px solid #dcdcdc',
                        borderRadius: 8,
                        fontSize: 16,
                        fontFamily: "'Inter', sans-serif",
                        color: '#1a1a1a',
                        boxSizing: 'border-box',
                        outline: 'none',
                    }}
                />
            </div>

            {/* Phone Number */}
            <div className="co-form-field" style={{ marginBottom: 12 }}>
                <label
                    htmlFor={`${idPrefix}-phone`}
                    className="co-label"
                    style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#666',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        marginBottom: 4,
                    }}
                >
                    Phone Number *
                </label>
                <input
                    id={`${idPrefix}-phone`}
                    type="tel"
                    value={phone}
                    onChange={e => { const val = e.target.value; setPhone(val); onChange?.({ phone: val }); }}
                    className="co-input"
                    placeholder="017XXXXXXXX"
                    autoComplete="tel"
                    required
                    style={{
                        width: '100%',
                        padding: '10px 12px',
                        background: '#fff',
                        border: '1px solid #dcdcdc',
                        borderRadius: 8,
                        fontSize: 16,
                        fontFamily: "'Inter', sans-serif",
                        color: '#1a1a1a',
                        boxSizing: 'border-box',
                        outline: 'none',
                    }}
                />
            </div>

            {/* Email Address (Optional) */}
            <div className="co-form-field" style={{ marginBottom: 12 }}>
                <label
                    htmlFor={`${idPrefix}-email`}
                    className="co-label"
                    style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#666',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        marginBottom: 4,
                    }}
                >
                    Email Address (Optional)
                </label>
                <input
                    id={`${idPrefix}-email`}
                    type="email"
                    value={email}
                    onChange={e => { const val = e.target.value; setEmail(val); onChange?.({ email: val }); }}
                    className="co-input"
                    placeholder="you@example.com"
                    autoComplete="email"
                    style={{
                        width: '100%',
                        padding: '10px 12px',
                        background: '#fff',
                        border: '1px solid #dcdcdc',
                        borderRadius: 8,
                        fontSize: 16,
                        fontFamily: "'Inter', sans-serif",
                        color: '#1a1a1a',
                        boxSizing: 'border-box',
                        outline: 'none',
                    }}
                />
            </div>

            {/* District & City */}
            <div
                className="co-form-grid"
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: 12,
                    marginBottom: 12,
                }}
            >
                <div>
                    <label
                        htmlFor={`${idPrefix}-district`}
                        className="co-label"
                        style={{
                            display: 'block',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#666',
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                            marginBottom: 4,
                        }}
                    >
                        District *
                    </label>
                    <input
                        id={`${idPrefix}-district`}
                        type="text"
                        value={district}
                        onChange={e => { const val = e.target.value; setDistrict(val); onChange?.({ state: val }); }}
                        className="co-input"
                        placeholder="District"
                        required
                        style={{
                            width: '100%',
                            padding: '10px 12px',
                            background: '#fff',
                            border: '1px solid #dcdcdc',
                            borderRadius: 8,
                            fontSize: 16,
                            fontFamily: "'Inter', sans-serif",
                            color: '#1a1a1a',
                            boxSizing: 'border-box',
                            outline: 'none',
                        }}
                    />
                </div>
                <div>
                    <label
                        htmlFor={`${idPrefix}-city`}
                        className="co-label"
                        style={{
                            display: 'block',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#666',
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                            marginBottom: 4,
                        }}
                    >
                        City *
                    </label>
                    <input
                        id={`${idPrefix}-city`}
                        type="text"
                        value={city}
                        onChange={e => { const val = e.target.value; setCity(val); onChange?.({ city: val }); }}
                        className="co-input"
                        placeholder="City"
                        required
                        style={{
                            width: '100%',
                            padding: '10px 12px',
                            background: '#fff',
                            border: '1px solid #dcdcdc',
                            borderRadius: 8,
                            fontSize: 16,
                            fontFamily: "'Inter', sans-serif",
                            color: '#1a1a1a',
                            boxSizing: 'border-box',
                            outline: 'none',
                        }}
                    />
                </div>
            </div>

            {/* Full Address */}
            <div className="co-form-field" style={{ marginBottom: 14 }}>
                <label
                    htmlFor={`${idPrefix}-fulladdress`}
                    className="co-label"
                    style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#666',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        marginBottom: 4,
                    }}
                >
                    Full Address *
                </label>
                <input
                    id={`${idPrefix}-fulladdress`}
                    type="text"
                    value={fullAddress}
                    onChange={e => { const val = e.target.value; setFullAddress(val); onChange?.({ address_line_1: val, address_line_2: '', postal_code: '' }); }}
                    className="co-input"
                    placeholder="e.g. Village: X, Post: Y, House: Z"
                    required
                    style={{
                        width: '100%',
                        padding: '10px 12px',
                        background: '#fff',
                        border: '1px solid #dcdcdc',
                        borderRadius: 8,
                        fontSize: 16,
                        fontFamily: "'Inter', sans-serif",
                        color: '#1a1a1a',
                        boxSizing: 'border-box',
                        outline: 'none',
                    }}
                />
            </div>

            {/* Mode-Specific: Default Delivery Checkbox in Account Mode */}
            {mode === 'account' && (
                <label
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 14px',
                        background: '#fafafa',
                        borderRadius: 8,
                        cursor: isFirstAddress ? 'not-allowed' : 'pointer',
                        marginBottom: 16,
                        border: '1px solid #ededed',
                        opacity: isFirstAddress ? 0.8 : 1,
                    }}
                >
                    <input
                        type="checkbox"
                        checked={isFirstAddress ? true : isDefault}
                        disabled={isFirstAddress}
                        onChange={e => setIsDefault(e.target.checked)}
                        style={{ width: 16, height: 16, accentColor: '#1a1a1a' }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#333' }}>
                        Set as default delivery address {isFirstAddress && '(first address is default)'}
                    </span>
                </label>
            )}
        </>
    );

    return (
        <form
            onSubmit={handleSubmit}
            className="co-address-shared-form"
            noValidate
            style={mode === 'account' ? {
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                minHeight: 0,
                flex: '1 1 auto',
                overflow: 'hidden',
            } : undefined}
        >
            {mode === 'account' ? (
                <div
                    className="address-form-body"
                    data-modal-body="true"
                    style={{
                        flex: '1 1 auto',
                        overflowY: 'auto',
                        overscrollBehavior: 'contain',
                        WebkitOverflowScrolling: 'touch',
                        minHeight: 0,
                        padding: '16px 20px',
                    }}
                >
                    {formFields}
                </div>
            ) : (
                formFields
            )}

            {/* Action Buttons: Sticky footer in account modal, inline in checkout */}
            <div
                className={mode === 'account' ? 'address-form-footer' : 'co-form-actions'}
                style={mode === 'account' ? {
                    flexShrink: 0,
                    position: 'sticky',
                    bottom: 0,
                    background: '#ffffff',
                    borderTop: '1px solid #f0f0f0',
                    padding: '14px 20px calc(14px + env(safe-area-inset-bottom, 0px))',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    zIndex: 10,
                    width: '100%',
                    boxSizing: 'border-box',
                } : {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    marginTop: 4,
                }}
            >
                <button
                    type="submit"
                    disabled={isSaving || detectingLocation}
                    className="co-submit-btn"
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: mode === 'checkout' ? '10px 20px' : '12px 24px',
                        background: '#1a1a1a',
                        color: mode === 'checkout' ? '#f5c518' : '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 700,
                        cursor: isSaving || detectingLocation ? 'not-allowed' : 'pointer',
                        fontFamily: "'Inter', sans-serif",
                        minHeight: 44,
                        width: mode === 'checkout' ? 'fit-content' : '100%',
                        flex: mode === 'account' ? 1 : undefined,
                        transition: 'background-color 0.18s ease',
                    }}
                >
                    {isSaving ? (
                        <>
                            <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
                            <span>Saving...</span>
                        </>
                    ) : (
                        <>
                            <Check size={15} />
                            <span>{submitLabel || defaultSubmitLabel}</span>
                        </>
                    )}
                </button>

                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={isSaving}
                        style={{
                            padding: '12px 18px',
                            background: '#fff',
                            border: '1px solid #ddd',
                            borderRadius: 8,
                            fontSize: 14,
                            fontWeight: 600,
                            color: '#555',
                            cursor: isSaving ? 'not-allowed' : 'pointer',
                            minHeight: 44,
                        }}
                    >
                        Cancel
                    </button>
                )}
            </div>
        </form>
    );
}
