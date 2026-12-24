import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { CarCheckWidget } from './CarCheckWidget';
import { currentDue } from './due';
import { readSnapshot, widgetLines } from './snapshot';

export const WIDGET_NAME = 'CarCheck';

/** Desenha o widget a partir do último resumo guardado pelo app (claro e escuro). */
export function renderCarCheckWidget() {
  const now = Date.now();
  const saved = readSnapshot();
  const lines = widgetLines(saved && { ...saved, service: currentDue(now) }, now);
  return {
    light: <CarCheckWidget lines={lines} dark={false} />,
    dark: <CarCheckWidget lines={lines} dark />,
  };
}

/** Chamado pelo Android (widget adicionado, atualização a cada 30 min, toque). */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(renderCarCheckWidget());
      break;
    default:
      break;
  }
}
