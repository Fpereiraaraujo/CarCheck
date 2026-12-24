import { CarStory } from '@/components/CarStory';
import { Checkout } from '@/components/Checkout';
import { AI_PLAN, brl, SCANNER, SETTINGS, storeMode } from '@/lib/store';

const PLANS = [
  {
    name: 'App',
    price: 'Grátis',
    note: 'Funciona sem o scanner',
    items: [
      'Carro em 3D para explorar, com simulação de falhas',
      'Lembretes de manutenção, como troca de óleo',
      'Abastecimentos e gastos do carro',
      'Mais de um carro na garagem',
    ],
  },
  {
    name: 'App com o scanner',
    price: brl(SCANNER.priceCents),
    note: 'Você paga uma vez, sem mensalidade',
    main: true,
    items: [
      'Verificação do motor, com cada código explicado',
      'Apagar a luz da injeção depois do conserto',
      'Falhas e leituras do seu carro no desenho 3D',
      'Painel ao vivo: rotação, temperatura e bateria',
      'Teste de bateria e partida',
      'Avisos, como motor esquentando',
      'Diário de viagens, consumo e tempo de 0 a 100',
      'Laudo em PDF para comprar carro usado',
    ],
  },
  {
    name: 'RaioX AI',
    price: brl(AI_PLAN.priceCents),
    period: AI_PLAN.period,
    note: 'Opcional. Abre em breve',
    items: [
      'Pergunte sobre o seu carro com as suas palavras',
      'Resposta com base no que o scanner leu',
      'O que conferir antes de ir à oficina',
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
  { src: '/tela-inicio.webp', text: 'O carro inteiro em uma tela' },
  { src: '/tela-diagnostico.webp', text: 'Cada sistema, com o que pede atenção' },
  { src: '/tela-ao-vivo.webp', text: 'O motor em tempo real' },
];

const pending = 'a definir antes da abertura das vendas';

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
    a: 'Nome, CPF, contato e endereço servem para cobrar, entregar e atender o seu pedido. Eles ficam na Stripe, que processa o pagamento, e o endereço vai para a transportadora. O CEP é consultado no ViaCEP para completar a rua. Você pode pedir para ver, corrigir ou apagar os seus dados pelo mesmo e-mail.',
  },
];

/** Símbolo da marca: o X cortado pela linha do raio-x. */
function Mark() {
  return (
    <svg viewBox="66 86 380 340" className="h-6 w-7 shrink-0" aria-hidden="true">
      <path d="M100 96h84l72 106 72-106h84L314 240H198z" fill="#fff" />
      <path
        d="M198 272 100 416h84l72-106 72 106h84L314 272"
        fill="none"
        stroke="#fff"
        strokeWidth="18"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M76 256h360" stroke="#ff5a66" strokeWidth="18" strokeLinecap="round" />
    </svg>
  );
}

export default function Home() {
  const mode = storeMode(process.env.STRIPE_SECRET_KEY);
  return (
    <>
      <header className="sticky top-0 z-10 bg-night/85 backdrop-blur-md">
        <nav className="wrap flex h-16 items-center gap-3 md:gap-7">
          <a
            href="#topo"
            className="mr-auto flex items-center gap-2.5 whitespace-nowrap font-title text-sm sm:text-lg"
          >
            <Mark />
            RAIOX MOTOR
          </a>
          <a className="hidden py-2 font-semibold hover:text-coral md:block" href="#diferenca">
            Por que o RaioX Motor
          </a>
          <a className="hidden py-2 font-semibold hover:text-coral md:block" href="#recursos">
            O que vem em cada um
          </a>
          <a className="hidden py-2 font-semibold hover:text-coral md:block" href="#duvidas">
            Dúvidas
          </a>
          <a className="cta min-h-11 px-4 py-2 shadow-none min-[360px]:px-6" href="#comprar">
            Comprar
          </a>
        </nav>
      </header>

      <main id="topo">
        <CarStory />

        <section id="diferenca" className="wrap relative z-3 pt-16 pb-24">
          <h2 className="title mb-10 max-w-3xl">A mesma falha em dois scanners</h2>
          <div className="grid gap-5 md:grid-cols-[1fr_1.7fr]">
            <figure className="flex min-h-64 flex-col justify-between rounded-3xl bg-[#c6c8d2] p-7 text-[#23252f]">
              <figcaption className="text-lg font-bold">Scanner genérico</figcaption>
              <p className="font-mono text-xl leading-snug">
                <span className="block text-6xl font-bold tracking-tight">P0303</span>
                Cylinder 3 Misfire Detected
              </p>
              <p>E agora?</p>
            </figure>
            <figure className="relative flex min-h-96 flex-col justify-between overflow-hidden rounded-3xl border border-coral bg-deep p-7">
              <img
                src="/falha-3d.webp"
                alt="Motor em 3D com a bobina e a vela de um cilindro acesas em amarelo."
                width={1200}
                height={800}
                loading="lazy"
                className="absolute inset-0 size-full object-cover"
              />
              <figcaption className="relative text-lg font-bold">
                Scanner RaioX Motor com o app
              </figcaption>
              <p className="relative -mx-7 -mb-7 bg-linear-to-t from-deep from-55% to-transparent px-7 pt-16 pb-7 text-lg">
                <strong className="block text-2xl">O cilindro 3 está falhando</strong>
                Vale começar pela vela e pela bobina dele.
              </p>
            </figure>
          </div>
          <table className="compare mt-12">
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
                  <td>
                    <Tick />
                    {c.ours}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-6 max-w-3xl text-soft">
            Comparação do scanner RaioX Motor com o nosso app e de um adaptador OBD2 genérico com um
            aplicativo simples de leitura de códigos. Existem aplicativos mais completos. Exemplo
            com dados simulados.
          </p>
          <a className="cta mt-8" href="#comprar">
            Quero o RaioX Motor por {brl(SCANNER.priceCents)}
          </a>
        </section>

        <section className="relative z-3 bg-deep pt-20 pb-14">
          <h2 className="title wrap mb-10">Feito para quem não é mecânico</h2>
          <div className="phones" tabIndex={0} role="group" aria-label="Telas do app">
            {SCREENS.map((s) => (
              <figure key={s.src}>
                <img src={s.src} alt="" width={780} height={1688} loading="lazy" />
                <figcaption className="mt-4 text-center text-lg font-semibold">{s.text}</figcaption>
              </figure>
            ))}
          </div>
          <p className="wrap text-soft">Telas ilustrativas, com dados de exemplo.</p>
        </section>

        <section id="recursos" className="wrap py-20">
          <h2 className="title mb-3">O app é grátis. O scanner abre o resto.</h2>
          <p className="mb-10 max-w-2xl text-lg text-soft">
            Comece sem gastar nada. Com o scanner, o app passa a ler o seu carro.
          </p>
          <div className="grid items-stretch gap-5 lg:grid-cols-[1fr_1.25fr_1fr]">
            {PLANS.map((p) => (
              <article
                key={p.name}
                className={`flex flex-col rounded-3xl border p-7 ${
                  p.main ? 'border-coral bg-card' : 'border-line bg-deep'
                }`}
              >
                <h3 className="text-xl font-bold">{p.name}</h3>
                <p className="mt-3 text-4xl font-bold">
                  {p.price}{' '}
                  {p.period ? <span className="text-lg font-normal">{p.period}</span> : null}
                </p>
                <p className="mt-1 mb-6 text-soft">{p.note}</p>
                <ul className="mb-7 grid gap-3">
                  {p.items.map((i) => (
                    <li key={i} className="flex gap-3 leading-snug">
                      <Tick />
                      {i}
                    </li>
                  ))}
                </ul>
                {p.main ? (
                  <a className="cta mt-auto" href="#comprar">
                    Comprar o scanner
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <section className="bg-[#c9333f]">
          <div className="wrap grid items-center gap-10 py-16 md:grid-cols-2">
            <div>
              <h2 className="title mb-5">Vai comprar um usado?</h2>
              <p className="text-lg">
                Leve o scanner na visita. O app verifica o motor, faz as perguntas certas sobre o
                carro e monta um laudo em PDF com o que encontrou, para você negociar com calma.
              </p>
            </div>
            <figure>
              <img
                src="/laudo.webp"
                width={1252}
                height={595}
                loading="lazy"
                className="rounded-2xl shadow-2xl md:rotate-2"
                alt="Trecho do laudo: luz da injeção acesa, código P0420 no catalisador e fumaça no escapamento."
              />
              <figcaption className="mt-5">Exemplo com dados simulados.</figcaption>
            </figure>
          </div>
        </section>

        <section id="comprar" className="bg-deep py-20">
          <Checkout mode={mode} />
        </section>

        <section id="duvidas" className="wrap grid gap-x-12 gap-y-8 py-20 lg:grid-cols-[1fr_2fr]">
          <h2 className="title">Dúvidas</h2>
          <div>
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group border-b border-line">
                <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="text-2xl text-coral group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="pb-6 text-soft">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-deep">
        <div className="wrap grid gap-2 py-10 text-soft">
          <p className="font-title text-ink">RAIOX MOTOR</p>
          {SETTINGS.legalName && SETTINGS.cnpj ? (
            <p>
              {SETTINGS.legalName}, CNPJ {SETTINGS.cnpj}
            </p>
          ) : (
            <p>Razão social, CNPJ, endereço e contato entram aqui antes da abertura das vendas.</p>
          )}
          {SETTINGS.address ? <p>{SETTINGS.address}</p> : null}
          {SETTINGS.email ? <a href={`mailto:${SETTINGS.email}`}>{SETTINGS.email}</a> : null}
          {SETTINGS.anatel ? <p>Homologação Anatel do scanner: {SETTINGS.anatel}</p> : null}
        </div>
      </footer>
    </>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 size-5 flex-none text-mint" aria-hidden>
      <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}
