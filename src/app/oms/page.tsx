import { redirect } from 'next/navigation';

export default function OmsRedirectPage() {
    const omsUrl = process.env.NEXT_PUBLIC_OMS_URL || (
        process.env.NODE_ENV === 'development'
            ? 'http://localhost:3002/admin'
            : 'https://oms-valleycentia.vercel.app/admin'
    );
    redirect(omsUrl);
}
