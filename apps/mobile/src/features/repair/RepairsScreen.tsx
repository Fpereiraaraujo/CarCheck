import { useRouter } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { Button, EmptyState, ListRow, RowList, Screen } from '@/design-system/components';
import { formatDate } from '@/design-system/format';
import { useHistory } from '@/history/HistoryProvider';
import { repairProof, useRepairs } from '@/repair/repairs';
import { useGarage } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';

const c = copy.repair;

/** Consertos que a pessoa acompanha, do carro em uso. */
export function RepairsScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const { entries } = useHistory();
  const { activeId } = useGarage();
  const repairs = useRepairs().filter((r) => r.carId === activeId);
  return (
    <Screen title={c.title} info={c.intro} onBack={goBack} testID="repairs-screen">
      {repairs.length ? (
        <RowList>
          {repairs.map((r) => (
            <ListRow
              key={r.id}
              icon="construct-outline"
              title={r.codes.join(', ')}
              subtitle={c.row(
                formatDate(r.beforeAt),
                c.status[repairProof(r, entries).status].badge,
                r.origin !== 'REAL',
              )}
              onPress={() => router.push({ pathname: '/conserto/[id]', params: { id: r.id } })}
              testID={`repair-row-${r.id}`}
            />
          ))}
        </RowList>
      ) : (
        <EmptyState icon="construct-outline" title={c.emptyTitle} body={c.emptyBody}>
          <Button label={copy.home.checkCar} onPress={() => router.push('/conexao')} />
        </EmptyState>
      )}
    </Screen>
  );
}
