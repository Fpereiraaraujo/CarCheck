const fs = require('node:fs/promises');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RESOURCE = '@xml/carcheck_ai_adb_network';
const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">127.0.0.1</domain>
    </domain-config>
</network-security-config>
`;

/** Builds internas: libera apenas o loopback usado pelo túnel do ADB. */
module.exports = function withAiAdbPilot(config) {
  const enabled = process.env.EXPO_PUBLIC_CARCHECK_AI_ADB_PILOT === '1';
  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application[0].$;
    if (enabled) {
      if (
        application['android:networkSecurityConfig'] &&
        application['android:networkSecurityConfig'] !== RESOURCE
      )
        throw new Error('A configuração de rede Android existente precisa ser preservada.');
      application['android:networkSecurityConfig'] = RESOURCE;
    } else if (application['android:networkSecurityConfig'] === RESOURCE) {
      delete application['android:networkSecurityConfig'];
    }
    return mod;
  });
  if (!enabled) return config;
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const directory = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml',
      );
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(path.join(directory, 'carcheck_ai_adb_network.xml'), XML);
      return mod;
    },
  ]);
};
