// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyWindowsCmake } = require('../plugins/withWindowsCmake') as {
  applyWindowsCmake: (g: string) => string;
};

describe('plugin do CMake no Windows', () => {
  const gradle =
    'apply plugin: "com.android.application"\n\nandroid {\n    ndkVersion rootProject.ext.ndkVersion\n}\n';

  it('fixa o CMake 3.31.6 e a pasta curta dentro de android {}', () => {
    const out = applyWindowsCmake(gradle);
    expect(out).toMatch(/android \{\n {4}\/\/ carcheck: cmake windows\n {4}externalNativeBuild/);
    expect(out).toContain('version "3.31.6"');
    expect(out).toContain('buildStagingDirectory "C:/b/carcheck"');
  });

  it('não duplica em um segundo prebuild', () => {
    const once = applyWindowsCmake(gradle);
    expect(applyWindowsCmake(once)).toBe(once);
  });
});
