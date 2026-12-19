// Entrada do app: o expo-router de sempre e, se este build tiver o módulo nativo, o widget da
// tela inicial (react-native-android-widget). Build antigo, sem o módulo, abre normal.
import 'expo-router/entry';
import { NativeModules, TurboModuleRegistry } from 'react-native';

if (TurboModuleRegistry.get('AndroidWidget') || NativeModules.AndroidWidget) {
  const { registerWidgetTaskHandler } = require('react-native-android-widget');
  const { widgetTaskHandler } = require('./src/widget/taskHandler');
  registerWidgetTaskHandler(widgetTaskHandler);
}
