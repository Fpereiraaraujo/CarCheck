import { CarStory } from '@/components/CarStory';
import { Checkout } from '@/components/Checkout';
import { Footer } from '@/components/Footer';
import { Hero } from '@/components/Hero';
import { TopBar } from '@/components/TopBar';
import { ORDER_DATA, pending } from '@/lib/legal';
import { AI_PLAN, brl, SCANNER, SETTINGS, storeMode } from '@/lib/store';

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
      'Diário de viagens, consumo e tempo de 0 a 100',
    ],
  },
];

const COMPARE = [
  {
    topic: 'A luz acendeu',
    generic: 'Mostra um código, muitas vezes em inglês',
    ours: 'Explica em português o que é e o que costuma causar',
  },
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
  {
    topic: 'No dia a dia',
    generic: 'Fica esquecido no porta-luvas',
    ours: 'Viagens, consumo, teste de bateria e avisos',
  },
];

const SCREENS = [
  { src: '/tela-falha.webp', text: 'A falha, explicada' },
  { src: '/tela-inicio.webp', text: 'O carro inteiro em uma tela' },
  { src: '/tela-ao-vivo.webp', text: 'O motor em tempo real' },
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
  const mode = storeMode(process.env.STRIPE_SECRET_KEY);
  return (
    <>
      <TopBar />
      <main id="topo">
        <Hero />
        <CarStory />

        <section id="diferenca" className="wrap py-24 md:py-40">
          <h2 className="title rise max-w-[15ch]">Um código não conserta carro</h2>
          <div className="mt-12 grid gap-5 md:mt-20 md:grid-cols-[1fr_1.7fr]">
            <figure className="flex min-h-72 flex-col justify-between gap-10 rounded-3xl bg-deep p-7 md:p-9">
              <figcaption className="text-soft">Scanner genérico</figcaption>
              <p className="text-xl leading-snug">
                <span className="block text-[clamp(4rem,7vw,6.5rem)] leading-none font-semibold tracking-tight">
                  P0303
                </span>
                Cylinder 3 Misfire Detected
              </p>
            </figure>
            <figure className="dark relative flex min-h-[26rem] flex-col justify-between overflow-hidden rounded-3xl p-7 md:min-h-[34rem] md:p-9">
              <img
                src="/falha-3d.webp"
                alt="Motor em 3D com a bobina e a vela de um cilindro acesas em amarelo."
                width={1200}
                height={800}
                loading="lazy"
                className="absolute inset-0 size-full object-cover"
              />
              <figcaption className="relative">RaioX Motor</figcaption>
              <p className="relative -mx-7 -mb-7 bg-linear-to-t from-night from-45% to-transparent px-7 pt-24 pb-7 text-xl leading-snug md:-mx-9 md:-mb-9 md:px-9 md:pb-9">
                <strong className="block text-3xl font-semibold md:text-4xl">
                  O cilindro 3 está falhando
                </strong>
                Vale começar pela vela e pela bobina dele.
              </p>
            </figure>
          </div>
          <table className="compare mt-16 md:mt-24">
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
          <p className="mt-8 max-w-3xl text-base text-soft">
            Comparação do scanner RaioX Motor com o nosso app e de um adaptador OBD2 genérico com um
            aplicativo simples de leitura de códigos. Existem aplicativos mais completos. Exemplo
            com dados simulados.
          </p>
        </section>

        <section id="app" className="bg-deep py-24 md:py-40">
          <h2 className="title wrap rise text-center">Feito para quem não é mecânico</h2>
          <div
            className="phones mt-14 md:mt-24"
            tabIndex={0}
            role="group"
            aria-label="Telas do app"
          >
            {SCREENS.map((s) => (
              <figure key={s.src}>
                <img src={s.src} alt="" width={780} height={1690} loading="lazy" />
                <figcaption className="mt-6 text-center text-lg">{s.text}</figcaption>
              </figure>
            ))}
          </div>
          <p className="wrap text-center text-base text-soft">Telas do app com dados de exemplo.</p>
        </section>

        <section className="dark">
          <div className="wrap grid items-center gap-14 py-24 md:grid-cols-[1fr_1.15fr] md:gap-20 md:py-40">
            <div>
              <h2 className="title">Vai comprar um usado?</h2>
              <p className="lead mt-6">
                Leve o scanner na visita. O app verifica o motor e monta um laudo em PDF para você
                negociar com calma.
              </p>
            </div>
            <figure>
              <img
                src="/laudo.webp"
                width={1252}
                height={595}
                loading="lazy"
                className="rounded-2xl"
                alt="Trecho do laudo: luz da injeção acesa, código P0420 no catalisador e fumaça no escapamento."
              />
              <figcaption className="mt-4 text-base text-soft">
                Exemplo com dados simulados.
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="recursos" className="wrap py-24 md:py-40">
          <h2 className="title rise max-w-[16ch]">
            O app é grátis. Com o scanner, ele lê o seu carro.
          </h2>
          <div className="mt-14 grid gap-14 md:mt-24 md:grid-cols-2 md:gap-20">
            {PLANS.map((p) => (
              <article key={p.name} className="border-t-2 border-ink pt-6">
                <h3 className="text-xl">{p.name}</h3>
                <p className="mt-2 text-5xl font-semibold tracking-tight md:text-6xl">{p.price}</p>
                <p className="mt-3 text-soft">{p.note}</p>
                <ul className="mt-8">
                  {p.items.map((i) => (
                    <li key={i} className="border-t border-line py-3.5 leading-snug">
                      {i}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <p className="mt-14 max-w-3xl text-soft">
            <strong className="font-semibold text-ink">RaioX AI.</strong> Em breve, você também vai
            poder perguntar sobre o seu carro com as suas palavras. É opcional e vai custar{' '}
            {brl(AI_PLAN.priceCents)} {AI_PLAN.period}.
          </p>
        </section>

        <section id="comprar" className="bg-deep py-24 md:py-32">
          <Checkout mode={mode} />
        </section>

        <section
          id="duvidas"
          className="wrap grid gap-x-12 gap-y-10 py-24 md:py-40 lg:grid-cols-[1fr_2fr]"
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
