import { applyObservations, markRead, parseState, setArchived } from '@/alerts/engine';
import { EMPTY_STATE, type Observation } from '@/alerts/types';

const obs = (level: number | null, at: number, extra: Partial<Observation> = {}): Observation => ({
  key: 'fuel.low:car-1:tank',
  ruleId: 'fuel.low',
  category: 'fuel',
  carId: 'car-1',
  origin: 'REAL',
  at,
  level,
  present: { title: 'Combustível baixo', body: `x ${at}`, severity: 'warning', source: 'ecu' },
  ...extra,
});

describe('motor de alertas', () => {
  it('várias leituras iguais geram um único alerta e um único aviso', () => {
    let s = EMPTY_STATE;
    let notified = 0;
    for (let i = 0; i < 30; i++) {
      const r = applyObservations(s, [obs(2, i * 1000)], i * 1000);
      s = r.state;
      notified += r.fresh.length;
    }
    expect(s.alerts).toHaveLength(1);
    expect(notified).toBe(1);
    expect(s.alerts[0]?.body).toBe('x 29000'); // atualizado em silêncio
  });

  it('respeita amostras e tempo mínimos antes de abrir', () => {
    const need = { samples: 3, ms: 5000 };
    let s = applyObservations(EMPTY_STATE, [obs(2, 0, { need })], 0).state;
    s = applyObservations(s, [obs(2, 1000, { need })], 1000).state;
    s = applyObservations(s, [obs(2, 2000, { need })], 2000).state;
    expect(s.alerts).toHaveLength(0); // 3 amostras, mas só 2 s
    const r = applyObservations(s, [obs(2, 6000, { need })], 6000);
    expect(r.fresh).toHaveLength(1);
  });

  it('uma leitura perdida no meio não zera a contagem; duas seguidas, sim', () => {
    const need = { samples: 3, ms: 5000 };
    const run = (levels: (number | null)[]) => {
      let s = EMPTY_STATE;
      levels.forEach((level, i) => {
        s = applyObservations(s, [obs(level, i * 3000, { need })], i * 3000).state;
      });
      return s.alerts.length;
    };
    expect(run([2, 2, null, 2])).toBe(1);
    expect(run([2, 2, null, null, 2])).toBe(0);
  });

  it('amostras de ontem não contam para o aviso de hoje', () => {
    const need = { samples: 3, ms: 5000 };
    const day = 24 * 3_600_000;
    let s = applyObservations(EMPTY_STATE, [obs(2, 0, { need })], 0).state;
    s = applyObservations(s, [obs(2, 3000, { need })], 3000).state;
    s = applyObservations(s, [obs(2, day, { need })], day).state;
    expect(s.alerts).toHaveLength(0);
  });

  it('leitura sem dado (null) não fecha nem abre: alerta não some quando a conexão cai', () => {
    let s = applyObservations(EMPTY_STATE, [obs(2, 0)], 0).state;
    s = applyObservations(s, [obs(null, 1000)], 1000).state;
    expect(s.alerts[0]?.status).toBe('active');
    s = applyObservations(s, [obs(0, 2000)], 2000).state;
    expect(s.alerts[0]?.status).toBe('resolved');
    expect(s.alerts[0]?.resolvedAt).toBe(2000);
  });

  it('piorar avisa de novo e volta a não lida; melhorar dentro do episódio não avisa', () => {
    let s = applyObservations(EMPTY_STATE, [obs(2, 0)], 0).state;
    s = markRead(s, 'ALL', 10);
    const worse = applyObservations(
      s,
      [
        obs(3, 100, {
          present: { title: 'Muito baixo', body: 'y', severity: 'warning', source: 'ecu' },
        }),
      ],
      100,
    );
    expect(worse.fresh).toHaveLength(1);
    expect(worse.state.alerts[0]?.readAt).toBeUndefined();
    expect(worse.state.alerts[0]?.title).toBe('Muito baixo');
    const better = applyObservations(worse.state, [obs(2, 200)], 200);
    expect(better.fresh).toHaveLength(0);
    expect(better.state.alerts).toHaveLength(1);
  });

  it('superaquecimento que volta avisa de novo, mesmo logo depois de outro aviso', () => {
    const MIN = 60_000;
    const hot = (at: number) =>
      obs(2, at, { present: { title: 'Quente', body: '', severity: 'critical', source: 'ecu' } });
    // Fechou como atenção e voltou como crítico em seguida.
    let s = applyObservations(EMPTY_STATE, [obs(1, 0)], 0).state;
    s = applyObservations(s, [obs(0, MIN)], MIN).state;
    let r = applyObservations(s, [hot(2 * MIN)], 2 * MIN);
    expect(r.fresh).toHaveLength(1);
    // Crítico que oscila: silêncio curto, não de meia hora.
    s = applyObservations(r.state, [obs(0, 3 * MIN)], 3 * MIN).state;
    r = applyObservations(s, [hot(4 * MIN)], 4 * MIN);
    expect(r.fresh).toHaveLength(0);
    s = applyObservations(r.state, [obs(0, 5 * MIN)], 5 * MIN).state;
    expect(applyObservations(s, [hot(8 * MIN)], 8 * MIN).fresh).toHaveLength(1);
  });

  it('voltar logo depois de fechar reabre o mesmo alerta sem avisar; depois do intervalo, alerta novo', () => {
    let s = applyObservations(EMPTY_STATE, [obs(2, 0)], 0).state;
    s = applyObservations(s, [obs(0, 1000)], 1000).state;
    const again = applyObservations(s, [obs(2, 2000)], 2000);
    expect(again.fresh).toHaveLength(0);
    expect(again.state.alerts).toHaveLength(1);
    expect(again.state.alerts[0]).toMatchObject({ status: 'active', occurrences: 2 });
    let t = applyObservations(again.state, [obs(0, 3000)], 3000).state;
    const hour = 60 * 60_000;
    const later = applyObservations(t, [obs(2, hour)], hour);
    expect(later.fresh).toHaveLength(1);
    t = later.state;
    expect(t.alerts).toHaveLength(2);
  });

  it('ler não resolve: leitura e situação são independentes', () => {
    let s = applyObservations(EMPTY_STATE, [obs(2, 0)], 0).state;
    s = markRead(s, 'ALL', 5);
    expect(s.alerts[0]).toMatchObject({ status: 'active', readAt: 5 });
    s = setArchived(s, s.alerts[0]!.id, true, 6);
    expect(s.alerts[0]?.status).toBe('active');
  });

  it('o estado salvo evita disparar de novo ao reabrir o app', () => {
    const s = applyObservations(EMPTY_STATE, [obs(2, 0)], 0).state;
    const reopened = parseState(JSON.stringify(s));
    const r = applyObservations(reopened, [obs(2, 5000)], 5000);
    expect(r.fresh).toHaveLength(0);
    expect(r.state.alerts).toHaveLength(1);
  });

  it('evento único não se repete com a mesma chave', () => {
    const ev = obs(1, 0, { key: 'diagnostic.done:car-1:r1', event: true, notify: false });
    let s = applyObservations(EMPTY_STATE, [ev], 0).state;
    s = applyObservations(s, [ev], 10).state;
    expect(s.alerts).toHaveLength(1);
  });

  it('estado salvo estranho começa do zero', () => {
    expect(parseState('{"v":9}')).toBe(EMPTY_STATE);
    expect(parseState('lixo')).toBe(EMPTY_STATE);
  });
});
