import { SCANNER } from '@/lib/store';

/** Símbolo da marca: o X cortado pela linha do raio-x. O X usa a cor do texto em volta. */
export function Mark({ className = 'h-6 w-7' }: { className?: string }) {
  return (
    <svg viewBox="66 86 380 340" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d="M100 96h84l72 106 72-106h84L314 240H198z" fill="currentColor" />
      <path
        d="M198 272 100 416h84l72-106 72 106h84L314 272"
        fill="none"
        stroke="currentColor"
        strokeWidth="18"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M76 256h360" stroke="#ff5a66" strokeWidth="18" strokeLinecap="round" />
    </svg>
  );
}

const LINKS = [
  ['/#scanner', 'Scanner'],
  ['/#app', 'App'],
  ['/#duvidas', 'Dúvidas'],
] as const;

/** `copy`: segunda camada da abertura, só visual. Continua clicável, mas fora do teclado e do leitor de tela. */
export function Nav({ copy = false }: { copy?: boolean }) {
  const tab = copy ? { tabIndex: -1 } : {};
  return (
    <nav className="wrap flex h-16 items-center gap-3 text-base md:gap-8">
      <a
        {...tab}
        href="/#topo"
        className="mr-auto flex min-h-11 items-center gap-2 font-title text-xs whitespace-nowrap min-[360px]:text-sm"
      >
        <Mark />
        RAIOX MOTOR
      </a>
      {LINKS.map(([href, name]) => (
        <a
          {...tab}
          key={href}
          href={href}
          className="hidden py-2.5 underline-offset-8 hover:underline md:block"
        >
          {name}
        </a>
      ))}
      <a
        {...tab}
        className="cta cta-small"
        href="/#comprar"
        aria-label={`Comprar o ${SCANNER.name}`}
      >
        Comprar
      </a>
    </nav>
  );
}
