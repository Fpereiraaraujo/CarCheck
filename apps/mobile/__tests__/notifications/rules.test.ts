import { parseRemoteMessage } from '@/alerts/delivery';
import { applyObservations } from '@/alerts/engine';
import { routeFromNotification } from '@/alerts/nativeNotifications';
import { milObservations } from '@/alerts/rules/mil';
import { DEFAULT_SETTINGS } from '@/alerts/settings';
import { ALERT_CATEGORIES, EMPTY_STATE } from '@/alerts/types';
import { CHANNELS, channelFor } from '@/notifications/channels';
import { gateAllows, EMPTY_GATE, MAX_PER_WINDOW, WINDOW_MS } from '@/notifications/gate';

const mil = (on: boolean, at: number, dtcCount = 1) => ({
  on,
  dtcCount,
  at,
  origin: 'REAL' as const,
});

describe('canais por categoria (ADR 0019)', () => {
  it('toda categoria tem um canal próprio e existente', () => {
    const ids = new Set(CHANNELS.map((c) => c.id));
    for (const c of ALERT_CATEGORIES) expect(ids.has(channelFor(c))).toBe(true);
    const alertChannels = ALERT_CATEGORIES.map((c) => channelFor(c));
    expect(new Set(alertChannels).size).toBe(alertChannels.length);
  });

  it('o canal do serviço fixo é silencioso', () => {
    expect(CHANNELS.find((c) => c.id === 'monitoramento')?.importance).toBe('LOW');
  });
});

describe('limite geral de notificações', () => {
  it('passa até o limite na janela e corta o resto, menos crítico', () => {
    let g = EMPTY_GATE;
    const results: boolean[] = [];
    for (let i = 0; i < MAX_PER_WINDOW + 2; i++) {
      const r = gateAllows(g, 'warning', 1000 + i);
      g = r.state;
      results.push(r.allowed);
    }
    expect(results.filter(Boolean)).toHaveLength(MAX_PER_WINDOW);
    expect(gateAllows(g, 'critical', 2000).allowed).toBe(true);
    expect(gateAllows(g, 'warning', 1000 + WINDOW_MS + 10).allowed).toBe(true);
  });
});

describe('luz de injeção no monitoramento', () => {
  it('precisa de duas leituras seguidas e avisa uma vez', () => {
    let s = EMPTY_STATE;
    let r = applyObservations(s, milObservations(mil(true, 1), 'car-1', DEFAULT_SETTINGS), 1);
    expect(r.fresh).toHaveLength(0);
    s = r.state;
    r = applyObservations(s, milObservations(mil(true, 2), 'car-1', DEFAULT_SETTINGS), 2);
    expect(r.fresh).toHaveLength(1);
    expect(r.fresh[0]?.route).toBe('/diagnostico');
    s = r.state;
    r = applyObservations(s, milObservations(mil(true, 3), 'car-1', DEFAULT_SETTINGS), 3);
    expect(r.fresh).toHaveLength(0);
  });

  it('apagou: fecha como "não apareceu mais", nunca como reparado', () => {
    let s = EMPTY_STATE;
    for (const at of [1, 2])
      s = applyObservations(s, milObservations(mil(true, at), 'c', DEFAULT_SETTINGS), at).state;
    s = applyObservations(s, milObservations(mil(false, 3), 'c', DEFAULT_SETTINGS), 3).state;
    expect(s.alerts[0]?.status).toBe('unconfirmed');
  });

  it('respeita a categoria desligada', () => {
    expect(milObservations(mil(true, 1), 'c', { ...DEFAULT_SETTINGS, diagnostic: false })).toEqual(
      [],
    );
  });
});

describe('pushes do CarCheck', () => {
  const data = {
    source: 'carcheck-remote',
    messageId: 'msg-1',
    url: '/manutencao',
    severity: 'warning',
  };

  it('lê só o que é nosso e com rota segura', () => {
    expect(parseRemoteMessage('Oi', 'Corpo', data, routeFromNotification)).toEqual({
      id: 'msg-1',
      title: 'Oi',
      body: 'Corpo',
      url: '/manutencao',
      severity: 'warning',
    });
    expect(
      parseRemoteMessage('Oi', '', { ...data, source: 'x' }, routeFromNotification),
    ).toBeNull();
    expect(parseRemoteMessage('', 'x', data, routeFromNotification)).toBeNull();
    expect(
      parseRemoteMessage('Oi', '', { ...data, url: 'https://mal.example' }, routeFromNotification)
        ?.url,
    ).toBeNull();
  });

  it('rota de notificação recusa endereços externos', () => {
    expect(routeFromNotification({ url: '/alertas/al-1' })).toBe('/alertas/al-1');
    expect(routeFromNotification({ url: '//mal.example' })).toBeNull();
    expect(routeFromNotification({ url: 'javascript:alert(1)' })).toBeNull();
  });
});
