// Build da Google Play (EXPO_PUBLIC_CARCHECK_STORE=1, ver scripts/build-store.ps1). Sem a
// variável, nada muda nos builds de teste. Com ela:
// - recusa variável de piloto (servidor no PC, FIPE, histórico) e dados da empresa em branco;
// - assina com a chave de envio, lida de variáveis de ambiente (o repositório é público);
// - tira o GPS: localização só até o Android 11, onde o Bluetooth exige, e sem os serviços do
//   expo-location. Para religar o traçado, ver src/native/location.ts.
const { withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins');

const STORE_FLAG = 'EXPO_PUBLIC_CARCHECK_STORE';
const LOCATION = [
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
];
const LOCATION_SERVICES = [
  'expo.modules.location.services.LocationTaskService',
  'expo.modules.location.next.locationForegroundService.LocationForegroundService',
];

/** O que impede publicar: lista vazia quando está tudo certo. */
function storeProblems(env, publisher) {
  const pilot = Object.keys(env)
    .filter((k) => k.startsWith('EXPO_PUBLIC_CARCHECK_') && k !== STORE_FLAG && env[k])
    .map((k) => `variável de piloto ligada: ${k}`);
  const missing = Object.keys(publisher)
    .filter((k) => !publisher[k])
    .map((k) => `falta ${k} em apps/mobile/store/publisher.json`);
  return [...pilot, ...missing];
}

const SIGNING = `
        release {
            // carcheck: assinatura da loja
            def keystore = System.getenv('CARCHECK_KEYSTORE')
            if (keystore) {
                storeFile file(keystore)
                storePassword System.getenv('CARCHECK_KEYSTORE_PASSWORD')
                keyAlias System.getenv('CARCHECK_KEY_ALIAS')
                keyPassword System.getenv('CARCHECK_KEYSTORE_PASSWORD')
            }
        }`;

function applyStoreSigning(gradle) {
  if (gradle.includes('carcheck: assinatura da loja')) return gradle;
  const out = gradle
    .replace(/signingConfigs \{/, (m) => m + SIGNING)
    .replace(
      /(buildTypes \{[\s\S]*?release \{[\s\S]*?signingConfig signingConfigs\.)debug/,
      '$1release',
    );
  // O modelo do Expo mudou: melhor parar do que publicar com a chave de teste.
  if (!out.includes('signingConfig signingConfigs.release') || !out.includes(SIGNING))
    throw new Error('Não foi possível configurar a assinatura da loja no build.gradle.');
  return out;
}

function applyStoreManifest(manifest) {
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  const others = (manifest['uses-permission'] ?? []).filter(
    (p) => !LOCATION.includes(p.$['android:name']),
  );
  manifest['uses-permission'] = [
    ...others,
    ...LOCATION.map((name) => ({ $: { 'android:name': name, 'android:maxSdkVersion': '30' } })),
  ];
  const app = manifest.application[0];
  app.service = [
    ...(app.service ?? []).filter((s) => !LOCATION_SERVICES.includes(s.$['android:name'])),
    ...LOCATION_SERVICES.map((name) => ({ $: { 'android:name': name, 'tools:node': 'remove' } })),
  ];
  return manifest;
}

module.exports = function withStoreRelease(config) {
  if (process.env[STORE_FLAG] !== '1') return config;
  const problems = storeProblems(process.env, require('../store/publisher.json'));
  if (problems.length)
    throw new Error(`O build da loja foi interrompido:\n- ${problems.join('\n- ')}`);
  config = withAppBuildGradle(config, (c) => {
    c.modResults.contents = applyStoreSigning(c.modResults.contents);
    return c;
  });
  return withAndroidManifest(config, (c) => {
    applyStoreManifest(c.modResults.manifest);
    return c;
  });
};
module.exports.storeProblems = storeProblems;
module.exports.applyStoreSigning = applyStoreSigning;
module.exports.applyStoreManifest = applyStoreManifest;
