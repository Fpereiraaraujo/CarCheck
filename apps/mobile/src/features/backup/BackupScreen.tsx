import { reloadAppAsync } from 'expo';
import { useState } from 'react';

import {
  applyValues,
  parseBackup,
  readValues,
  serializeBackup,
  summarizeBackup,
  undoAvailableAt,
  undoRestore,
  type Backup,
} from '@/backup/backup';
import { pickBackupText } from '@/backup/pickBackup';
import { importTripProfiles, listTripProfiles } from '@/carHistory/store';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  Screen,
  SectionTitle,
  ExpandRow,
  RowList,
} from '@/design-system/components';
import { useConfirmDestructive } from '@/design-system/confirm';
import { formatDate, formatDateTime, nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';
import { scannerInUse } from '@/safety/SafetyWatcher';

import { useGoBack } from '../shared/navigation';
import { shareConversation } from '../scannerTest/shareConversation';

const t = copy.backup;
const RESTORE = { label: t.restoreAction, icon: 'refresh-outline' } as const;
const UNDO = { label: t.undoAction, icon: 'arrow-undo-outline' } as const;

function fileName(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `raiox-motor-copia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/** Recomeça o app para todas as telas lerem os dados novos. */
async function restart(): Promise<boolean> {
  try {
    await reloadAppAsync('backup');
    return true;
  } catch {
    return false;
  }
}

/** Cópia de segurança: guardar num arquivo e trazer de volta. */
export function BackupScreen() {
  const goBack = useGoBack();
  const { colors } = useTheme();
  const confirm = useConfirmDestructive();
  const history = useHistory();
  const { service } = useObd();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [found, setFound] = useState<Backup | null>(null);
  const undoAt = undoAvailableAt(preferences());

  const save = async () => {
    setNotice(null);
    // Histórico ilegível agora: uma cópia sem as verificações pareceria completa.
    if (history.failed) {
      setNotice(t.historyFailed);
      void history.retry();
      return;
    }
    setBusy(true);
    const tripProfiles = await listTripProfiles().catch(() => null);
    if (!tripProfiles) {
      setBusy(false);
      return setNotice(t.historyFailed);
    }
    const now = nowMs();
    const text = serializeBackup({
      createdAt: now,
      values: readValues(preferences()),
      history: history.entries,
      tripProfiles,
    });
    const outcome = await shareConversation(text, fileName(now), t.save, 'application/json');
    setBusy(false);
    if (outcome !== 'FILE') setNotice(t.saveFailed);
  };

  const choose = async () => {
    setBusy(true);
    setNotice(null);
    setFound(null);
    const picked = await pickBackupText();
    setBusy(false);
    if (picked.status === 'CANCELLED') return;
    if (picked.status === 'FAILED') return setNotice(t.problems.UNREADABLE);
    if (picked.status === 'TOO_BIG') return setNotice(t.problems.TOO_BIG);
    const parsed = parseBackup(picked.text);
    if (parsed.ok) setFound(parsed.backup);
    else setNotice(t.problems[parsed.problem]);
  };

  /** Uma viagem ou medição em curso gravaria por cima do que foi restaurado. */
  const blocked = () => {
    if (!scannerInUse(service)) return false;
    setNotice(t.inUse);
    return true;
  };

  const restore = async (backup: Backup) => {
    if (blocked()) return;
    setBusy(true);
    setNotice(null);
    try {
      await history.importEntries(backup.history);
      await importTripProfiles(backup.tripProfiles);
    } catch {
      // Sem espaço ou banco com problema: nada foi trocado ainda, dá para tentar de novo.
      setNotice(t.restoreFailed);
      setBusy(false);
      return;
    }
    applyValues(preferences(), backup.values, nowMs());
    setFound(null);
    if (!(await restart())) setNotice(t.reopen);
    setBusy(false);
  };

  const undo = async () => {
    if (blocked() || !undoRestore(preferences())) return;
    if (!(await restart())) setNotice(t.reopen);
  };

  const summary = found ? summarizeBackup(found) : null;

  return (
    <Screen title={t.title} onBack={goBack} testID="backup-screen">
      <Card>
        <SectionTitle icon="download-outline">{t.saveTitle}</SectionTitle>
        <AppText color={colors.textSecondary}>{t.saveBody}</AppText>
        <Button
          label={t.save}
          icon="share-outline"
          disabled={busy || !history.loaded}
          onPress={() => void save()}
          testID="backup-save"
        />
      </Card>

      <Card>
        <SectionTitle icon="refresh-outline">{t.restoreTitle}</SectionTitle>
        <AppText color={colors.textSecondary}>{t.restoreBody}</AppText>
        {found && summary ? (
          <>
            <AppText variant="bodyStrong" testID="backup-found">
              {t.found(formatDateTime(summary.createdAt))}
            </AppText>
            <BulletList
              items={[t.cars(summary.cars), t.checks(summary.checks), t.expenses(summary.expenses)]}
            />
            <Button
              label={t.restore}
              variant="danger"
              icon="refresh-outline"
              disabled={busy}
              onPress={() =>
                confirm(
                  t.confirmTitle,
                  t.confirmBody(formatDate(summary.createdAt)),
                  () => void restore(found),
                  RESTORE,
                )
              }
              testID="backup-restore"
            />
          </>
        ) : null}
        <Button
          label={found ? t.chooseOther : t.choose}
          variant="secondary"
          icon="folder-open-outline"
          disabled={busy}
          onPress={() => void choose()}
          testID="backup-choose"
        />
        {undoAt !== null ? (
          <Button
            label={t.undo(formatDate(undoAt))}
            variant="ghost"
            disabled={busy}
            onPress={() => confirm(t.undoTitle, t.undoBody, () => void undo(), UNDO)}
            testID="backup-undo"
          />
        ) : null}
      </Card>

      {notice ? (
        <AppText accessibilityRole="alert" testID="backup-notice">
          {notice}
        </AppText>
      ) : null}

      <RowList inset={16}>
        <ExpandRow title={t.contentsTitle}>
          <BulletList items={t.contents} />
        </ExpandRow>
      </RowList>
      <AppText variant="caption" color={colors.textSecondary}>
        {t.noPassword}
      </AppText>
    </Screen>
  );
}
