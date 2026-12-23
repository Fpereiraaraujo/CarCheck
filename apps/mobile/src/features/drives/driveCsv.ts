import { copy } from '@/copy/pt-BR';
import type { DriveRecord } from '@/drives/driveStore';

const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
const decimal = (value: number | null) =>
  value === null || !Number.isFinite(value) ? '' : value.toFixed(2).replace('.', ',');

/** Exportação solicitada pelo usuário; deliberadamente exclui a rota e identificadores. */
export function driveCsv(drives: readonly DriveRecord[], carId: string): string {
  const rows = drives
    .filter((drive) => drive.carId === carId)
    .map((drive) =>
      [
        new Date(drive.startedAt).toISOString(),
        new Date(drive.endedAt).toISOString(),
        copy.benchmark.origins[drive.origin],
        decimal(drive.km),
        decimal(drive.movingMs / 60_000),
        decimal(drive.idleMs / 60_000),
        decimal(drive.maxSpeed),
        decimal(drive.liters),
        decimal(drive.kmPerL),
        copy.drives.ends[drive.end],
      ]
        .map(cell)
        .join(';'),
    );
  return '\uFEFF' + [copy.benchmark.driveColumns.map(cell).join(';'), ...rows].join('\r\n');
}
