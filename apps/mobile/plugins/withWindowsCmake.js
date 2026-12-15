// Contorna o limite de 260 caracteres de caminho no Windows durante o build nativo.
// O CMake 3.22.1 padrão do Android traz o ninja 1.10, que ignora o LongPathsEnabled; o
// codegen do react-native-gesture-handler gera caminhos maiores que isso. Aqui o app usa
// o CMake 3.31.6 (ninja 1.12) e uma pasta de build curta. Só vale para prebuild no Windows;
// exige o CMake 3.31.6 instalado pelo SDK Manager do Android Studio.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// carcheck: cmake windows';
const BLOCK = `    ${MARKER}
    externalNativeBuild {
        cmake {
            version "3.31.6"
            buildStagingDirectory "C:/b/carcheck"
        }
    }
`;

function applyWindowsCmake(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  return gradle.replace(/^android\s*\{\s*\n/m, (m) => m + BLOCK);
}

module.exports = function withWindowsCmake(config, { force = false } = {}) {
  if (process.platform !== 'win32' && !force) return config;
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = applyWindowsCmake(c.modResults.contents);
    return c;
  });
};
module.exports.applyWindowsCmake = applyWindowsCmake;
