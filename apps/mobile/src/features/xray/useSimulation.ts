import {
  SIMULATIONS,
  startSimulation,
  stepSimulation,
  type SimState,
  type Simulation,
} from '@carcheck/car-xray';
import { useEffect, useState } from 'react';

import { simulationById } from './model';

export interface SimulationControl {
  sim: Simulation;
  now: SimState;
  choose: (id: Simulation['id']) => void;
  setRevving: (on: boolean) => void;
}

/**
 * Simulação do Raio-X: só move o desenho desta tela. Não conhece o serviço do scanner, não cria
 * resultado, não gera alerta e não é guardada (exceção registrada na ADR 0023).
 */
export function useSimulation(running: boolean): SimulationControl {
  const [sim, setSim] = useState<Simulation>(SIMULATIONS[0] as Simulation);
  const [now, setNow] = useState(() => startSimulation(sim));
  const [revving, setRevving] = useState(false);

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow((s) => stepSimulation(sim, s, revving)), 100);
    return () => clearInterval(timer);
  }, [running, revving, sim]);

  return {
    sim,
    now,
    choose: (id) => {
      const next = simulationById(id);
      setRevving(false);
      setSim(next);
      setNow(startSimulation(next));
    },
    setRevving,
  };
}
