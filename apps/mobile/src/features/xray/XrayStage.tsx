import type { XrayEvent, XrayState, XrayStats } from '@carcheck/car-xray';
import { isPartId } from '@carcheck/car-xray';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';

import { copy } from '@/copy/pt-BR';

type Web = WebView<object>;

/** O nativo do WebView existe neste build? Num build antigo o `require` dele derrubaria o app. */
export const canDraw3d = (): boolean => !!TurboModuleRegistry.get('RNCWebViewModule');

function loadWebView(): typeof WebView<object> | null {
  if (!canDraw3d()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('react-native-webview') as typeof import('react-native-webview')).WebView;
}

function loadHtml(): string {
  // Carrega só ao abrir a tela: são ~600 KB.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('./xrayHtml.generated') as typeof import('./xrayHtml.generated')).xrayHtml;
}

export function parseXrayEvent(data: string): XrayEvent | null {
  try {
    const e = JSON.parse(data) as Record<string, unknown>;
    if (e.type === 'ready') return { type: 'ready' };
    if (e.type === 'error') return { type: 'error', message: String(e.message) };
    if (e.type === 'stats') {
      const { fps, loadMs, pixelRatio } = e;
      return [fps, loadMs, pixelRatio].every((n) => Number.isFinite(n))
        ? ({ type: 'stats', fps, loadMs, pixelRatio } as XrayEvent)
        : null;
    }
    if (e.type === 'part' && (e.part === null || isPartId(e.part))) {
      return { type: 'part', part: e.part };
    }
    return null;
  } catch {
    return null;
  }
}

const partNames = {
  ...Object.fromEntries(Object.entries(copy.xray.parts).map(([id, p]) => [id, p.name])),
  // Na etiqueta, sobre o carro inteiro, "Motor" diz mais do que "Bloco do motor".
  engine: copy.xray.systems.engine.name,
};

/**
 * O desenho em 3D. A página vem de dentro do app, sem internet e sem navegação; só recebe o
 * estado e devolve a peça tocada.
 */
export function XrayStage({
  state,
  onPart,
  onStats,
  onReady,
  onFail,
}: {
  state: XrayState;
  onPart: (part: XrayState['focus']) => void;
  onStats: (stats: XrayStats) => void;
  /** O desenho apareceu. */
  onReady?: () => void;
  /** Sem WebGL ou sem memória: a tela troca pelo desenho simples. */
  onFail: () => void;
}) {
  const ref = useRef<Web>(null);
  const [Page] = useState(() => loadWebView());
  const [html] = useState(() => (Page ? loadHtml() : ''));
  const [status, setStatus] = useState<'loading' | 'ready'>('loading');
  const message = JSON.stringify(state);

  useEffect(() => {
    if (status !== 'ready') return;
    ref.current?.injectJavaScript(`window.xray.set(${message});true;`);
  }, [status, message]);

  const onMessage = (e: WebViewMessageEvent) => {
    const event = parseXrayEvent(e.nativeEvent.data);
    if (event?.type === 'ready') {
      ref.current?.injectJavaScript(`window.xray.labels(${JSON.stringify(partNames)});true;`);
      setStatus('ready');
      onReady?.();
    } else if (event?.type === 'error') onFail();
    else if (event?.type === 'stats') onStats(event);
    else if (event?.type === 'part') onPart(event.part);
  };

  if (!Page) return null;
  return (
    <>
      <Page
        ref={ref}
        source={{ html }}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:blank')}
        onMessage={onMessage}
        onRenderProcessGone={onFail}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        scrollEnabled={false}
        overScrollMode="never"
        style={styles.web}
        accessibilityLabel={copy.xray.stageLabel}
        testID="xray-stage"
      />
      {status === 'loading' ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color="#FF7A7C" size="large" />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#0E1235' },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
