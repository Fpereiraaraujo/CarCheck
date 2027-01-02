import { hasNativeModule } from './optionalModules';

/**
 * A versão da loja sai sem o traçado por GPS: o Google exige justificar a localização precisa, e
 * o traçado é opcional. Os traçados já gravados continuam no celular. Para religar, tire esta
 * condição e a exclusão do expo-location e das permissões em plugins/withStoreRelease.js.
 */
export const gpsAvailable = (): boolean => process.env.EXPO_PUBLIC_CARCHECK_STORE !== '1';

type LocationModule = typeof import('expo-location');

/** expo-location, se existir neste build (build antigo e Jest seguem sem GPS). */
function load(): LocationModule | null {
  if (!gpsAvailable()) return null;
  if (!hasNativeModule('ExpoLocation')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    return require('expo-location') as LocationModule;
  } catch {
    return null;
  }
}

export type LocationPermission = 'GRANTED' | 'DENIED' | 'UNAVAILABLE';

/** Pede a localização "só com o app aberto". Nunca pede em segundo plano. */
export async function requestLocation(): Promise<LocationPermission> {
  const mod = load();
  if (!mod) return 'UNAVAILABLE';
  try {
    const r = await mod.requestForegroundPermissionsAsync();
    return r.granted ? 'GRANTED' : 'DENIED';
  } catch {
    return 'DENIED';
  }
}

export async function hasLocationPermission(): Promise<boolean> {
  const mod = load();
  if (!mod) return false;
  try {
    return (await mod.getForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export interface Fix {
  lat: number;
  lng: number;
  accuracy: number | null;
}

/** Acompanha a posição. Devolve a função que para (ou null sem GPS/permissão). */
export async function watchLocation(onFix: (fix: Fix) => void): Promise<(() => void) | null> {
  const mod = load();
  if (!mod || !(await hasLocationPermission())) return null;
  try {
    const sub = await mod.watchPositionAsync(
      { accuracy: mod.Accuracy.Balanced, distanceInterval: 20, timeInterval: 3000 },
      (pos) =>
        onFix({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
        }),
    );
    return () => sub.remove();
  } catch {
    return null;
  }
}
