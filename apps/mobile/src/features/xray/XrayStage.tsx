import type { XrayEvent, XrayState } from '@carcheck/car-xray';
import { isPartId } from '@carcheck/car-xray';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { spacing } from '@/design-system/tokens';

type Web = WebView<object>;

/** O nativo do WebView existe neste build? Num build antigo o `require` dele derrubaria o app. */
function loadWebView(): typeof WebView<object> | null {
  if (!TurboModuleRegistry.get('RNCWebViewModule')) return null;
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
    const e = JSON.parse(data) as { type?: unknown; part?: unknown; message?: unknown };
    if (e.type === 'ready') return { type: 'ready' };
    if (e.type === 'error') return { type: 'error', message: String(e.message) };
    if (e.type === 'part' && (e.part === null || isPartId(e.part))) {
      return { type: 'part', part: e.part };
    }
    return null;
  } catch {
    return null;
  }
}

const partNames = Object.fromEntries(
  Object.entries(copy.xray.parts).map(([id, p]) => [id, p.name]),
);

/**
 * O desenho em 3D. A página vem de dentro do app, sem internet e sem navegação; só recebe o
 * estado e devolve a peça tocada.
 */
export function XrayStage({
  state,
  onPart,
}: {
  state: XrayState;
  onPart: (part: XrayState['focus']) => void;
}) {
  const ref = useRef<Web>(null);
  const [Page] = useState(() => loadWebView());
  const [html] = useState(() => (Page ? loadHtml() : ''));
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(Page ? 'loading' : 'failed');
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
    } else if (event?.type === 'error') setStatus('failed');
    else if (event?.type === 'part') onPart(event.part);
  };

  if (!Page || status === 'failed') {
    return (
      <View style={styles.failed} testID="xray-unavailable">
        <AppText style={styles.center}>{copy.xray.unavailable}</AppText>
      </View>
    );
  }
  return (
    <>
      <Page
        ref={ref}
        source={{ html }}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:blank')}
        onMessage={onMessage}
        onRenderProcessGone={() => setStatus('failed')}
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
  failed: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  center: { textAlign: 'center' },
});
