// Garante que todo pacote nativo instalado usa a versão que o Expo SDK em uso espera
// (bundledNativeModules.json do pacote `expo`). Substitui o `npx expo install --check`,
// que depende de acesso à rede da Expo.
import { existsSync, readFileSync } from 'node:fs';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const expected = readJson('node_modules/expo/bundledNativeModules.json');

const matches = (version, spec) => {
  const clean = spec.replace(/^[~^]/, '');
  if (!/^\d/.test(clean)) return true;
  const [v, s] = [version.split('.'), clean.split('.')];
  if (spec.startsWith('~')) return v[0] === s[0] && v[1] === s[1];
  if (spec.startsWith('^')) return v[0] === s[0];
  return version === clean;
};

const mismatches = Object.entries(expected).flatMap(([name, spec]) => {
  const path = `node_modules/${name}/package.json`;
  if (!existsSync(path)) return [];
  const { version } = readJson(path);
  return matches(version, spec) ? [] : [`${name}: instalado ${version}, SDK espera ${spec}`];
});

if (mismatches.length > 0) {
  console.error('Versões incompatíveis com o Expo SDK:\n- ' + mismatches.join('\n- '));
  process.exit(1);
}
console.log(`OK: ${Object.keys(expected).length} módulos conferidos contra o Expo SDK.`);
