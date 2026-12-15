import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';

/**
 * Tela inicial provisória do M0. Será substituída pelo design do M1.
 */
export function HomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {copy.home.title}
        </Text>
        <Text style={styles.body}>{copy.home.subtitle}</Text>
        <Text style={styles.body}>{copy.home.milestoneNotice}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#111827',
  },
  body: {
    fontSize: 18,
    lineHeight: 26,
    color: '#374151',
  },
});
