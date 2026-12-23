import publisher from '../store/publisher.json';

/** Dados de quem publica o app. O build da loja não sai enquanto faltar algum (withStoreRelease). */
export interface Publisher {
  legalName: string | null;
  cnpj: string | null;
  email: string | null;
  /** Endereço público da política no site. */
  privacyUrl: string | null;
}

export const PUBLISHER: Publisher = publisher;

export function publisherLines(p: Publisher = PUBLISHER): string[] {
  return [p.legalName, p.cnpj ? `CNPJ ${p.cnpj}` : null, p.email].filter(
    (line): line is string => !!line,
  );
}
