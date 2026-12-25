import { int } from './gateway.mjs';
import { createOpenAIProvider } from './provider.mjs';

/** Lê a configuração do ambiente (process.env no PC, `env` do Worker na nuvem). */
export function gatewayOptions(env) {
  const model = env.CARCHECK_AI_MODEL ?? 'gpt-6-luna';
  const accounts = JSON.parse(env.CARCHECK_AI_ACCOUNTS ?? '[]');
  if (!Array.isArray(accounts) || accounts.length === 0)
    throw new Error('Configure CARCHECK_AI_ACCOUNTS');
  const outputTokens = int(env.CARCHECK_AI_OUTPUT_TOKENS, 1000);
  return {
    accounts,
    provider: createOpenAIProvider({
      apiKey: env.OPENAI_API_KEY,
      model,
      outputTokens,
      timeoutMs: 20000,
    }),
    config: {
      model,
      outputTokens,
      monthly: int(env.CARCHECK_AI_MONTHLY_QUERIES, 100),
      globalMicroUsd: int(env.CARCHECK_AI_BUDGET_MICRO_USD, 5_000_000),
      userMicroUsd: int(env.CARCHECK_AI_USER_MICRO_USD, 150_000),
      inputPrice: Number(env.CARCHECK_AI_INPUT_RATE ?? 0.1),
      outputPrice: Number(env.CARCHECK_AI_OUTPUT_RATE ?? 0.5),
      fipeEnabled: env.CARCHECK_FIPE_ENABLED === '1',
      fipeCacheEnabled: env.CARCHECK_FIPE_CACHE_AUTHORIZED === '1',
      fipeToken: env.CARCHECK_FIPE_TOKEN,
      fipeDaily: int(env.CARCHECK_FIPE_DAILY_QUERIES, 400),
      historyKey: env.CARCHECK_HISTORY_ZAPCAR_KEY,
      historyLiveAuthorized: env.CARCHECK_HISTORY_LIVE_AUTHORIZED === '1',
      historyDaily: int(env.CARCHECK_HISTORY_DAILY, 20),
      historyMonthlyLive: int(env.CARCHECK_HISTORY_MONTHLY_LIVE, 0),
    },
  };
}
