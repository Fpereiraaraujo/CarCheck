import Constants from 'expo-constants';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { copy } from '@/copy/pt-BR';

const c = copy.crash;

/**
 * Última barreira: um erro de programação numa tela mostra isto em vez de fechar o app. Não usa o
 * tema nem os componentes do app, porque o defeito pode estar neles.
 */
export function CrashScreen({ error, retry }: { error: Error; retry: () => unknown }) {
  const share = () => {
    const version = Constants.expoConfig?.version ?? '?';
    const message = [`RaioX Motor ${version}`, error.message, error.stack ?? '']
      .join('\n')
      .slice(0, 4000);
    void Share.share({ message }).catch(() => undefined);
  };
  return (
    <View style={styles.screen} testID="crash-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          {c.title}
        </Text>
        <Text style={styles.body}>{c.body}</Text>
        <Text style={styles.body}>{c.driving}</Text>
        <Pressable
          accessibilityRole="button"
          style={[styles.button, styles.primary]}
          onPress={() => void retry()}
          testID="crash-retry"
        >
          <Text style={styles.primaryText}>{c.retry}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={share}
          testID="crash-share"
        >
          <Text style={styles.body}>{c.share}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0E1235' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  body: { color: '#FFFFFF', fontSize: 16, lineHeight: 24 },
  button: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primary: { backgroundColor: '#FF5A66' },
  primaryText: { color: '#0E1235', fontSize: 16, fontWeight: '700' },
});
