import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { formatDate, formatThousands } from '@/design-system/format';
import { odometerDoubt, odometerPoints } from '@/vehicle/odometerDoubt';

/**
 * Antes de salvar um km que não combina com os outros registros, pergunta uma vez. Tocar de novo
 * em salvar com o mesmo km e a mesma data confirma.
 */
export function useOdometerCheck(carId: string | null) {
  const [asked, setAsked] = useState<{ key: string; text: string } | null>(null);
  return {
    /** Pergunta a mostrar (null: nada em dúvida). */
    question: asked?.text ?? null,
    clear: () => setAsked(null),
    /** true: pode salvar. */
    confirm: (km: number | null, at: number): boolean => {
      const key = `${km}|${new Date(at).toDateString()}`;
      if (!carId || km === null || asked?.key === key) {
        setAsked(null);
        return true;
      }
      const doubt = odometerDoubt(odometerPoints(carId), km, at);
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
