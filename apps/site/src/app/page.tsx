import { AppTour } from '@/components/AppTour';
import { CarStory } from '@/components/CarStory';
import { Checkout } from '@/components/Checkout';
import { Footer } from '@/components/Footer';
import { Hero } from '@/components/Hero';
import { TopBar } from '@/components/TopBar';
import { ORDER_DATA, pending } from '@/lib/legal';
import { AI_PLAN, brl, currentMode, SCANNER, SETTINGS } from '@/lib/store';

const PLANS = [
  {
    name: 'App',
    price: 'Grátis',
    note: 'Funciona sem o scanner. Em breve na Play Store.',
    items: [
      'Carro em 3D para explorar, com simulação de falhas',
      'Lembretes de manutenção, como troca de óleo',
      'Abastecimentos e gastos do carro',
      'Mais de um carro na garagem',
    ],
  },
  {
    name: 'Scanner',
    price: brl(SCANNER.priceCents),
    note: 'Você paga uma vez, sem mensalidade.',
    items: [
      'Verificação do motor, com cada código explicado',
      'Apagar a luz da injeção depois do conserto',
      'Falhas e leituras do seu carro no desenho 3D',
      'Rotação, temperatura e bateria ao vivo',
      'Avisos, como motor esquentando',
      'Diário de viagens e consumo',
    ],
  },
];

const COMPARE = [
  {
    topic: 'Onde está o problema',
    generic: 'Você procura na internet',
    ours: 'A peça acende no carro em 3D',
  },
  {
    topic: 'Apagar a luz da injeção',
    generic: 'Costuma apagar na hora, sem conferir',
    ours: 'Confere se o motor está desligado e registra o que foi apagado',
  },
  {
    topic: 'O que pode ser enviado ao carro',
    generic: 'Aceita qualquer comando do aplicativo',
    ours: 'O app só envia comandos de uma lista fechada',
  },
  {
    topic: 'Comprar um usado',
    generic: 'Só a lista de códigos',
    ours: 'Laudo em PDF para levar na negociação',
  },
];

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: 'Funciona no meu carro?',
    a: 'O scanner usa o padrão OBD2, obrigatório nos carros novos a gasolina, etanol e flex vendidos no Brasil desde 2011. Parte dos modelos de 2010 também tem. O que o app consegue ler muda de um carro para outro. Em carros mais antigos, elétricos ou a diesel, fale com a gente antes de comprar.',
  },
  {
    q: 'Funciona no iPhone?',
    a: 'Ainda não. Por enquanto o app é só para Android.',
  },
  {
    q: 'O app diz qual peça trocar?',
    a: 'Não. O código aponta a região e as causas mais comuns, e você chega à oficina sabendo do que se trata. A confirmação é do mecânico.',
  },
  {
    q: 'Ele apaga a luz do airbag e do ABS?',
    a: 'Hoje, só a luz da injeção. E apagar não conserta: se o defeito continuar, a luz volta.',
  },
  {
    q: 'Preciso assinar alguma coisa?',
    a: `Não. O app é grátis e o scanner funciona sem mensalidade. Só a RaioX AI é paga, por ${brl(AI_PLAN.priceCents)} ${AI_PLAN.period}, e ela é opcional.`,
  },
  {
    q: 'Qual é o prazo de entrega?',
    a: `Prazo de entrega: ${SETTINGS.deliveryTime ?? pending}. Frete: ${
      SETTINGS.shippingCents === null ? pending : brl(SETTINGS.shippingCents)
    }.`,
  },
  {
    q: 'E se eu me arrepender?',
    a: `Você tem 7 dias depois de receber para desistir, sem explicar o motivo. Devolvemos todo o valor pago, com o frete, e a devolução não tem custo para você. Para pedir, escreva para ${SETTINGS.email ?? `o nosso e-mail (${pending})`}. Defeito tem garantia legal de 90 dias.`,
  },
  {
    q: 'O que vocês fazem com os meus dados?',
    a: ORDER_DATA,
  },
];

export default function Home() {
  const mode = currentMode();
  const open = mode !== 'closed';
  return (
    <>
      <TopBar open={open} />
      <main id="topo">
        <Hero open={open} />
        <CarStory />

        <section id="app">
          <h2 className="title rise wrap pt-24 md:pt-44">Feito para quem não é mecânico</h2>
          <AppTour />
        </section>

        <section id="diferenca" className="bg-deep py-24 md:py-44">
          <div className="wrap">
            <h2 className="title rise max-w-[14ch]">O que os genéricos não fazem</h2>
            <table className="compare mt-12 md:mt-24">
              <thead>
                <tr>
                  <td />
                  <th scope="col">Genérico</th>
                  <th scope="col">RaioX Motor</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((c) => (
                  <tr key={c.topic}>
                    <th scope="row">{c.topic}</th>
                    <td>{c.generic}</td>
                    <td>{c.ours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-10 max-w-3xl text-base text-soft">
              Comparação do scanner RaioX Motor com o nosso app e de um adaptador OBD2 genérico com
              um aplicativo simples de leitura de códigos. Existem aplicativos mais completos.
            </p>
          </div>
        </section>

        <section className="report wrap">
          <div className="report-text">
            <h2 className="title">Vai comprar um usado?</h2>
            <p className="lead mt-6">
              Leve o scanner na visita. O app verifica o motor e monta um laudo em PDF para você
              negociar com calma.
            </p>
          </div>
          <figure>
            <img
              src="/laudo.webp"
              width={1200}
              height={1697}
              loading="lazy"
              alt="Laudo de compra gerado pelo app: 1 ponto importante e 2 pontos de atenção, com a luz da injeção acesa e o código P0420 no catalisador."
            />
            <figcaption>Exemplo com dados simulados.</figcaption>
          </figure>
        </section>

        <section id="recursos" className="bg-deep py-24 md:py-44">
          <div className="wrap">
            <h2 className="title rise mx-auto max-w-[17ch] text-center">
              O app é grátis. Com o scanner, ele lê o seu carro.
            </h2>
            <div className="plans">
              <img
                src="/conjunto.webp"
                width={1500}
                height={1594}
                loading="lazy"
                alt="Celular com o app aberto ao lado do scanner RaioX Motor."
              />
              {PLANS.map((p) => (
                <article key={p.name}>
                  <h3 className="text-xl text-soft">{p.name}</h3>
                  <p className="mt-1 text-5xl font-semibold tracking-tight">{p.price}</p>
                  <p className="mt-3 text-soft">{p.note}</p>
                  <ul className="mt-6">
                    {p.items.map((i) => (
                      <li key={i} className="border-t border-line py-3 leading-snug">
                        {i}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <p className="mx-auto mt-16 max-w-2xl text-center text-soft">
              <strong className="font-semibold text-ink">RaioX AI.</strong> Em breve, você também
              vai poder perguntar sobre o seu carro com as suas palavras. É opcional e vai custar{' '}
              {brl(AI_PLAN.priceCents)} {AI_PLAN.period}.
            </p>
          </div>
        </section>

        <section id="comprar" className="py-24 md:py-40">
          <Checkout mode={mode} />
        </section>

        <section
          id="duvidas"
          className="wrap grid gap-x-12 gap-y-10 pb-20 md:pb-28 lg:grid-cols-[1fr_2fr]"
        >
          <h2 className="title">Dúvidas</h2>
          <div>
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group border-b border-line">
                <summary className="flex min-h-18 list-none items-center justify-between gap-4 py-4 text-xl [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="text-3xl font-light group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="max-w-[60ch] pb-7 text-soft">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
