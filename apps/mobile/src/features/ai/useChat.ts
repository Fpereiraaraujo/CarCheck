import { useEffect, useRef, useState } from 'react';

import {
  addChatMessage,
  recentTurns,
  toChatMessage,
  useChatMessages,
  type ChatMessage,
} from '@/intelligence/chat';
import { chatIntent } from '@/intelligence/chatContext';
import { askIntelligence, gatewayUrl } from '@/intelligence/client';
import type { VehicleContext } from '@/intelligence/context';
import { evidenceText } from '@/intelligence/evidenceText';

const TIMEOUT_MS = 25_000;

export type ChatFailure = 'LIMIT' | 'INVALID' | 'UNAVAILABLE';

export interface Chat {
  url: string | null;
  messages: ChatMessage[];
  /** Pergunta que espera resposta. */
  pending: string | null;
  failed: { question: string; reason: ChatFailure } | null;
  send: (question: string) => boolean;
  stop: () => void;
}

const reasonOf = (error: unknown): ChatFailure => {
  const code = error instanceof Error ? error.message : '';
  return code === 'LIMIT' || code === 'INVALID' ? code : 'UNAVAILABLE';
};

/** Uma conversa por carro: manda a pergunta, os dados atuais do carro e os últimos turnos. */
export function useChat(
  vehicleId: string,
  context: VehicleContext,
  focus: string | undefined,
): Chat {
  const url = gatewayUrl();
  const messages = useChatMessages(vehicleId);
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState<Chat['failed']>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async (question: string, server: string) => {
    const controller = new AbortController();
    abort.current = controller;
    let stopped = false;
    controller.signal.addEventListener('abort', () => (stopped = true));
    const timer = setTimeout(() => {
      controller.abort();
      stopped = false; // Demorou demais: é falha, não desistência da pessoa.
    }, TIMEOUT_MS);
    setPending(question);
    setFailed(null);
    try {
      const answer = await askIntelligence(
        server,
        vehicleId,
        chatIntent(focus),
        question,
        context,
        recentTurns(messages),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const sources = answer.evidence.flatMap((id) => {
        const item = context.evidence.find((e) => e.id === id);
        return item ? [{ label: item.label, value: evidenceText(item) }] : [];
      });
      addChatMessage(toChatMessage(vehicleId, question, answer, sources));
    } catch (error) {
      if (!stopped) setFailed({ question, reason: reasonOf(error) });
    } finally {
      clearTimeout(timer);
      if (abort.current === controller) {
        abort.current = null;
        setPending(null);
      }
    }
  };

  return {
    url,
    messages,
    pending,
    failed,
    send: (question) => {
      const text = question.trim();
      if (!url || !text || abort.current) return false;
      void run(text, url);
      return true;
    },
    stop: () => abort.current?.abort(),
  };
}
