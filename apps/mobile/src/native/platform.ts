import { Platform } from 'react-native';

export const isIphone = Platform.OS === 'ios';

/** Escolhe o valor do sistema em uso. Único ponto de "se for iPhone" para textos e tokens. */
export function bySystem<T>(options: { android: T; iphone: T }): T {
  return isIphone ? options.iphone : options.android;
}
