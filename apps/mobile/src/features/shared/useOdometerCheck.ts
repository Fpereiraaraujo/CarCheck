import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { formatDate, formatThousands } from '@/design-system/format';
import { odometerDoubt, odometerPoints } from '@/vehicle/odometerDoubt';

/**
 * Antes de salvar um km que não combina com os outros registros, pergunta uma vez. Tocar de novo
 * em salvar com o mesmo km e a mesma data confirma.
 */
export function useOdometerCheck(
  carId: string | null,
  editing: { id: string; km: number | null; at: number } | null = null,
) {
  const [asked, setAsked] = useState<{ key: string; text: string } | null>(null);
  return {
    /** Pergunta a mostrar (null: nada em dúvida). */
    question: asked?.text ?? null,
    clear: () => setAsked(null),
    /** true: pode salvar. */
    confirm: (km: number | null, at: number): boolean => {
      const key = `${km}|${new Date(at).toDateString()}`;
      // Corrigindo outro campo de um registro: o km dele já foi conferido.
      const same = editing !== null && editing.km === km && editing.at === at;
      if (!carId || km === null || same || asked?.key === key) {
        setAsked(null);
        return true;
      }
      const doubt = odometerDoubt(odometerPoints(carId, editing), km, at);
      if (!doubt) {
        setAsked(null);
        return true;
      }
      setAsked({
        key,
        text: copy.odometerCheck.question(
          formatThousands(km),
          formatThousands(doubt.other.km),
          formatDate(doubt.other.at),
        ),
      });
      return false;
    },
  };
}
