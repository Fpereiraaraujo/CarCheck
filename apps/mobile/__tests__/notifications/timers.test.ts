import { setMonitorNativeForTests, type MonitorNativeModule } from '@/monitor/nativeMonitor';
import { scheduleTimer, setBackgroundTimers } from '@/monitor/timers';

/** Módulo nativo falso: `delay` só termina quando o teste manda. */
function fakeNative() {
  const pending: (() => void)[] = [];
  const delay = jest.fn(() => new Promise<boolean>((resolve) => pending.push(() => resolve(true))));
  setMonitorNativeForTests({ delay } as unknown as MonitorNativeModule);
  return { delay, fireAll: () => pending.splice(0).forEach((f) => f()) };
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  setBackgroundTimers(false);
  setMonitorNativeForTests(undefined);
  jest.useRealTimers();
});

describe('temporizadores do monitoramento (ADR 0019)', () => {
  it('com a tela parada (setTimeout congelado), o Android dispara; e só uma vez', async () => {
    const native = fakeNative();
    setBackgroundTimers(true);
    const fn = jest.fn();
    scheduleTimer(4_000, fn);
    expect(native.delay).toHaveBeenCalledWith(4_000);
    native.fireAll();
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(10_000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('cancelar vale para os dois', async () => {
    const native = fakeNative();
    setBackgroundTimers(true);
    const fn = jest.fn();
    scheduleTimer(1_000, fn)();
    native.fireAll();
    await flush();
    jest.advanceTimersByTime(5_000);
    expect(fn).not.toHaveBeenCalled();
  });

  it('sem monitoramento, não usa o Android', () => {
    const native = fakeNative();
    const fn = jest.fn();
    scheduleTimer(1_000, fn);
    jest.advanceTimersByTime(1_000);
    expect(native.delay).not.toHaveBeenCalled();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('build antigo, sem `delay`: continua no setTimeout', () => {
    setMonitorNativeForTests({} as unknown as MonitorNativeModule);
    setBackgroundTimers(true);
    const fn = jest.fn();
    scheduleTimer(1_000, fn);
    jest.advanceTimersByTime(1_000);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
