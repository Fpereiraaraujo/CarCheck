import type { DiagnosticResult } from '@carcheck/obd-core';
import { useRouter } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { NavRow } from '@/design-system/components';
import { frameOf, useFreezes } from '@/history/freezeLog';
import { useHistory } from '@/history/HistoryProvider';
import { repairFor, repairProof, startRepair, useRepairs } from '@/repair/repairs';

const c = copy.repair;

/**
 * Na verificação: começa a prova do conserto quando há código, ou mostra como está a que esta
 * verificação ajuda a provar. Carro em avaliação de compra não tem conserto da pessoa.
 */
export function RepairEntry({ result }: { result: DiagnosticResult }) {
  const router = useRouter();
  const { entries } = useHistory();
  const repairs = useRepairs();
  const freezes = useFreezes();
  if (result.context?.purchaseRequestAt != null) return null;
  const repair = repairFor(repairs, result);
  if (!repair && !result.dtcs.length) return null;
  const open = (id: string) => router.push({ pathname: '/conserto/[id]', params: { id } });
  return (
    <NavRow
      icon="construct-outline"
      title={repair ? c.title : c.start}
      subtitle={repair ? c.status[repairProof(repair, entries).status].badge : c.startHint}
      onPress={() =>
        open(
          repair?.id ??
            startRepair(result, result.context?.vehicleId ?? null, frameOf(result, freezes)),
        )
      }
      testID="result-repair"
    />
  );
}
