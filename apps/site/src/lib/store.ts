/** Tudo que muda na loja fica aqui: preço, frete, dados da empresa e do scanner. Em centavos. */
export const SCANNER = { name: 'Scanner RaioX Motor', priceCents: 8990, maxQuantity: 5 };
export const AI_PLAN = { priceCents: 1499, period: 'por mês' };

interface Settings {
  /** Frete único para o Brasil todo. `null` = ainda não definido (não é o mesmo que grátis). */
  shippingCents: number | null;
  /** Ex.: "5 a 10 dias úteis". */
  deliveryTime: string | null;
  /** Obrigatórios no site pelo Decreto 7.962/2013, art. 2º. */
  legalName: string | null;
  cnpj: string | null;
  address: string | null;
  email: string | null;
  /** Número de homologação do scanner vendido (Bluetooth só pode ser vendido homologado). */
  anatel: string | null;
}

export const SETTINGS: Settings = {
  shippingCents: null,
  deliveryTime: null,
  legalName: null,
  cnpj: null,
  address: null,
  email: null,
  anatel: null,
};

/** O que ainda falta para receber dinheiro de cliente. */
export function missingToSell(s: Settings = SETTINGS): (keyof Settings)[] {
  return (Object.keys(s) as (keyof Settings)[]).filter((k) => s[k] === null);
}

/**
 * demo: sem chave, nada é cobrado. test: sandbox da Stripe. live: cobrança real.
 * closed: chave real sem algum dado obrigatório da loja, ou site no ar ainda sem chave. No lugar do
 * formulário aparece o convite para acompanhar a abertura: ninguém digita CPF em uma demonstração.
 */
export type StoreMode = 'demo' | 'test' | 'live' | 'closed';

export function storeMode(key: string | undefined, settings: Settings = SETTINGS): StoreMode {
  if (!key) return 'demo';
  if (/^(sk|rk)_test_/.test(key)) return 'test';
  return missingToSell(settings).length ? 'closed' : 'live';
}

/** Modo do site em execução. Só no servidor. */
export function currentMode(env: Record<string, string | undefined> = process.env): StoreMode {
  const published = env.VERCEL_ENV === 'production';
  return published && !env.STRIPE_SECRET_KEY ? 'closed' : storeMode(env.STRIPE_SECRET_KEY);
}

export const INSTAGRAM = { name: '@raioxmotor', url: 'https://www.instagram.com/raioxmotor' };

export function totalCents(quantity: number, shippingCents = SETTINGS.shippingCents): number {
  return SCANNER.priceCents * quantity + (shippingCents ?? 0);
}

export function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
