import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

import type { AiAnswer } from './client';

/** Uma pergunta e a resposta da IA, com os dados do carro que ela citou naquele momento. */
export interface ChatMessage {
  vehicleId: string;
  id: string;
  at: number;
  question: string;
  summary: string;
  findings: string[];
  possibleCauses: string[];
  missingData: string[];
  recommendedChecks: string[];
  limitations: string[];
  followUps: string[];
  sources: { label: string; value: string }[];
  model: string;
  promptVersion: string;
  helpful: boolean | null;
}

export interface ChatTurn {
  question: string;
  answer: string;
}

/** Turnos que vão junto da pergunta nova. O servidor aplica o mesmo teto. */
export const SENT_TURNS = 6;
export const MAX_PER_CAR = 40;
const MAX_TOTAL = 120;

const KEY = 'ai.chat';
const LISTS = [
  'findings',
  'possibleCauses',
  'missingData',
  'recommendedChecks',
  'limitations',
  'followUps',
] as const;
const listeners = new Set<() => void>();
let cache: { json: string | null; entries: ChatMessage[] } | null = null;

const texts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function valid(entry: unknown): entry is ChatMessage {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Record<string, unknown>;
  return (
    ['vehicleId', 'id', 'question', 'summary', 'model', 'promptVersion'].every(
      (key) => typeof e[key] === 'string',
    ) &&
    Number.isFinite(e.at) &&
    LISTS.every((key) => texts(e[key])) &&
    Array.isArray(e.sources) &&
    e.sources.every(
      (s: unknown) =>
        !!s &&
        typeof (s as Record<string, unknown>).label === 'string' &&
        typeof (s as Record<string, unknown>).value === 'string',
    ) &&
    (e.helpful === null || typeof e.helpful === 'boolean')
  );
}

function parse(json: string | null): ChatMessage[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    return Array.isArray(raw) ? raw.filter(valid) : [];
  } catch {
    return [];
  }
}

function current(): ChatMessage[] {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, entries: parse(json) };
  return cache.entries;
}

function write(entries: ChatMessage[]): void {
  preferences().set(KEY, JSON.stringify(entries));
  listeners.forEach((listener) => listener());
}

/** Guarda só neste celular, da mais antiga para a mais nova. As mais antigas saem primeiro. */
export function addChatMessage(message: ChatMessage): void {
  const others = current().filter((m) => m.vehicleId !== message.vehicleId || m.id !== message.id);
  const car = [...others.filter((m) => m.vehicleId === message.vehicleId), message].slice(
    -MAX_PER_CAR,
  );
  write(
    [...others.filter((m) => m.vehicleId !== message.vehicleId), ...car]
      .sort((a, b) => a.at - b.at)
      .slice(-MAX_TOTAL),
  );
}

export function rateChatMessage(vehicleId: string, id: string, helpful: boolean): void {
  write(current().map((m) => (m.vehicleId === vehicleId && m.id === id ? { ...m, helpful } : m)));
}

export function forgetCarChat(vehicleId: string): void {
  const kept = current().filter((m) => m.vehicleId !== vehicleId);
  if (kept.length !== current().length) write(kept);
}

export function recentTurns(messages: readonly ChatMessage[]): ChatTurn[] {
  return messages
    .slice(-SENT_TURNS)
    .map((m) => ({ question: m.question, answer: m.summary.slice(0, 1800) }));
}

export function toChatMessage(
  vehicleId: string,
  question: string,
  answer: AiAnswer,
  sources: ChatMessage['sources'],
): ChatMessage {
  return {
    vehicleId,
    id: answer.requestId,
    at: answer.generatedAt,
    question,
    summary: answer.summary,
    findings: answer.findings,
    possibleCauses: answer.possibleCauses,
    missingData: answer.missingData,
    recommendedChecks: answer.recommendedChecks,
    limitations: answer.limitations,
    followUps: answer.followUps,
    sources,
    model: answer.model,
    promptVersion: answer.promptVersion,
    helpful: null,
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useChatMessages(vehicleId: string): ChatMessage[] {
  return useSyncExternalStore(subscribe, current, current).filter((m) => m.vehicleId === vehicleId);
}
