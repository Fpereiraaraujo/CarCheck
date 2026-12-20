// Entrada do app: o expo-router de sempre e, se este build tiver o módulo nativo, o widget da
// tela inicial (react-native-android-widget). Build antigo, sem o módulo, abre normal.
import 'expo-router/entry';
import { NativeModules, TurboModuleRegistry } from 'react-native';

if (TurboModuleRegistry.get('AndroidWidget') || NativeModules.AndroidWidget) {
  const { registerWidgetTaskHandler } = require('react-native-android-widget');
  const { widgetTaskHandler } = require('./src/widget/taskHandler');
  registerWidgetTaskHandler(widgetTaskHandler);
}

// Monitoramento em segundo plano (ADR 0019): o serviço nativo abre esta tarefa para os
// temporizadores do JavaScript seguirem com o app fora da tela. Build sem o módulo: nada muda.
const { requireOptionalNativeModule } = require('expo');
if (requireOptionalNativeModule('CarcheckMonitor')) {
  const { AppRegistry } = require('react-native');
  const { monitorHeadlessTask } = require('./src/monitor/monitor');
  AppRegistry.registerHeadlessTask('CarCheckMonitor', () => monitorHeadlessTask);
}
