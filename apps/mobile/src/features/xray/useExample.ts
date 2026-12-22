import {
  EXAMPLE_IDLE_RPM,
  nextExampleRpm,
  XRAY_EXAMPLES,
  type XrayExample,
} from '@carcheck/car-xray';
import { useEffect, useState } from 'react';

export interface ExampleControl {
  example: XrayExample | null;
  rpm: number;
  choose: (id: XrayExample['id'] | null) => void;
  setRevving: (on: boolean) => void;
}

/**
 * Exemplos do Raio-X: só movem o desenho desta tela. Não passam pelo serviço do scanner, não
 * criam resultado e não são guardados (exceção registrada na ADR 0023).
 */
export function useExample(active: boolean): ExampleControl {
  const [example, setExample] = useState<XrayExample | null>(null);
  const [revving, setRevving] = useState(false);
  const [rpm, setRpm] = useState(EXAMPLE_IDLE_RPM);
  const running = active && example !== null;
  const rough = example?.id === 'misfire';

  useEffect(() => {
    if (!running) return undefined;
    let tick = 0;
    const timer = setInterval(() => {
      tick += 1;
      setRpm((now) => nextExampleRpm(now, revving, rough, tick));
    }, 100);
    return () => clearInterval(timer);
  }, [running, revving, rough]);

  return {
    example,
    rpm,
    choose: (id) => {
      setRevving(false);
      setRpm(EXAMPLE_IDLE_RPM);
      setExample(XRAY_EXAMPLES.find((e) => e.id === id) ?? null);
    },
    setRevving,
  };
}
