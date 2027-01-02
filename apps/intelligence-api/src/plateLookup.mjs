import { randomUUID } from 'node:crypto';

import { normalizePlate } from './zapcarHistory.mjs';

const URL_LOOKUPS = 'https://consultadeplaca.net/api/v1/lookups';
const FIPE_CODE = /^\d{6}-\d$/;
const MAX_VERSIONS = 5;

export class PlateError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const object = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null;
const text = (value, max = 200) =>
  typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;

/**
 * Só o que serve para achar o carro na tabela FIPE. Cidade, cor, roubo e restrições vêm na mesma
 * resposta e param aqui: não foram pedidos nem explicados à pessoa (ADR 0031). O valor também
 * fica de fora, porque chega sem o mês: o preço sai da tabela com data.
 */
export function readPlate(raw) {
  const r = object(raw);
  if (r?.status !== 'completed') throw new PlateError('INVALID_RESPONSE');
  if (r.result === 'not_found') throw new PlateError('NOT_FOUND');
  const v = object(r.vehicle);
  const brand = text(v?.brand, 80);
  if (r.result !== 'found' || !v || !brand || !Number.isInteger(v.model_year))
    throw new PlateError('INVALID_RESPONSE');
  const fipe = object(v.fipe);
  const listed = Array.isArray(fipe?.versions) ? fipe.versions : [];
  const all = [...listed, { code: fipe?.code, version: text(v.version) ?? text(v.model) }];
  const versions = new Map();
  for (const item of all) {
    const name = text(item?.version);
    if (typeof item?.code === 'string' && FIPE_CODE.test(item.code) && name)
      if (!versions.has(item.code)) versions.set(item.code, { fipeCode: item.code, name });
  }
  return {
    description: [brand, text(v.version) ?? text(v.model)].filter(Boolean).join(' '),
    modelYear: v.model_year,
    fuel: text(v.fuel, 60),
    /** Da mais provável para a menos provável, na ordem do fornecedor. */
    versions: [...versions.values()].slice(0, MAX_VERSIONS),
  };
}

const ERRORS = { 402: 'NO_BALANCE', 422: 'INVALID', 429: 'LIMIT' };

/** Placa → versões na FIPE, pelo Consulta de Placa. A placa não é gravada nem registrada. */
export function createPlateProvider({ apiKey, fetchImpl = fetch }) {
  return {
    async lookup(value) {
      let plate;
      try {
        plate = normalizePlate(value);
      } catch {
        throw new PlateError('INVALID');
      }
      let response;
      try {
        response = await fetchImpl(URL_LOOKUPS, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': randomUUID(),
          },
          body: JSON.stringify({ plate }),
          redirect: 'manual',
          signal: AbortSignal.timeout(12000),
        });
      } catch {
        throw new PlateError('UNAVAILABLE');
      }
      if (!response.ok) throw new PlateError(ERRORS[response.status] ?? 'UNAVAILABLE');
      let body;
      try {
        body = await response.json();
      } catch {
        throw new PlateError('INVALID_RESPONSE');
      }
      return readPlate(body);
    },
  };
}
