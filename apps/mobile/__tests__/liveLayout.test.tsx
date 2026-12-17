import { ALL_LIVE_READINGS } from '@carcheck/obd-core';

import {
  arrangedSensors,
  DEFAULT_LAYOUT,
  forgetCarLayout,
  getLayout,
  LIVE_LAYOUT_VERSION,
  moved,
  moveSensor,
  parseLayouts,
  resetLayout,
  toggledPin,
  togglePin,
} from '@/features/live/liveLayout';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

describe('personalização dos sensores do Avançado', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('fixados vão para o topo, na ordem escolhida', () => {
    const l = toggledPin(toggledPin(DEFAULT_LAYOUT, 'CONTROL_MODULE_VOLTAGE'), 'COOLANT_TEMP');
    expect(arrangedSensors(l).slice(0, 3)).toEqual([
      'COOLANT_TEMP',
      'CONTROL_MODULE_VOLTAGE',
      'ENGINE_RPM',
    ]);
    expect(arrangedSensors(toggledPin(l, 'COOLANT_TEMP'))[0]).toBe('CONTROL_MODULE_VOLTAGE');
  });

  it('setas trocam vizinhos do mesmo grupo e não cruzam fixado com não fixado', () => {
    const down = moved(DEFAULT_LAYOUT, 'ENGINE_RPM', 1);
    expect(arrangedSensors(down).slice(0, 2)).toEqual(['VEHICLE_SPEED', 'ENGINE_RPM']);
    expect(moved(DEFAULT_LAYOUT, 'ENGINE_RPM', -1)).toBe(DEFAULT_LAYOUT);
    const pinned = toggledPin(DEFAULT_LAYOUT, 'THROTTLE_POS');
    expect(moved(pinned, 'THROTTLE_POS', 1)).toBe(pinned);
  });

  it('salva por carro, ignora versão antiga e completa sensores que faltarem', () => {
    togglePin('car-a', 'COOLANT_TEMP');
    moveSensor('car-b', 'ENGINE_RPM', 1);
    expect(getLayout('car-a').pinned).toEqual(['COOLANT_TEMP']);
    expect(getLayout('car-b').pinned).toEqual([]);
    expect(arrangedSensors(getLayout('car-b'))[1]).toBe('ENGINE_RPM');
    forgetCarLayout('car-a');
    expect(getLayout('car-a')).toBe(DEFAULT_LAYOUT);
    resetLayout('car-b');
    expect(getLayout('car-b')).toBe(DEFAULT_LAYOUT);

    expect(parseLayouts(JSON.stringify({ v: 0, layouts: { x: { order: [] } } }))).toEqual({});
    expect(parseLayouts('{quebrado')).toEqual({});
    const partial = parseLayouts(
      JSON.stringify({
        v: LIVE_LAYOUT_VERSION,
        layouts: { x: { order: ['COOLANT_TEMP', 'INEXISTENTE', 'COOLANT_TEMP'], pinned: ['X'] } },
      }),
    );
    expect(partial.x?.order[0]).toBe('COOLANT_TEMP');
    expect(partial.x?.order).toHaveLength(ALL_LIVE_READINGS.length);
    expect(partial.x?.pinned).toEqual([]);
  });
});
