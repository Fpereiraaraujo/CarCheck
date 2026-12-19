import { useLocalSearchParams } from 'expo-router';

import { VehicleSetupScreen } from '@/features/vehicleSetup/VehicleSetupScreen';
import { getGarage } from '@/vehicle/vehicle';

/** Trocar marca/modelo/versão de um carro (`?id=`; sem id, o carro ativo). `?manual=1` abre no cadastro manual. */
export default function EditVehicle() {
  const { id, manual } = useLocalSearchParams<{ id?: string; manual?: string }>();
  return (
    <VehicleSetupScreen mode="edit" carId={id ?? getGarage().activeId} manual={manual === '1'} />
  );
}
