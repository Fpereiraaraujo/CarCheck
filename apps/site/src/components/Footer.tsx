import { currentMode, INSTAGRAM, SETTINGS } from '@/lib/store';

import { Mark } from './Brand';

export function Footer() {
  const { legalName, cnpj, address, email, anatel } = SETTINGS;
  return (
    <footer className="wrap">
      <div className="flex flex-col gap-x-10 gap-y-5 border-t border-line py-8 md:flex-row md:items-center md:py-10">
        <a
          href="/#topo"
          className="flex min-h-11 items-center gap-2 font-title text-sm whitespace-nowrap"
        >
          <Mark />
          RAIOX MOTOR
        </a>
        <p className="text-base text-soft md:mr-auto">Seu carro, por dentro.</p>
        <ul className="flex flex-wrap gap-x-8 text-base">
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
      <div className="text-base text-soft [&>:last-child]:pb-8">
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
