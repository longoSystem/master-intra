import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { saudeRespostaSchema, tokenAcessoSchema, type SaudeResposta, type TokenAcesso } from '@master-intra/contratos';
import { configuracao } from '@/utils/configuracao';
import { definirToken, limparToken, obterToken } from '@/servicos/sessaoToken';

export const clienteHttp = axios.create({
  baseURL: configuracao.apiBaseUrl,
  withCredentials: true,
  timeout: 15_000,
});

/** Cliente para rotas públicas/anônimas (Trabalhe Conosco, Denúncias): nunca envia cookies de sessão nem Authorization. */
export const clientePublico = axios.create({
  baseURL: configuracao.apiBaseUrl,
  withCredentials: false,
  timeout: 15_000,
});

/** Rotas que nunca disparam renovação automática (evita laço). */
const ROTAS_SEM_RENOVACAO = ['/auth/login', '/auth/refresh', '/auth/logout', '/publico/'];

type ConfigComRepeticao = InternalAxiosRequestConfig & { _repetida?: boolean };

let renovacaoEmAndamento: Promise<TokenAcesso> | null = null;
let aoRenovar: ((token: TokenAcesso) => void) | null = null;
let aoExpirar: (() => void) | null = null;

/** Registrado pela store de autenticação (evita dependência circular). */
export function registrarEventosSessao(eventos: { aoRenovar: (token: TokenAcesso) => void; aoExpirar: () => void }): void {
  aoRenovar = eventos.aoRenovar;
  aoExpirar = eventos.aoExpirar;
}

/** POST /auth/refresh com o cookie HttpOnly `mi_refresh`; chamadas concorrentes compartilham a mesma promessa. */
export function renovarToken(): Promise<TokenAcesso> {
  renovacaoEmAndamento ??= clienteHttp
    .post<unknown>('/auth/refresh')
    .then(({ data }) => {
      const token = tokenAcessoSchema.parse(data);
      definirToken(token.access_token, token.expira_em);
      aoRenovar?.(token);
      return token;
    })
    .finally(() => {
      renovacaoEmAndamento = null;
    });
  return renovacaoEmAndamento;
}

clienteHttp.interceptors.request.use((config) => {
  const token = obterToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

clienteHttp.interceptors.response.use(
  (resposta) => resposta,
  async (erro: AxiosError) => {
    const config = erro.config as ConfigComRepeticao | undefined;
    const url = config?.url ?? '';
    const elegivel = erro.response?.status === 401 && config && !config._repetida && !ROTAS_SEM_RENOVACAO.some((r) => url.startsWith(r));
    if (!elegivel) throw erro;
    config._repetida = true;
    try {
      await renovarToken();
    } catch {
      limparToken();
      aoExpirar?.();
      throw erro;
    }
    return clienteHttp.request(config);
  },
);

export async function consultarSaude(): Promise<SaudeResposta> {
  const { data } = await clienteHttp.get<unknown>('/saude');
  return saudeRespostaSchema.parse(data);
}
