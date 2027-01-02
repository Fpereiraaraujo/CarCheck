/* global __dirname */
// Configuração dinâmica por cima do app.json. Duas coisas mudam. A versão da loja usa o
// identificador de store/release.json, que não muda mais depois de publicado (ADR 0032); os APKs de
// teste seguem com o antigo, para não perder os dados. E, com o google-services.json do Firebase (fora do git: o repositório é público), o build liga o FCM (ADR 0019).
// Sem o arquivo, o app sai igual ao de antes, sem Firebase e com o c2dm bloqueado.
const fs = require('fs');
const path = require('path');

const release = require('./store/release.json');

const C2DM = 'com.google.android.c2dm.permission.RECEIVE';

function withFirebase(config, file) {
  if (!file || !fs.existsSync(file)) return config;
  return {
    ...config,
    android: {
      ...config.android,
      googleServicesFile: file,
      blockedPermissions: (config.android?.blockedPermissions ?? []).filter((p) => p !== C2DM),
    },
  };
}

// Teste no iPhone com Apple ID comum: a Apple reserva o identificador para quem assina primeiro.
// Um identificador só de teste deixa o definitivo livre para a conta de desenvolvedor.
function withIosTestId(config, id) {
  if (!id) return config;
  return { ...config, ios: { ...config.ios, bundleIdentifier: id } };
}

function withStorePackage(config, env = process.env) {
  if (env.EXPO_PUBLIC_CARCHECK_STORE !== '1') return config;
  return { ...config, android: { ...config.android, package: release.package } };
}

module.exports = ({ config }) =>
  withIosTestId(
    withFirebase(
      withStorePackage(config),
      process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, 'google-services.json'),
    ),
    process.env.CARCHECK_IOS_BUNDLE_ID,
  );
module.exports.withFirebase = withFirebase;
module.exports.withStorePackage = withStorePackage;
