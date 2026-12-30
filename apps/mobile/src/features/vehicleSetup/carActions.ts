import { forgetCarBattery } from '@/battery/batteryTest';
import { forgetCarClears } from '@/dtcClear/clearLog';
import { forgetCarDocuments } from '@/documents/documents';
import { forgetCarExpenses } from '@/expenses/expenses';
import { forgetCarChecks } from '@/history/checkCars';
import { forgetCarFreezes } from '@/history/freezeLog';
import { forgetCarChat } from '@/intelligence/chat';
import { forgetCarAnalysis } from '@/intelligence/history';
import { forgetCarLayout } from '@/features/live/liveLayout';
import { forgetCarShape } from '@/features/xray/settings';
import { forgetCar } from '@/maintenance/maintenance';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { forgetCarAlertRules } from '@/obd/alertRules';
import { forgetCarRecordings } from '@/obd/liveRecording';
import { forgetCarRepairs } from '@/repair/repairs';
import { forgetCarTrips } from '@/trip/tripRecorder';
import { forgetCarDrives } from '@/drives/driveStore';
import { forgetCarPerformance } from '@/performance/performanceStore';
import { preferences } from '@/preferences/preferences';
import { addCar, MAX_CARS, removeVehicle, updateCar, type Vehicle } from '@/vehicle/vehicle';
import { copy } from '@/copy/pt-BR';

/** Remove um carro (o ativo, se não disser qual) e tudo o que é dele. */
export function removeCarAndData(carId?: string): void {
  const id = removeVehicle(carId);
  if (id) {
    forgetCar(id);
    forgetCarExpenses(id);
    forgetCarDocuments(id);
    forgetCarLayout(id);
    forgetCarAlertRules(id);
    forgetCarRecordings(id);
    forgetCarChecks(id);
    forgetCarAnalysis(id);
    forgetCarChat(id);
    forgetCarTrips(id);
    forgetCarDrives(id);
    forgetCarPerformance(id);
    forgetCarBattery(id);
    forgetCarClears(id);
    forgetCarFreezes(id);
    forgetCarRepairs(id);
    forgetCarShape(id);
  }
  refreshRemindersNow();
}

/**
 * Salva o carro do cadastro: novo (vira o ativo) ou os dados de um que já existe.
 * Devolve uma mensagem de erro, ou null se salvou. Marca as boas-vindas como vistas.
 */
export function saveSetupVehicle(v: Vehicle, editCarId: string | null): string | null {
  if (editCarId) updateCar(editCarId, v);
  else if (addCar(v) === null) return copy.vehicleSetup.full(MAX_CARS);
  preferences().set('onboarding.done', '1');
  refreshRemindersNow(); // o nome do carro vai no texto do aviso
  return null;
}
