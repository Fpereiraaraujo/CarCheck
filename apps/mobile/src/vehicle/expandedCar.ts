import { getGarage, type Car } from './vehicle';

/**
 * Carro liberado para ler os parâmetros expandidos com o scanner real (ADR 0104): só o Kia Cerato
 * de teste do Fernando, e nunca na versão da loja. Ampliar a lista exige nova decisão dele.
 */
export function allowsExpandedReal(car: Pick<Car, 'make' | 'model'> | null): boolean {
  if (process.env.EXPO_PUBLIC_CARCHECK_STORE === '1' || !car) return false;
  return (
    car.make.trim().toLowerCase() === 'kia' && /^cerato\b/.test(car.model.trim().toLowerCase())
  );
}

export function activeCarAllowsExpanded(): boolean {
  const garage = getGarage();
  return allowsExpandedReal(garage.cars.find((c) => c.id === garage.activeId) ?? null);
}
