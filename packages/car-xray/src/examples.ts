/** Defeitos de exemplo, para conhecer o Raio-X sem scanner. Números inventados, sempre avisados. */
export interface XrayExample {
  id: 'normal' | 'misfire' | 'overheat' | 'battery' | 'catalyst';
  code: string | null;
  coolantC: number;
  volts: number;
  fuelPct: number;
}

export const XRAY_EXAMPLES: readonly XrayExample[] = [
  { id: 'normal', code: null, coolantC: 91, volts: 14.1, fuelPct: 62 },
  { id: 'misfire', code: 'P0303', coolantC: 92, volts: 14.1, fuelPct: 62 },
  { id: 'overheat', code: 'P0217', coolantC: 118, volts: 14.0, fuelPct: 48 },
  { id: 'battery', code: 'P0562', coolantC: 90, volts: 11.7, fuelPct: 55 },
  { id: 'catalyst', code: 'P0420', coolantC: 93, volts: 14.2, fuelPct: 34 },
];

export const EXAMPLE_IDLE_RPM = 780;
export const EXAMPLE_REV_RPM = 4300;

/** Próxima rotação do exemplo, a cada ~100 ms; falhando, a marcha lenta oscila. */
export function nextExampleRpm(rpm: number, revving: boolean, rough: boolean, tick: number) {
  const target =
    (revving ? EXAMPLE_REV_RPM : EXAMPLE_IDLE_RPM) + Math.sin(tick * 1.7) * (rough ? 55 : 9);
  return rpm + (target - rpm) * (revving ? 0.25 : 0.19);
}
