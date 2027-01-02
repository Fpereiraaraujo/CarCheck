import { isIphone } from '@/native/platform';

import { getGarage, type Car } from './vehicle';

/**
 * Carros liberados para ler os parâmetros expandidos com o scanner real (ADR 0104): só o Kia
 * Cerato e a Volkswagen Amarok 2012 de teste do Fernando, e nunca na versão da loja nem no
 * iPhone (ADR 0027). Ampliar a lista exige nova decisão dele.
 */
export function allowsExpandedReal(car: Pick<Car, 'make' | 'model' | 'year'> | null): boolean {
  if (process.env.EXPO_PUBLIC_CARCHECK_STORE === '1' || isIphone || !car) return false;
  const make = car.make.trim().toLowerCase();
  const model = car.model.trim().toLowerCase();
  if (make === 'kia') return /^cerato\b/.test(model);
  // A marca pode ter sido digitada à mão no cadastro.
  return (
    ['volkswagen', 'vw', 'volks'].includes(make) && /^amarok\b/.test(model) && car.year === 2012
  );
}

export function activeCarAllowsExpanded(): boolean {
  const garage = getGarage();
  return allowsExpandedReal(garage.cars.find((c) => c.id === garage.activeId) ?? null);
}
