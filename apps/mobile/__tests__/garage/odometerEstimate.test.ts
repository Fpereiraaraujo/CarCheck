import type { DriveRecord } from '@/drives/driveStore';
import { estimateOdometer } from '@/drives/odometerEstimate';

const drive = (patch: Partial<DriveRecord>) =>
  ({ carId: 'a', origin: 'REAL', startedAt: 2000, km: 60.4, ...patch }) as DriveRecord;
const car = { id: 'a', odometerKm: 100_000, odometerAt: 1000 };

describe('quilometragem estimada pelo diário', () => {
  it('soma só viagens reais deste carro depois da última quilometragem', () => {
    const drives = [
      drive({}),
      drive({ km: 60.4 }),
      drive({ km: 500, origin: 'SIMULATED' }),
      drive({ km: 500, carId: 'b' }),
      drive({ km: 500, startedAt: 500 }),
    ];
    expect(estimateOdometer(car, drives)).toEqual({ drivenKm: 120, km: 100_120 });
  });

  it('sem quilometragem informada ou com pouco rodado não estima nada', () => {
    expect(estimateOdometer({ ...car, odometerKm: null }, [drive({ km: 500 })])).toBeNull();
    expect(estimateOdometer(car, [drive({ km: 99.9 })])).toBeNull();
  });
});
