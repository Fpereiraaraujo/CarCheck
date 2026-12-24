import Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';

import { isCpf, parseOrder } from '../src/lib/order';
import { createPix, pixStatus } from '../src/lib/pix';
import { currentMode, SETTINGS, storeMode, totalCents } from '../src/lib/store';

const form = {
  attempt: '5f0c2a4e-9d57-4c0e-8d0e-3a1b2c3d4e5f',
  quantity: 2,
  name: ' Maria  da Silva ',
  email: 'Maria@Example.com',
  cpf: '529.982.247-25',
  phone: '(11) 91234-5678',
  cep: '01310-100',
  street: 'Avenida Paulista',
  number: '1000',
  complement: 'Apto 12',
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
};

function fakeStripe(reply: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
  });
  const stripe = new Stripe('sk_test_x', {
    httpClient: Stripe.createFetchHttpClient(fetchFn as unknown as typeof fetch),
  });
  return { stripe, calls };
}

describe('pedido', () => {
  it('aceita um pedido completo e limpa os campos', () => {
    const r = parseOrder(form);
    expect(r).toMatchObject({
      ok: true,
      order: {
        name: 'Maria da Silva',
        email: 'maria@example.com',
        cpf: '52998224725',
        cep: '01310100',
      },
    });
  });

  it('confere o CPF pelos dígitos', () => {
    expect(isCpf('529.982.247-25')).toBe(true);
    expect(isCpf('529.982.247-26')).toBe(false);
    expect(isCpf('111.111.111-11')).toBe(false);
  });

  it('CPF de teste da Stripe só passa no ambiente de teste', () => {
    const test = { ...form, cpf: '000.000.000-00' };
    expect(parseOrder(test).ok).toBe(false);
    expect(parseOrder(test, { sandbox: true }).ok).toBe(true);
  });

  it.each([
    ['quantity', 0],
    ['quantity', 1.5],
    ['quantity', 6],
    ['name', 'Maria'],
    ['email', 'maria@'],
    ['phone', '1234'],
    ['cep', '123'],
    ['state', 'XX'],
    ['attempt', 'x'],
  ])('recusa %s = %s', (key, value) => {
    const r = parseOrder({ ...form, [key]: value });
    expect(r.ok ? [] : Object.keys(r.errors)).toEqual([key]);
  });

  it('não quebra com lixo', () => {
    expect(parseOrder(null).ok).toBe(false);
    expect(parseOrder({ name: { a: 1 } }).ok).toBe(false);
  });
});

describe('loja', () => {
  it('só cobra de verdade com todos os dados obrigatórios', () => {
    const full = {
      shippingCents: 0,
      deliveryTime: '5 dias',
      legalName: 'Empresa',
      cnpj: '1',
      address: 'Rua',
      email: 'a@b.co',
      anatel: '1',
    };
    expect(storeMode(undefined)).toBe('demo');
    expect(storeMode('sk_test_1')).toBe('test');
    expect(storeMode('sk_live_1', { ...full, anatel: null })).toBe('closed');
    expect(storeMode('sk_live_1', full)).toBe('live');
    expect(storeMode('rk_live_1', { ...full, cnpj: null })).toBe('closed');
  });

  it('site no ar sem chave não mostra o formulário de demonstração', () => {
    expect(currentMode({ VERCEL_ENV: 'production' })).toBe('closed');
    expect(currentMode({ VERCEL_ENV: 'preview' })).toBe('demo');
    expect(currentMode({})).toBe('demo');
    expect(currentMode({ VERCEL_ENV: 'production', STRIPE_SECRET_KEY: 'sk_test_1' })).toBe('test');
  });

  it('soma quantidade e frete', () => {
    expect(totalCents(1, null)).toBe(8990);
    expect(totalCents(2, 1990)).toBe(19970);
  });
});

describe('Pix na Stripe', () => {
  it('o preço vem do servidor, não do formulário', async () => {
    const { stripe, calls } = fakeStripe({
      id: 'pi_1',
      status: 'requires_action',
      next_action: {
        pix_display_qr_code: {
          data: '000201',
          image_url_svg: 'https://qr/x.svg',
          expires_at: 1000,
        },
      },
    });
    const r = parseOrder({ ...form, amount: 1, priceCents: 1 });
    if (!r.ok) throw new Error('pedido recusado');
    const pix = await createPix(stripe, r.order);
    expect(pix).toEqual({
      id: 'pi_1',
      totalCents: 17980 + (SETTINGS.shippingCents ?? 0),
      code: '000201',
      qrUrl: 'https://qr/x.svg',
      expiresAt: 1_000_000,
    });
    const sent = new URLSearchParams(String(calls[0]?.init.body));
    expect(sent.get('amount')).toBe(String(pix.totalCents));
    expect(sent.get('currency')).toBe('brl');
    expect(sent.get('allowed_payment_method_types[0]')).toBe('pix');
    expect(sent.get('shipping[address][postal_code]')).toBe('01310100');
    expect(new Headers(calls[0]?.init.headers).get('idempotency-key')).toBe(
      `pedido-${form.attempt}`,
    );
  });

  it('sem QR Code é erro, não pedido pronto', async () => {
    const { stripe } = fakeStripe({
      id: 'pi_1',
      status: 'requires_payment_method',
      next_action: null,
    });
    const r = parseOrder(form);
    if (!r.ok) throw new Error('pedido recusado');
    await expect(createPix(stripe, r.order)).rejects.toThrow('sem QR Code');
  });

  it.each([
    ['succeeded', 'paid'],
    ['requires_action', 'waiting'],
    ['processing', 'waiting'],
    ['requires_payment_method', 'expired'],
    ['canceled', 'expired'],
  ])('%s vira %s', async (status, expected) => {
    const { stripe } = fakeStripe({ id: 'pi_1', status });
    expect(await pixStatus(stripe, 'pi_1')).toBe(expected);
  });
});
