// Backend local do CarCheck por http na rede de casa (ADR 0019). O Android bloqueia http em
// release; este plugin libera só o IP/host do EXPO_PUBLIC_CARCHECK_API_URL, nada mais. Sem a
// variável, ou com https, não muda nada.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

function localHost(url) {
  const m = /^http:\/\/([\w.-]+)(:\d+)?(\/.*)?$/.exec((url || '').trim());
  return m ? m[1] : null;
}

function networkSecurityXml(host) {
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">${host}</domain>
  </domain-config>
</network-security-config>
`;
}

module.exports = function withLocalBackend(
  config,
  { url = process.env.EXPO_PUBLIC_CARCHECK_API_URL } = {},
) {
  const host = localHost(url);
  if (!host) return config;
  config = withDangerousMod(config, [
    'android',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'network_security_config.xml'), networkSecurityXml(host));
      return c;
    },
  ]);
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return c;
  });
};
module.exports.localHost = localHost;
module.exports.networkSecurityXml = networkSecurityXml;
