import { SCANNER } from './store';

export const STATES =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

export interface Order {
  /** Um por tentativa: repetir o envio não cria outra cobrança. */
  attempt: string;
  quantity: number;
  name: string;
  email: string;
  cpf: string;
  phone: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
}

export type OrderErrors = Partial<Record<keyof Order, string>>;

const digits = (v: string) => v.replace(/\D/g, '');

export function isCpf(value: string): boolean {
  const d = digits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  return [9, 10].every((n) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(d[n]);
  });
}

/** CPF que a Stripe pede no ambiente de teste. */
const SANDBOX_CPF = '00000000000';

/** Usado no navegador (mensagens na hora) e no servidor (quem decide). */
export function parseOrder(
  input: unknown,
  { sandbox = false } = {},
): { ok: true; order: Order } | { ok: false; errors: OrderErrors } {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const text = (key: keyof Order, max = 120) => {
    const v = raw[key];
    return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
  };
  const order: Order = {
    attempt: text('attempt'),
    quantity: Number(raw.quantity),
    name: text('name'),
    email: text('email', 254).toLowerCase(),
    cpf: digits(text('cpf')),
    phone: digits(text('phone')),
    cep: digits(text('cep')),
    street: text('street'),
    number: text('number', 20),
    complement: text('complement', 60),
    district: text('district', 80),
    city: text('city', 80),
    state: text('state').toUpperCase(),
  };
  const errors: OrderErrors = {};
  const need = (key: keyof Order, ok: boolean, message: string) => {
    if (!ok) errors[key] = message;
  };
  need('attempt', /^[0-9a-f-]{36}$/i.test(order.attempt), 'Recarregue a página e tente de novo.');
  need(
    'quantity',
    Number.isInteger(order.quantity) &&
      order.quantity >= 1 &&
      order.quantity <= SCANNER.maxQuantity,
    `Escolha de 1 a ${SCANNER.maxQuantity}.`,
  );
  need('name', /\S\s+\S/.test(order.name), 'Escreva nome e sobrenome.');
  need('email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(order.email), 'Confira o e-mail.');
  need('cpf', isCpf(order.cpf) || (sandbox && order.cpf === SANDBOX_CPF), 'Confira o CPF.');
  need('phone', /^[1-9]\d(9\d{8}|[2-5]\d{7})$/.test(order.phone), 'Use DDD e número.');
  need('cep', order.cep.length === 8, 'O CEP tem 8 números.');
  need('street', order.street.length > 1, 'Escreva a rua.');
  need('number', order.number.length > 0, 'Escreva o número ou S/N.');
  need('district', order.district.length > 1, 'Escreva o bairro.');
  need('city', order.city.length > 1, 'Escreva a cidade.');
  need('state', STATES.includes(order.state), 'Escolha o estado.');
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, order };
}
