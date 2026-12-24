import { R, type Resource } from '../resources/resources';

/**
 * A grade do Início (3 por fileira). O Raio-X abre já no modo explorar; tocar no anel abre a
 * tela inicial dele. As abas não se repetem aqui.
 */
export const HOME_FEATURES: readonly Resource[] = [
  { ...R.xray, href: { pathname: '/raio-x', params: { modo: 'explore' } } },
  R.purchase,
  R.fipe,
  R.battery,
  R.maintenance,
  R.history,
];
