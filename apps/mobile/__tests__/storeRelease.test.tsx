/* eslint-disable @typescript-eslint/no-require-imports -- plugins de build são CommonJS */
import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { gpsAvailable } from '@/native/location';
import { publisherLines } from '@/publisher';

const {
  storeProblems,
  applyStoreSigning,
  applyStoreManifest,
  applyStoreModules,
} = require('../plugins/withStoreRelease');

const { withStorePackage } = require('../app.config');
const release = require('../store/release.json');

const { readFileSync } = require('fs') as { readFileSync: (p: string, e: string) => string };

const COMPLETE = { legalName: 'Empresa', cnpj: '1', email: 'a@b.c', privacyUrl: 'https://x' };

describe('build da loja', () => {
  it('para com variável de piloto ou dado da empresa em branco', () => {
    const env = { EXPO_PUBLIC_CARCHECK_STORE: '1', ...release.env };
    expect(storeProblems(env, COMPLETE)).toEqual([]);
    expect(
      storeProblems(
        {
          ...env,
          EXPO_PUBLIC_CARCHECK_AI_URL: 'http://127.0.0.1:4317',
          EXPO_PUBLIC_CARCHECK_HISTORY_ENABLED: '1',
        },
        { ...COMPLETE, email: null },
      ),
    ).toEqual([
      'variável de piloto ligada: EXPO_PUBLIC_CARCHECK_HISTORY_ENABLED',
      'EXPO_PUBLIC_CARCHECK_AI_URL diferente de store/release.json',
      'falta email em apps/mobile/store/publisher.json',
    ]);
  });

  it('só a loja usa o identificador novo; o teste mantém o antigo e os dados', () => {
    const config = { android: { package: 'br.carcheck.app', versionCode: 1 } };
    expect(withStorePackage(config, {})).toBe(config);
    expect(withStorePackage(config, { EXPO_PUBLIC_CARCHECK_STORE: '1' }).android).toEqual({
      package: 'br.com.raioxmotor.app',
      versionCode: 1,
    });
  });

  it('assina a release com a chave de envio e mantém a de teste no debug', () => {
    const gradle = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}`;
    const out = applyStoreSigning(gradle);
    expect(out).toMatch(/debug \{\s+signingConfig signingConfigs\.debug/);
    expect(out).toMatch(/release \{\s+signingConfig signingConfigs\.release/);
    expect(applyStoreSigning(out)).toBe(out);
    expect(() => applyStoreSigning('android {}')).toThrow();
  });

  it('deixa a localização só até o Android 11', () => {
    const fine = 'android.permission.ACCESS_FINE_LOCATION';
    const manifest = applyStoreManifest({
      $: {},
      'uses-permission': [{ $: { 'android:name': fine } }],
      application: [{}],
    });
    const found = manifest['uses-permission'].filter(
      (p: { $: Record<string, string> }) => p.$['android:name'] === fine,
    );
    expect(found).toEqual([{ $: { 'android:name': fine, 'android:maxSdkVersion': '30' } }]);
  });

  it('deixa o expo-location fora do pacote, para o limite de versão valer', () => {
    const out = applyStoreModules('x\nexpoAutolinking.useExpoModules()\n');
    expect(out).toBe(
      "x\nexpoAutolinking.exclude = ['expo-location']\nexpoAutolinking.useExpoModules()\n",
    );
    expect(applyStoreModules(out)).toBe(out);
    expect(() => applyStoreModules('')).toThrow();
  });

  it('o traçado por GPS só some na versão da loja', () => {
    expect(gpsAvailable()).toBe(true);
    process.env.EXPO_PUBLIC_CARCHECK_STORE = '1';
    expect(gpsAvailable()).toBe(false);
    delete process.env.EXPO_PUBLIC_CARCHECK_STORE;
  });
});

describe('privacidade', () => {
  it('a página do site tem o mesmo texto do app', () => {
    const html = readFileSync('../../docs/loja/politica-de-privacidade.html', 'utf8');
    for (const s of copy.privacy.sections) for (const item of s.items) expect(html).toContain(item);
    expect(html).toContain(copy.privacy.updated);
  });

  it('abre dentro do app e só mostra os dados da empresa preenchidos', async () => {
    await renderRouter('./src/app', { initialUrl: '/privacidade' });
    expect(screen.getByText(copy.privacy.summary)).toBeTruthy();
    expect(publisherLines({ ...COMPLETE, cnpj: null })).toEqual(['Empresa', 'a@b.c']);
  });
});
