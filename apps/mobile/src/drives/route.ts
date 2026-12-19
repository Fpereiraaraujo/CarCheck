/**
 * Traçado da viagem pelo GPS do celular (decisão do Fernando de 19/12, ADR 0017): fica só no
 * aparelho, nunca é enviado. Guardamos poucos pontos, arredondados a ~1 m.
 */
export type RoutePoint = readonly [lat: number, lng: number];

/** Ponto novo só a partir desta distância do anterior. */
export const MIN_STEP_M = 25;
/** Máximo de pontos por viagem: passou disso, fica um sim, um não. */
export const MAX_POINTS = 300;
/** Leitura de GPS com erro maior que isto é descartada. */
export const MAX_ACCURACY_M = 50;

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceM(a: RoutePoint, b: RoutePoint): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export function addPoint(
  route: readonly RoutePoint[],
  lat: number,
  lng: number,
  accuracyM: number | null,
): RoutePoint[] {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return [...route];
  if (accuracyM !== null && accuracyM > MAX_ACCURACY_M) return [...route];
  const p: RoutePoint = [round5(lat), round5(lng)];
  const last = route[route.length - 1];
  if (last && distanceM(last, p) < MIN_STEP_M) return [...route];
  const next = [...route, p];
  return next.length > MAX_POINTS ? next.filter((_, i) => i % 2 === 0 || i === next.length - 1) : next;
}

/** Pontos projetados numa caixa largura × altura (equirretangular, bom para trechos de cidade). */
export function projectRoute(
  route: readonly RoutePoint[],
  width: number,
  height: number,
  pad = 8,
): { x: number; y: number }[] {
  if (route.length === 0) return [];
  const lats = route.map((p) => p[0]);
  const lngs = route.map((p) => p[1]);
  const midLat = rad((Math.min(...lats) + Math.max(...lats)) / 2);
  const xs = route.map((p) => p[1] * Math.cos(midLat));
  const ys = route.map((p) => p[0]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1e-9;
  const spanY = Math.max(...ys) - minY || 1e-9;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  return route.map((_, i) => ({
    x: offX + ((xs[i] ?? 0) - minX) * scale,
    // Norte para cima.
    y: height - (offY + ((ys[i] ?? 0) - minY) * scale),
  }));
}
