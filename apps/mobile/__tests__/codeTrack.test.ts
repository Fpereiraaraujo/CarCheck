import type { DiagnosticResult } from '@carcheck/obd-core';

import { codeTrack } from '@/history/compare';

const check = (
  id: number,
  codes: string[],
  { read = true, origin = 'REAL' }: { read?: boolean; origin?: string } = {},
) =>
  ({
    id: `r${id}`,
    origin,
    finishedAt: id * 1000,
    dtcs: codes.map((code) => ({ code, states: ['STORED'] })),
    queries: ['STORED_DTCS', 'PENDING_DTCS'].map((request) => ({
      request,
      status: read ? 'ANSWERED' : 'TIMEOUT',
    })),
  }) as unknown as DiagnosticResult;
const entries = (...r: DiagnosticResult[]) =>
  r.map((result) => ({ id: result.id, savedAt: 0, result }));

it('trajetória do código só com verificações que leram os códigos', () => {
  const now = check(5, ['P0301']);
  const past = entries(
    check(1, ['P0301']),
    check(2, []),
    check(3, [], { read: false }), // não leu: não é "sem o código"
    check(4, ['P0301'], { origin: 'SIMULATED' }),
    now,
    check(6, ['P0301']), // depois desta: não conta
  );
  expect(codeTrack('P0301', now, past)).toEqual({ seen: 2, checks: 3, firstAt: 1000 });
  expect(codeTrack('P0301', now, entries(check(2, [])))).toEqual({
    seen: 1,
    checks: 2,
    firstAt: 5000,
  });
  expect(codeTrack('P0301', now, [])).toBeNull();
  expect(codeTrack('P0301', check(7, ['P0301'], { read: false }), past)).toBeNull();
});
