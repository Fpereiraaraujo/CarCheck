import { currentMode, INSTAGRAM, SETTINGS } from '@/lib/store';

export function Footer() {
  const { legalName, cnpj, address, email, anatel } = SETTINGS;
  return (
    <footer className="overflow-hidden bg-deep pt-20 md:pt-32">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-14 gap-y-8">
        <p className="text-3xl font-semibold tracking-tight md:text-5xl">Seu carro, por dentro.</p>
        <ul className="flex flex-wrap gap-x-8">
          {[
            [INSTAGRAM.url, 'Instagram'],
            ['/privacidade', 'Privacidade'],
            ...(email ? [[`mailto:${email}`, email]] : []),
          ].map(([href, name]) => (
            <li key={href}>
              <a className="inline-block py-2.5 underline-offset-8 hover:underline" href={href}>
                {name}
              </a>
            </li>
          ))}
        </ul>
      </div>
      {/* O nome como na logo: cheio em cima, só o contorno embaixo, com a linha no meio. */}
      <p className="wordmark" role="img" aria-label="RaioX Motor">
        <span aria-hidden>RAIOX MOTOR</span>
        <span aria-hidden>RAIOX MOTOR</span>
      </p>
      <div className="wrap pb-10 text-base text-soft">
        {legalName && cnpj ? (
          <p>
            {legalName}, CNPJ {cnpj}
          </p>
        ) : currentMode() === 'closed' ? null : (
          <p>Razão social, CNPJ, endereço e contato entram aqui antes da abertura das vendas.</p>
        )}
        {address ? <p>{address}</p> : null}
        {anatel ? <p>Homologação Anatel do scanner: {anatel}</p> : null}
      </div>
    </footer>
  );
}
