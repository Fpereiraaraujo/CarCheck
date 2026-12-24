import { SETTINGS } from '@/lib/store';

import { Mark } from './Brand';

export function Footer() {
  const { legalName, cnpj, address, email, anatel } = SETTINGS;
  return (
    <footer className="border-t border-line">
      <div className="wrap grid gap-14 py-16 md:grid-cols-[1fr_auto] md:py-24">
        <div>
          <p className="flex items-center gap-4 font-title text-lg md:text-2xl">
            <Mark className="h-10 w-11 md:h-14 md:w-16" />
            RAIOX MOTOR
          </p>
          <p className="mt-5 text-soft">Seu carro, por dentro.</p>
        </div>
        <ul className="grid content-start gap-1">
          {[
            ['https://www.instagram.com/raioxmotor', 'Instagram'],
            ['/privacidade', 'Privacidade'],
            ...(email ? [[`mailto:${email}`, email]] : []),
          ].map(([href, name]) => (
            <li key={href}>
              <a className="inline-block py-2 underline-offset-8 hover:underline" href={href}>
                {name}
              </a>
            </li>
          ))}
        </ul>
        <div className="border-t border-line pt-6 text-base text-soft md:col-span-2">
          {legalName && cnpj ? (
            <p>
              {legalName}, CNPJ {cnpj}
            </p>
          ) : (
            <p>Razão social, CNPJ, endereço e contato entram aqui antes da abertura das vendas.</p>
          )}
          {address ? <p>{address}</p> : null}
          {anatel ? <p>Homologação Anatel do scanner: {anatel}</p> : null}
        </div>
      </div>
    </footer>
  );
}
