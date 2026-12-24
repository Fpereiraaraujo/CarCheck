import type Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';

import { AppText } from './components/AppText';
import { Button } from './components/Button';
import { IconBadge } from './components/IconBadge';
import { makeStyles, useTheme } from './theme';
import { radius, spacing } from './tokens';

/** Sem `action`, o botão diz "Apagar", com a lixeira. */
interface ConfirmAction {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
}
type Confirm = (title: string, body: string, onConfirm: () => void, action?: ConfirmAction) => void;

/** Sem provedor (testes de tela isolada), cai na janela padrão do sistema. */
const nativeConfirm: Confirm = (title, body, onConfirm, action) =>
  Alert.alert(title, body, [
    { text: copy.history.cancel, style: 'cancel' },
    { text: action?.label ?? copy.history.confirm, style: 'destructive', onPress: onConfirm },
  ]);

const ConfirmContext = createContext<Confirm>(nativeConfirm);

/** Pergunta antes de apagar algo, numa janela com a identidade do app. */
export function useConfirmDestructive(): Confirm {
  return useContext(ConfirmContext);
}

interface Pending {
  title: string;
  body: string;
  onConfirm: () => void;
  action: ConfirmAction;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const [pending, setPending] = useState<Pending | null>(null);
  const close = () => setPending(null);
  return (
    <ConfirmContext
      value={(
        title,
        body,
        onConfirm,
        action = { label: copy.history.confirm, icon: 'trash-outline' },
      ) => setPending({ title, body, onConfirm, action })}
    >
      {children}
      <Modal
        visible={pending !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.backdrop}>
          {/* Toque fora fecha; para leitor de tela o caminho é o botão Cancelar. */}
          <Pressable
            style={styles.dismiss}
            onPress={close}
            accessible={false}
            importantForAccessibility="no"
          />
          {pending ? (
            <View style={styles.dialog} accessibilityViewIsModal testID="confirm-dialog">
              <IconBadge
                name={pending.action.icon}
                size={52}
                color={statusPalette.serious.foreground}
                background={statusPalette.serious.background}
              />
              <AppText variant="subtitle" accessibilityRole="header" style={styles.center}>
                {pending.title}
              </AppText>
              <AppText color={colors.textSecondary} style={styles.center}>
                {pending.body}
              </AppText>
              <View style={styles.actions}>
                <Button
                  label={pending.action.label}
                  variant="danger"
                  icon={pending.action.icon}
                  testID="confirm-yes"
                  onPress={() => {
                    const { onConfirm } = pending;
                    close();
                    onConfirm();
                  }}
                />
                <Button label={copy.history.cancel} variant="ghost" onPress={close} />
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </ConfirmContext>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(5, 6, 20, 0.72)',
  },
  dismiss: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  dialog: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
}));
