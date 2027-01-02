import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';

import { subscribeReadings } from '@/carHistory/readings';
import { saveTripProfile } from '@/carHistory/store';
import { getExpenses } from '@/expenses/expenses';
import { getMonitorState } from '@/monitor/monitor';
import { scheduleTimer } from '@/monitor/timers';
import { watchLocation } from '@/native/location';
import { useObd } from '@/obd/ObdProvider';
import { parseDisplacement, type TripFuel } from '@/trip/fuel';
import { getGarage, type Car } from '@/vehicle/vehicle';

import { announceDrive } from './announceDrive';
import {
  DriveRecorder,
  getDriveState,
  subscribeDrive,
  type DriveContext,
  type RecorderDeps,
} from './driveRecorder';

/** Combustível da estimativa: o do cadastro; flex usa o último abastecimento (ou gasolina). */
export function driveContextFor(car: Car | null, lastFuel: TripFuel | null): DriveContext {
  if (!car) return { carId: null, displacementL: null, fuel: null, fuelAssumed: false };
  const displacementL = parseDisplacement(car.engine);
  if (car.fuel === 'DIESEL')
    return { carId: car.id, displacementL, fuel: null, fuelAssumed: false };
  if (car.fuel === 'GASOLINE' || car.fuel === 'ETHANOL')
    return { carId: car.id, displacementL, fuel: car.fuel, fuelAssumed: false };
  return {
    carId: car.id,
    displacementL,
    fuel: lastFuel ?? 'GASOLINE',
    fuelAssumed: lastFuel === null,
  };
}

function currentContext(): DriveContext {
  const g = getGarage();
  const car = g.cars.find((c) => c.id === g.activeId) ?? null;
  const last = getExpenses().find(
    (e) =>
      e.carId === car?.id &&
      e.category === 'FUEL' &&
      (e.fuelType === 'GASOLINE' || e.fuelType === 'ETHANOL'),
  );
  const lastFuel =
    last?.fuelType === 'GASOLINE' || last?.fuelType === 'ETHANOL' ? last.fuelType : null;
  return driveContextFor(car, lastFuel);
}

/** Os testes de tela desligam o laço (ele lê o scanner simulado sozinho a cada poucos segundos). */
let autoStart = process.env.NODE_ENV !== 'test';
export function setDriveAutoStartForTests(on: boolean): void {
  autoStart = on;
}

const RECORDER_DEPS: RecorderDeps = {
  now: () => Date.now(),
  // Com o monitoramento ligado, vale também com o app fora da tela (ADR 0028).
  wait: (ms) => new Promise((r) => void scheduleTimer(ms, r)),
  reconnecting: () => getMonitorState().status === 'RUNNING',
  context: currentContext,
  hasCar: (id) => getGarage().cars.some((c) => c.id === id),
  watchGps: (onFix) => watchLocation((f) => onFix(f.lat, f.lng, f.accuracy)),
  saveProfile: saveTripProfile,
  newId: (now) => `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
};

const DriveContextReact = createContext<DriveRecorder | null>(null);

/** Liga o diário de viagens ao scanner enquanto o app está aberto. */
export function DriveProvider({ children }: { children: ReactNode }) {
  const { service } = useObd();
  const recorder = useMemo(() => new DriveRecorder(service, RECORDER_DEPS), [service]);
  useEffect(() => {
    if (!autoStart) return undefined;
    void recorder.start();
    const offReadings = subscribeReadings((s) => recorder.onReadings(s));
    let saved: string | null = null;
    const off = subscribeDrive(() => {
      const s = getDriveState();
      if (s.status !== 'SAVED' || s.record.id === saved) return;
      saved = s.record.id;
      announceDrive(s.record);
    });
    return () => {
      recorder.stop();
      off();
      offReadings();
    };
  }, [recorder]);
  return <DriveContextReact.Provider value={recorder}>{children}</DriveContextReact.Provider>;
}

export function useDriveRecorder(): DriveRecorder | null {
  return useContext(DriveContextReact);
}
