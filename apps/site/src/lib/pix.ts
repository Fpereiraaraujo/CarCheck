import type Stripe from 'stripe';

import type { Order } from './order';
import { SCANNER, totalCents } from './store';

/** Tempo para pagar antes de o código vencer. */
export const PIX_SECONDS = 30 * 60;

export interface PixCharge {
  id: string;
  totalCents: number;
  code: string;
  qrUrl: string;
  /** Milissegundos desde 1970. */
  expiresAt: number;
}

export type PaymentStatus = 'waiting' | 'paid' | 'expired';

/**
 * Cria a cobrança já com o QR Code. O pedido inteiro (entrega, telefone, quantidade) fica no
 * pagamento, no painel da Stripe: o site não guarda dados de cliente.
 */
export async function createPix(stripe: Stripe, order: Order): Promise<PixCharge> {
  const amount = totalCents(order.quantity);
  const intent = await stripe.paymentIntents.create(
    {
      amount,
      currency: 'brl',
      confirm: true,
      allowed_payment_method_types: ['pix'],
      payment_method_data: {
        type: 'pix',
        billing_details: { name: order.name, email: order.email, tax_id: order.cpf },
      },
      payment_method_options: { pix: { expires_after_seconds: PIX_SECONDS } },
      description: `${order.quantity} × ${SCANNER.name}`,
      receipt_email: order.email,
      shipping: {
        name: order.name,
        phone: `+55${order.phone}`,
        address: {
          line1: `${order.street}, ${order.number}`,
          line2: [order.complement, order.district].filter(Boolean).join(' - '),
          city: order.city,
          state: order.state,
          postal_code: order.cep,
          country: 'BR',
        },
      },
      metadata: { produto: 'scanner', quantidade: String(order.quantity) },
    },
    { idempotencyKey: `pedido-${order.attempt}` },
  );
  const qr = intent.next_action?.pix_display_qr_code;
  if (!qr?.data || !qr.image_url_svg || !qr.expires_at) {
    throw new Error(`Pix sem QR Code (${intent.id}, ${intent.status})`);
  }
  return {
    id: intent.id,
    totalCents: amount,
    code: qr.data,
    qrUrl: qr.image_url_svg,
    expiresAt: qr.expires_at * 1000,
  };
}

export async function pixStatus(stripe: Stripe, id: string): Promise<PaymentStatus> {
  const { status } = await stripe.paymentIntents.retrieve(id);
  if (status === 'succeeded') return 'paid';
  return status === 'requires_action' || status === 'processing' ? 'waiting' : 'expired';
}
