import type { ImageSourcePropType } from 'react-native';

/**
 * Logotipos de fabricantes. Logotipo é marca registrada: só entra aqui com autorização escrita
 * da fabricante (ou licença que permita o uso no app), registrada em docs/adr/0014.
 * Até lá a lista fica vazia e o app mostra as iniciais da marca num selo roxo.
 *
 * Para incluir um: salve o arquivo em assets/brands/<chave>.png, adicione
 * `<chave>: require('../../assets/brands/<chave>.png')` abaixo e use a mesma chave em `logo`
 * no pacote do catálogo.
 */
export const brandLogos: Readonly<Record<string, ImageSourcePropType>> = {};
