import { redirect } from 'next/navigation';

export default function OmsRedirectPage() {
    const omsUrl = process.env.NEXT_PUBLIC_OMS_URL || 'http://localhost:3002/admin';
    redirect(omsUrl);
}
