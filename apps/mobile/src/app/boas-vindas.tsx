import { VehicleSetupScreen } from '@/features/vehicleSetup/VehicleSetupScreen';

/** Primeiro acesso: boas-vindas e cadastro do carro (sem conta). */
export default function Welcome() {
  return <VehicleSetupScreen mode="onboarding" />;
}
