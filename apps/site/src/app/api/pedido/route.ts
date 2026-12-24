import Stripe from 'stripe';

import { parseOrder } from '@/lib/order';
import { createPix, pixStatus } from '@/lib/pix';
import { currentMode } from '@/lib/store';

const failure = (message: string, status: number) => Response.json({ message }, { status });

/** Freio simples contra robô: por processo, então vale por instância do servidor. */
const recent = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
function tooMany(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  recent.set(ip, hits);
  return hits.length > 10;
}

export async function POST(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const mode = currentMode();
  if (!key || mode === 'demo' || mode === 'closed') {
    return failure('As vendas ainda não abriram.', 503);
  }
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local')) {
    return failure('Muitas tentativas. Espere alguns minutos e tente de novo.', 429);
  }
  const parsed = parseOrder(await request.json().catch(() => null), { sandbox: mode === 'test' });
  if (!parsed.ok) return Response.json({ errors: parsed.errors }, { status: 422 });
  try {
    return Response.json(await createPix(new Stripe(key), parsed.order));
  } catch (error) {
    // Só o tipo e o código: a mensagem da Stripe pode trazer dado do cliente.
    const e = error instanceof Stripe.errors.StripeError ? `${error.type} ${error.code}` : error;
    console.error('Falha ao criar o Pix:', e);
    return failure('Não foi possível gerar o Pix. Nada foi cobrado. Tente de novo.', 502);
  }
}

export async function GET(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!key || !/^pi_\w+$/.test(id)) return failure('Pedido não encontrado.', 404);
  try {
    return Response.json({ status: await pixStatus(new Stripe(key), id) });
  } catch {
    return failure('Não foi possível consultar o pagamento agora.', 502);
  }
}
