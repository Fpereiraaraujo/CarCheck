import { copy } from '@/copy/pt-BR';
import type { Vehicle } from '@/vehicle/vehicle';

/** "Motor 1.6 · Automático · Flex": só o que foi preenchido. */
export function vehicleDetails(v: Vehicle): string {
  return [
    v.engine ? copy.vehicle.engineLabel(v.engine) : '',
    v.transmission ? copy.vehicle.transmissions[v.transmission] : '',
    v.fuel ? copy.vehicle.fuels[v.fuel] : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
