'use client';

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { ScannerView } from '@/components/ScannerView';
import { parseOrder, STATES, type Order, type OrderErrors } from '@/lib/order';
import type { PaymentStatus, PixCharge } from '@/lib/pix';
import { brl, INSTAGRAM, SCANNER, SETTINGS, type StoreMode, totalCents } from '@/lib/store';

const SAVED = 'carcheck.pix';

const mask = {
  cpf: (d: string) =>
    d
      .slice(0, 11)
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/(\d{3})(\d{1,2})$/, (all, a: string, b: string) =>
        d.length > 9 ? `${a}-${b}` : all,
      ),
  phone: (d: string) =>
    d
      .slice(0, 11)
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4,5})(\d{4})$/, '$1-$2'),
  cep: (d: string) => d.slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2'),
};

export function Checkout({ mode }: { mode: StoreMode }) {
  const [quantity, setQuantity] = useState(1);
  const [errors, setErrors] = useState<OrderErrors>({});
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState(false);
  const [pix, setPix] = useState<PixCharge | null>(null);
  const attempt = useRef({ id: '', body: '' });
  const form = useRef<HTMLFormElement>(null);

  // Recarregou a página com um Pix aberto: volta para ele em vez de gerar outro.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SAVED) ?? 'null') as PixCharge | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved && saved.expiresAt > Date.now()) setPix(saved);
    } catch {
      // Navegador sem armazenamento: a compra funciona igual.
    }
  }, []);

  const keep = (charge: PixCharge | null) => {
    setPix(charge);
    try {
      if (charge && mode !== 'demo') sessionStorage.setItem(SAVED, JSON.stringify(charge));
      else sessionStorage.removeItem(SAVED);
    } catch {
      // Idem.
    }
  };

  const fillAddress = async (cep: string) => {
    if (mode === 'demo') return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const found = (await r.json()) as Record<string, string> & { erro?: unknown };
      const el = form.current?.elements;
      if (!el || found.erro) return;
      const put = (name: keyof Order, value: string | undefined) => {
        const input = el.namedItem(name) as HTMLInputElement | null;
        if (input && value && !input.value) input.value = value;
      };
      put('street', found.logradouro);
      put('district', found.bairro);
      put('city', found.localidade);
      put('state', found.uf);
    } catch {
      // Sem a busca de CEP, a pessoa digita o endereço.
    }
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const data = { ...Object.fromEntries(new FormData(e.currentTarget)), quantity };
    // Mesmos dados = mesma tentativa: tocar duas vezes não gera duas cobranças.
    const body = JSON.stringify(data);
    if (attempt.current.body !== body) attempt.current = { id: crypto.randomUUID(), body };
    const order = { ...data, attempt: attempt.current.id };
    const checked = parseOrder(order, { sandbox: mode !== 'live' });
    setProblem('');
    setErrors(checked.ok ? {} : checked.errors);
    if (!checked.ok) {
      const first = Object.keys(checked.errors)[0];
      (e.currentTarget.elements.namedItem(first ?? '') as HTMLElement | null)?.focus();
      return;
    }
    if (mode === 'demo') {
      keep({
        id: 'demo',
        totalCents: totalCents(quantity),
        code: 'O código para copiar e colar aparece aqui',
        qrUrl: '',
        expiresAt: Date.now() + 30 * 60_000,
      });
      return;
    }
    setSending(true);
    try {
      const r = await fetch('/api/pedido', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(order),
      });
      const reply = (await r.json()) as PixCharge & { errors?: OrderErrors; message?: string };
      if (r.ok) keep(reply);
      else if (reply.errors) setErrors(reply.errors);
      else setProblem(reply.message ?? 'Não foi possível gerar o Pix. Tente de novo.');
    } catch {
      setProblem('Sem conexão. Nada foi cobrado. Confira a internet e tente de novo.');
    } finally {
      setSending(false);
    }
  };

  const total = totalCents(quantity);
  return (
    <div className="wrap grid grid-cols-1 items-start gap-12 lg:grid-cols-[1fr_1.1fr]">
      <div className="lg:sticky lg:top-24">
        <h2 className="title">Scanner RaioX Motor</h2>
        <ScannerView />
        <p className="text-6xl font-semibold tracking-tight md:text-7xl">
          {brl(SCANNER.priceCents)}
        </p>
        <p className="mt-3 text-lg text-soft">Pagamento único, com o app grátis.</p>
        <p className="mt-4 text-soft">Representação em 3D. O aparelho final pode ser diferente.</p>
      </div>

      <div className="light rounded-3xl bg-night p-5 min-[360px]:p-6 md:p-9">
        {mode === 'demo' || mode === 'test' ? (
          <p className="mb-6 rounded-2xl bg-deep px-4 py-3 font-semibold">
            {mode === 'demo'
              ? 'Demonstração: nada é cobrado e os dados não saem desta página.'
              : 'Ambiente de teste: nenhum pagamento é real.'}
          </p>
        ) : null}
        {mode === 'closed' ? (
          <div className="grid justify-items-start gap-5 py-2 md:py-6">
            <h3 className="text-3xl font-semibold tracking-tight md:text-4xl">
              As vendas abrem em breve
            </h3>
            <p className="text-lg">
              Siga o {INSTAGRAM.name} no Instagram. A data da abertura vai ser avisada por lá.
            </p>
            <a className="cta w-full sm:w-auto" href={INSTAGRAM.url}>
              Seguir {INSTAGRAM.name}
            </a>
          </div>
        ) : null}
        {pix ? <PixPanel pix={pix} demo={mode === 'demo'} onRestart={() => keep(null)} /> : null}
        <form
          ref={form}
          noValidate
          onSubmit={submit}
          hidden={pix !== null || mode === 'closed'}
          className="grid grid-cols-1 gap-5"
        >
          <fieldset className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <legend className="float-left text-lg font-semibold">Quantidade</legend>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="chip size-12 p-0 text-2xl disabled:opacity-40"
                aria-label="Menos um"
                disabled={quantity === 1}
                onClick={() => setQuantity(quantity - 1)}
              >
                −
              </button>
              <output className="w-9 text-center text-xl font-bold">{quantity}</output>
              <button
                type="button"
                className="chip size-12 p-0 text-2xl disabled:opacity-40"
                aria-label="Mais um"
                disabled={quantity === SCANNER.maxQuantity}
                onClick={() => setQuantity(quantity + 1)}
              >
                +
              </button>
            </div>
          </fieldset>
          <Field name="name" label="Nome completo" auto="name" error={errors.name} />
          <Field name="email" label="E-mail" type="email" auto="email" error={errors.email} />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field name="cpf" label="CPF" format={mask.cpf} error={errors.cpf} />
            <Field
              name="phone"
              label="Celular com DDD"
              auto="tel-national"
              format={mask.phone}
              error={errors.phone}
            />
          </div>
          <h3 className="mt-3 text-lg font-bold">Onde entregar</h3>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_2fr]">
            <Field
              name="cep"
              label="CEP"
              auto="postal-code"
              format={mask.cep}
              error={errors.cep}
              onComplete={fillAddress}
              complete={8}
            />
            <Field name="street" label="Rua" auto="address-line1" error={errors.street} />
          </div>
          <div className="grid grid-cols-[1fr_1.6fr] gap-4 sm:grid-cols-[1fr_2fr] sm:gap-5">
            <Field name="number" label="Número" error={errors.number} />
            <Field name="complement" label="Complemento" auto="address-line2" />
          </div>
          <Field name="district" label="Bairro" auto="address-level3" error={errors.district} />
          <div className="grid grid-cols-[1.6fr_1fr] gap-4 sm:grid-cols-[2fr_1fr] sm:gap-5">
            <Field name="city" label="Cidade" auto="address-level2" error={errors.city} />
            <Labeled name="state" label="Estado" error={errors.state}>
              <select
                id="state"
                name="state"
                defaultValue=""
                autoComplete="address-level1"
                aria-invalid={Boolean(errors.state)}
                aria-describedby="state-error"
              >
                <option value="" disabled>
                  UF
                </option>
                {STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Labeled>
          </div>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-5">
            <dt>
              {quantity} × {SCANNER.name}
            </dt>
            <dd>{brl(SCANNER.priceCents * quantity)}</dd>
            <dt>Frete{SETTINGS.deliveryTime ? `, ${SETTINGS.deliveryTime}` : ''}</dt>
            <dd>
              {SETTINGS.shippingCents === null
                ? 'a definir'
                : SETTINGS.shippingCents === 0
                  ? 'grátis'
                  : brl(SETTINGS.shippingCents)}
            </dd>
            <dt className="text-xl font-bold">Total</dt>
            <dd className="text-xl font-bold">{brl(total)}</dd>
          </dl>
          {problem ? (
            <p role="alert" className="font-semibold text-amber">
              {problem}
            </p>
          ) : null}
          <button className="cta w-full" disabled={sending}>
            {sending ? 'Gerando o Pix…' : 'Pagar com Pix'}
          </button>
          <p className="text-soft">
            Pagamento processado pela Stripe. Você tem 7 dias depois de receber para desistir.
          </p>
        </form>
      </div>
    </div>
  );
}

function PixPanel({
  pix,
  demo,
  onRestart,
}: {
  pix: PixCharge;
  demo: boolean;
  onRestart: () => void;
}) {
  const [status, setStatus] = useState<PaymentStatus>('waiting');
  const [left, setLeft] = useState(() => pix.expiresAt - Date.now());
  const [copied, setCopied] = useState<'' | 'ok' | 'failed'>('');
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: 'center' });
  }, [status]);

  useEffect(() => {
    if (status !== 'waiting') return;
    let busy = false;
    const timer = setInterval(async () => {
      setLeft(Math.max(0, pix.expiresAt - Date.now()));
      // Quem diz que venceu é a Stripe: pode haver pagamento no último segundo.
      if (demo || busy || document.hidden || Math.floor(Date.now() / 1000) % 3) return;
      busy = true;
      try {
        const r = await fetch(`/api/pedido?id=${encodeURIComponent(pix.id)}`);
        if (r.ok) setStatus(((await r.json()) as { status: PaymentStatus }).status);
      } catch {
        // Tenta de novo no próximo passo.
      } finally {
        busy = false;
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [pix, demo, status]);

  if (status === 'paid') {
    return (
      <div className="grid grid-cols-1 gap-4">
        <h3 ref={title} tabIndex={-1} className="text-3xl font-bold outline-none">
          Pagamento recebido
        </h3>
        <p className="text-lg">
          {demo
            ? 'É assim que o cliente vê a confirmação. Nada foi cobrado.'
            : 'Obrigado! O recibo vai para o seu e-mail.'}
        </p>
        <p className="text-soft">
          Pedido {pix.id}, {brl(pix.totalCents)}. Guarde este número.
        </p>
        <button type="button" className="chip justify-self-start" onClick={onRestart}>
          Fazer outro pedido
        </button>
      </div>
    );
  }
  if (status === 'expired') {
    return (
      <div className="grid grid-cols-1 gap-4">
        <h3 ref={title} tabIndex={-1} className="text-2xl font-bold outline-none">
          Este Pix venceu
        </h3>
        <p>Nada foi cobrado. Seus dados continuam preenchidos.</p>
        <button type="button" className="cta" onClick={onRestart}>
          Gerar outro Pix
        </button>
      </div>
    );
  }
  const seconds = Math.floor(left / 1000);
  return (
    <div className="grid justify-items-center gap-5 text-center">
      <h3 ref={title} tabIndex={-1} className="text-2xl font-bold outline-none">
        Pague {brl(pix.totalCents)} com Pix
      </h3>
      {demo ? (
        <div className="grid size-60 place-content-center rounded-2xl bg-deep p-6 text-lg font-semibold text-ink max-md:order-3 max-md:size-48">
          O QR Code do Pix aparece aqui
        </div>
      ) : (
        <img
          src={pix.qrUrl}
          alt="QR Code do Pix"
          width={240}
          height={240}
          className="size-60 rounded-2xl bg-white p-3 max-md:order-3 max-md:size-48"
        />
      )}
      {/* No celular o código vem antes: ninguém aponta a câmera para a própria tela. */}
      <p className="max-md:order-1">
        <span className="max-md:hidden">
          Abra o app do seu banco e aponte a câmera, ou copie o código e cole em{' '}
        </span>
        <span className="md:hidden">Copie o código, abra o app do seu banco e cole em </span>
        <strong>Pix copia e cola</strong>.
      </p>
      <button
        type="button"
        className="cta w-full max-md:order-1"
        onClick={() =>
          navigator.clipboard.writeText(pix.code).then(
            () => setCopied('ok'),
            () => setCopied('failed'),
          )
        }
      >
        {copied === 'ok' ? 'Código copiado' : 'Copiar código Pix'}
      </button>
      {copied === 'failed' ? (
        <p className="w-full rounded-xl bg-deep p-3 text-left text-base break-all select-all max-md:order-1">
          {pix.code}
        </p>
      ) : null}
      <p className="text-soft max-md:order-2" role="timer">
        {seconds > 0
          ? `Vence em ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}. A confirmação aparece aqui sozinha.`
          : 'Conferindo o pagamento…'}
      </p>
      <div className="flex flex-wrap justify-center gap-3 max-md:order-4">
        {demo ? (
          <button type="button" className="chip" onClick={() => setStatus('paid')}>
            Simular pagamento
          </button>
        ) : null}
        <button type="button" className="chip" onClick={onRestart}>
          Voltar e corrigir
        </button>
      </div>
    </div>
  );
}

function Labeled({
  name,
  label,
  error,
  children,
}: {
  name: string;
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="field" htmlFor={name}>
      <span>{label}</span>
      {children}
      <small id={`${name}-error`}>{error}</small>
    </label>
  );
}

function Field({
  name,
  label,
  type = 'text',
  auto,
  error,
  format,
  complete,
  onComplete,
}: {
  name: keyof Order;
  label: string;
  type?: string;
  auto?: string;
  error?: string | undefined;
  /** Máscara: recebe só os números. */
  format?: (digits: string) => string;
  complete?: number;
  onComplete?: (digits: string) => void;
}) {
  return (
    <Labeled name={name} label={label} error={error}>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={auto ?? 'off'}
        inputMode={format ? 'numeric' : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={`${name}-error`}
        onChange={(e) => {
          if (!format) return;
          const digits = e.target.value.replace(/\D/g, '');
          e.target.value = format(digits);
          if (digits.length === complete) onComplete?.(digits);
        }}
      />
    </Labeled>
  );
}
