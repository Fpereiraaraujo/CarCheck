// Bibliotecas que ficam fora do iPhone: o Bluetooth de lá é o módulo local `ble-serial`, com a
// trava de comandos no lado nativo (ADR 0027), e o widget é só do Android.
module.exports = {
  dependencies: {
    'react-native-ble-manager': { platforms: { ios: null } },
    'react-native-android-widget': { platforms: { ios: null } },
  },
};
