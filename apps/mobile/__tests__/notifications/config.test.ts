/* eslint-disable @typescript-eslint/no-require-imports -- plugins de build são CommonJS */
const { localHost, networkSecurityXml } = require('../../plugins/withLocalBackend');
const { withFirebase } = require('../../app.config');
const existing: string = (require('path') as { join: (...p: string[]) => string }).join(
  process.cwd(),
  'app.json',
);

describe('build: backend local e Firebase (ADR 0019)', () => {
  it('libera http só para o host do backend local', () => {
    expect(localHost('http://192.168.0.10:8080')).toBe('192.168.0.10');
    expect(localHost('https://api.exemplo.com')).toBeNull();
    expect(localHost(undefined)).toBeNull();
    expect(networkSecurityXml('192.168.0.10')).toContain(
      '<domain includeSubdomains="false">192.168.0.10</domain>',
    );
  });

  it('sem google-services.json o build fica igual, com o c2dm bloqueado', () => {
    const config = {
      android: { blockedPermissions: ['com.google.android.c2dm.permission.RECEIVE'] },
    };
    expect(withFirebase(config, '/nao/existe.json')).toBe(config);
  });

  it('com o arquivo liga o FCM e tira o bloqueio do c2dm', () => {
    const config = {
      android: { blockedPermissions: ['com.google.android.c2dm.permission.RECEIVE', 'x'] },
    };
    const out = withFirebase(config, existing);
    expect(out.android.googleServicesFile).toBe(existing);
    expect(out.android.blockedPermissions).toEqual(['x']);
  });
});
