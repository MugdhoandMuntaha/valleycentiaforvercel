/**
 * Address utility functions for Bangladesh phone numbers, email validation,
 * and legacy address string composition.
 */

/**
 * Normalizes Bangladesh phone number to +880 format if valid, or preserves input for user correction.
 */
export function normalizeBdPhone(phone: string): string {
    const cleaned = phone.replace(/[\s\-()]/g, '');
    if (/^01[3-9]\d{8}$/.test(cleaned)) {
        return `+88${cleaned}`;
    }
    if (/^8801[3-9]\d{8}$/.test(cleaned)) {
        return `+${cleaned}`;
    }
    if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
        return cleaned;
    }
    return phone;
}

export function isValidBdPhone(phone: string): boolean {
    const cleaned = phone.replace(/[\s\-()]/g, '');
    return /^(\+?880|0)?1[3-9]\d{8}$/.test(cleaned);
}

export function isValidEmail(email: string): boolean {
    if (!email || !email.trim()) return true; // optional
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Concatenates legacy line2 or postal code if editing an older address so no existing data is lost.
 */
export function buildFullAddressString(line1?: string | null, line2?: string | null, postalCode?: string | null): string {
    const parts = [line1 || ''];
    if (line2 && line1 && !line1.includes(line2)) {
        parts.push(line2);
    }
    if (postalCode && line1 && !line1.includes(postalCode)) {
        parts.push(postalCode);
    }
    return parts.filter(Boolean).join(', ');
}

/**
 * Resolves initial label option: 'Home', 'Office', or 'Custom'.
 * Any non-empty string other than 'Home' and 'Office' is classified as 'Custom'.
 */
export function parseLabelOption(label?: string | null): { option: 'Home' | 'Office' | 'Custom'; customText: string } {
    if (!label || label === 'Home') {
        return { option: 'Home', customText: '' };
    }
    if (label === 'Office') {
        return { option: 'Office', customText: '' };
    }
    return { option: 'Custom', customText: label };
}

/**
 * Validates and sanitizes a label.
 * Home -> 'Home'
 * Office -> 'Office'
 * Custom -> trimmed string without HTML tags, 1 to 20 characters.
 */
export function validateAndCleanLabel(
    option: 'Home' | 'Office' | 'Custom',
    customText?: string
): { valid: boolean; label: string; error?: string } {
    if (option === 'Home') return { valid: true, label: 'Home' };
    if (option === 'Office') return { valid: true, label: 'Office' };

    const sanitized = (customText || '')
        .replace(/<[^>]*>/g, '') // strip HTML tags
        .trim();

    if (!sanitized) {
        return { valid: false, label: '', error: 'Please enter a custom label name.' };
    }

    if (sanitized.length > 20) {
        return { valid: false, label: '', error: 'Custom label cannot exceed 20 characters.' };
    }

    return { valid: true, label: sanitized };
}

export interface SerializableAddressFields {
    label?: string | null;
    full_name?: string | null;
    phone?: string | null;
    email?: string | null;
    address_line_1?: string | null;
    address_line_2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
    landmark?: string | null;
    is_default?: boolean | null;
}

/**
 * Produces a deterministic value snapshot of initial address data so parent
 * re-renders with new object references do not spuriously reset form state.
 */
export function serializeAddressInitialData(data?: SerializableAddressFields): string {
    if (!data) return '';
    return JSON.stringify({
        label: data.label ?? '',
        full_name: data.full_name ?? '',
        phone: data.phone ?? '',
        email: data.email ?? '',
        address_line_1: data.address_line_1 ?? '',
        address_line_2: data.address_line_2 ?? '',
        city: data.city ?? '',
        state: data.state ?? '',
        postal_code: data.postal_code ?? '',
        country: data.country ?? '',
        landmark: data.landmark ?? '',
        is_default: Boolean(data.is_default),
    });
}


