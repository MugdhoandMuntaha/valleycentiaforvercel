import { NextRequest, NextResponse } from 'next/server';
import { OrderService } from '@/lib/services/order.service';

/**
 * Controller: SSLCommerz Payment Success & IPN Webhook Handler
 * Always uses HTTP 303 See Other for browser redirects after gateway POST callbacks.
 */
export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData();
        const tran_id = formData.get('tran_id') as string;
        const val_id = (formData.get('val_id') as string) || null;
        const status = (formData.get('status') as string) || '';

        if (!tran_id) {
            return NextResponse.redirect(new URL('/checkout/fail', req.url), { status: 303 });
        }

        const result = await OrderService.confirmOnlinePayment({
            tran_id,
            val_id,
            status,
        });

        if (result.success && result.orderNumber) {
            return NextResponse.redirect(
                new URL(`/checkout/success?order=${encodeURIComponent(result.orderNumber)}`, req.url),
                { status: 303 }
            );
        }

        return NextResponse.redirect(new URL('/checkout/fail', req.url), { status: 303 });
    } catch (err) {
        console.error('[PaymentSuccessControllerError]', err);
        return NextResponse.redirect(new URL('/checkout/fail', req.url), { status: 303 });
    }
}
