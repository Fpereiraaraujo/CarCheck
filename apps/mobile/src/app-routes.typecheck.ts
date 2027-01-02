/**
 * Prova de que o typecheck usa os tipos de rota gerados a partir de src/app (rotas tipadas).
 * Se os tipos estiverem ausentes ou velhos, as linhas com @ts-expect-error deixam de dar erro
 * e o próprio `tsc` falha. Arquivo só de tipos: nunca é importado pelo app.
 */
import type { Href } from 'expo-router';

export const validRoutes: Href[] = [
  '/',
  '/conexao',
  '/diagnostico',
  '/resultado',
  '/ajuda',
  '/ajustes',
  '/comprar',
  '/apagar-codigos',
  '/analise',
  '/bateria',
  '/hud',
  '/raio-x',
  '/testes-central',
  '/momento',
  '/conserto',
  '/diagnostico-expandido',
  '/consumo',
  '/manutencao',
  { pathname: '/manutencao/[item]', params: { item: 'OIL' } },
  '/gastos',
  '/documentos',
  '/gastos/novo',
  '/teste-scanner',
  '/seguranca',
  '/copia',
  { pathname: '/falha/[codigo]', params: { codigo: 'P0301' } },
];

// @ts-expect-error rota inexistente precisa ser recusada pelo compilador
export const invalidRoute: Href = '/rota-que-nao-existe';
