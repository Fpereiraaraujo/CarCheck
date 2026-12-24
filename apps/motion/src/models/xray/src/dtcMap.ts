import type { PartId } from './parts';
import { systemOf, type SystemId } from './systems';

/** Origem das associações: definições genéricas da SAE J2012 (equivalente à ISO 15031-6). */
export const DTC_SOURCE = 'SAE J2012 / ISO 15031-6';

const CYLINDERS = ['cyl1', 'cyl2', 'cyl3', 'cyl4'] as const;
const INJECTORS = ['inj1', 'inj2', 'inj3', 'inj4'] as const;
/** Mistura pobre ou rica: a central vê o efeito, não a peça. */
const MIXTURE: readonly PartId[] = ['intake', 'mafSensor', ...INJECTORS, 'fuelPump', 'o2Front'];

/** Faixas de códigos genéricos e onde começar a olhar; a primeira peça é a principal. */
const RANGES: readonly (readonly [from: number, to: number, parts: readonly PartId[]])[] = [
  [0x0010, 0x0014, ['camshaft', 'camSensor']],
  [0x0016, 0x0016, ['camshaft', 'camSensor', 'crankSensor']],
  [0x0030, 0x0032, ['o2Front']],
  [0x0036, 0x0038, ['o2Rear']],
  [0x0087, 0x0089, ['fuelPump', 'fuelFilter', 'fuelLine', ...INJECTORS]],
  [0x0100, 0x0104, ['mafSensor', 'airFilter']],
  [0x0105, 0x0109, ['mapSensor', 'intake']],
  [0x0110, 0x0114, ['mafSensor', 'airFilter']],
  [0x0115, 0x0119, ['coolantSensor', 'harness']],
  [0x0120, 0x0124, ['throttle']],
  [0x0125, 0x0126, ['thermostat', 'coolantSensor']],
  [0x0128, 0x0128, ['thermostat', 'coolantSensor']],
  [0x0130, 0x0135, ['o2Front']],
  [0x0136, 0x0141, ['o2Rear']],
  [0x0170, 0x0172, MIXTURE],
  [0x0190, 0x0194, ['fuelLine', 'fuelPump']],
  [0x0200, 0x0200, INJECTORS],
  [0x0201, 0x0201, ['inj1']],
  [0x0202, 0x0202, ['inj2']],
  [0x0203, 0x0203, ['inj3']],
  [0x0204, 0x0204, ['inj4']],
  [0x0217, 0x0217, ['radiator', 'fan', 'thermostat', 'waterPump', 'reservoir']],
  [0x0220, 0x0223, ['throttle']],
  [0x0230, 0x0233, ['fuelPump']],
  [0x0234, 0x0234, ['turbo']],
  [0x0243, 0x0250, ['turbo']],
  [0x0261, 0x0263, ['inj1']],
  [0x0264, 0x0266, ['inj2']],
  [0x0267, 0x0269, ['inj3']],
  [0x0270, 0x0272, ['inj4']],
  [0x0299, 0x0299, ['turbo', 'intake']],
  [0x0300, 0x0300, CYLINDERS],
  [0x0301, 0x0301, ['cyl1', 'inj1']],
  [0x0302, 0x0302, ['cyl2', 'inj2']],
  [0x0303, 0x0303, ['cyl3', 'inj3']],
  [0x0304, 0x0304, ['cyl4', 'inj4']],
  [0x0325, 0x0329, ['knockSensor']],
  [0x0335, 0x0339, ['crankSensor']],
  [0x0340, 0x0344, ['camSensor']],
  // A letra da bobina (A, B...) não é, com certeza, o número do cilindro: mostra as quatro.
  [0x0350, 0x0354, CYLINDERS],
  [0x0420, 0x0422, ['catalyst', 'o2Rear']],
  [0x0440, 0x0459, ['evap', 'fuelTank']],
  [0x0460, 0x0464, ['fuelTank']],
  [0x0480, 0x0483, ['fan']],
  [0x0500, 0x0503, ['gearbox', 'wheelSensors']],
  [0x0505, 0x0507, ['throttle']],
  [0x0520, 0x0524, ['oilPan', 'engine']],
  [0x0560, 0x0563, ['battery', 'alternator']],
  [0x0600, 0x0606, ['ecu']],
  [0x0615, 0x0617, ['starter']],
  [0x0620, 0x0622, ['alternator']],
  [0x0627, 0x0629, ['fuelPump']],
  [0x0641, 0x0643, ['ecu', 'harness']],
  [0x0651, 0x0653, ['ecu', 'harness']],
  [0x0700, 0x0739, ['gearbox']],
  [0x0740, 0x0744, ['gearbox', 'clutch']],
  [0x0745, 0x0799, ['gearbox']],
  [0x2096, 0x2097, ['o2Rear']],
  [0x2100, 0x2119, ['throttle']],
  [0x2120, 0x2128, ['pedal']],
  [0x2135, 0x2135, ['throttle']],
  [0x2138, 0x2138, ['pedal']],
  [0x2176, 0x2176, ['throttle']],
  [0x2177, 0x2178, MIXTURE],
  [0x2187, 0x2188, MIXTURE],
  [0x2195, 0x2196, ['o2Front']],
  [0x2270, 0x2271, ['o2Rear']],
  [0x2279, 0x2279, ['intake']],
  [0x2a00, 0x2a00, ['o2Front']],
];

/**
 * Onde olhar para um código. Vazio quando o código é da montadora, de outro sistema ou de uma
 * peça que o desenho não tem: a tela diz isso em vez de apontar para o lugar errado.
 */
export function partsForDtc(code: string): readonly PartId[] {
  const c = code.trim().toUpperCase();
  if (!/^P[02][0-9A-F]{3}$/.test(c)) return [];
  const n = parseInt(c.slice(1), 16);
  return RANGES.find(([from, to]) => n >= from && n <= to)?.[2] ?? [];
}

/** Sistemas de um código, sem repetir, o principal primeiro. */
export function systemsForDtc(code: string): SystemId[] {
  return [...new Set(partsForDtc(code).map(systemOf))];
}

const COVERED = new Set(RANGES.flatMap(([, , parts]) => parts));
const OTHER_MODULES: ReadonlySet<PartId> = new Set([
  'airbag',
  'abs',
  'brakes',
  'wheelSensors',
  'gearbox',
  'clutch',
]);

/**
 * Como a peça aparece no diagnóstico eletrônico genérico:
 * codes = existem códigos genéricos do motor para ela; otherModule = quem vigia é outro módulo
 * (airbag, ABS, câmbio), que a verificação do motor não lê; none = peça mecânica, sem código próprio.
 */
export type PartCoverage = 'codes' | 'otherModule' | 'none';

export function coverageOf(part: PartId): PartCoverage {
  return OTHER_MODULES.has(part) ? 'otherModule' : COVERED.has(part) ? 'codes' : 'none';
}

/** Cilindros que perdem a queima no desenho (P0300: a central não disse qual, então nenhum). */
export function misfireCylinders(codes: readonly string[]): number[] {
  const found = codes.flatMap((c) => {
    const m = /^P030([1-4])$/.exec(c.trim().toUpperCase());
    return m?.[1] ? [Number(m[1])] : [];
  });
  return [...new Set(found)].sort();
}
