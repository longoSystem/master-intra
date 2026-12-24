import type { ConfiguracaoPublica } from '@/tipos/ambiente';

export const configuracao: ConfiguracaoPublica = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  nomeApp: import.meta.env.VITE_APP_NAME ?? 'MasterIntra',
};
