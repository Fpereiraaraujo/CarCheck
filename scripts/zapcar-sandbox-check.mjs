// Confere o adaptador da ZapCar contra o sandbox real (sem cobrança).
// Uso: CARCHECK_HISTORY_ZAPCAR_KEY=zc_test_... node scripts/zapcar-sandbox-check.mjs [PLACAS...]
// A chave vem só da variável de ambiente; nunca a coloque em arquivo do repositório.
import { createZapcarHistoryProvider } from '../apps/intelligence-api/src/zapcarHistory.mjs';

const apiKey = process.env.CARCHECK_HISTORY_ZAPCAR_KEY;
if (!apiKey?.startsWith('zc_test_')) {
  console.error('Defina CARCHECK_HISTORY_ZAPCAR_KEY com a chave de TESTE (zc_test_...).');
  process.exit(1);
}
const plates = process.argv.slice(2);
const provider = createZapcarHistoryProvider({ apiKey });
for (const plate of plates.length
  ? plates
  : ['TST0001', 'TST0002', 'TST0003', 'TST0005', 'TST0404']) {
  const started = Date.now();
  try {
    const result = await provider.lookup('sandbox-check', plate);
    const summary = result.categories
      .filter((item) => item.status !== 'NOT_REQUESTED')
      .map(
        (item) =>
          `${item.category}=${item.status}${item.codes.length ? `[${item.codes}]` : ''}${item.count !== null ? `(${item.count})` : ''}`,
      );
    console.log(
      plate,
      `${Date.now() - started} ms`,
      result.environment,
      result.complete ? 'completo' : 'parcial',
      summary.join(' '),
    );
  } catch (error) {
    console.log(plate, `${Date.now() - started} ms`, 'erro', error.code ?? error.message);
  }
}
