/* global __dirname */
// Configuração dinâmica por cima do app.json. Só uma coisa muda: com o google-services.json do
// Firebase presente (fora do git: o repositório é público), o build liga o FCM (ADR 0019).
// Sem o arquivo, o app sai igual ao de antes, sem Firebase e com o c2dm bloqueado.
const fs = require('fs');
const path = require('path');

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

module.exports = ({ config }) =>
  withFirebase(
    config,
    process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, 'google-services.json'),
  );
module.exports.withFirebase = withFirebase;
