import { isPartId, type PartId } from '../src/parts';
import type { XrayEvent, XrayState } from '../src/state';
import { createXray } from './scene';

/** Entrada usada dentro do app: conversa com a tela por mensagens, sem acesso à internet. */
declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(data: string): void };
    xray?: {
      set(patch: Partial<XrayState>): void;
      labels(names: Partial<Record<PartId, string>>): void;
    };
  }
}

const send = (e: XrayEvent) => window.ReactNativeWebView?.postMessage(JSON.stringify(e));

try {
  const xray = createXray(document.getElementById('stage') as HTMLElement, (e) => {
    if (e.type !== 'part' || e.part === null || isPartId(e.part)) send(e);
  });
  window.xray = xray;
  send({ type: 'ready' });
} catch (error) {
  // Aparelho sem WebGL: a tela do app mostra a lista de peças no lugar do desenho.
  send({ type: 'error', message: String(error) });
}
