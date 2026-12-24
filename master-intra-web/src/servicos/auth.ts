import { z } from 'zod';
import {
  euRespostaSchema,
  loginConfigRespostaSchema,
  loginRespostaSchema,
  mensagemRespostaSchema,
  sessaoRespostaSchema,
  termoPendenteSchema,
  tokenAcessoSchema,
  type AceitarTermosEntrada,
  type EsqueciSenhaEntrada,
  type EuResposta,
  type LoginConfigResposta,
  type LoginEntrada,
  type LoginMfaEntrada,
  type LoginResposta,
  type RedefinirSenhaEntrada,
  type SessaoResposta,
  type TermoPendente,
  type TokenAcesso,
  type TrocarSenhaEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import { configuracao } from '@/utils/configuracao';

/** GET /publico/empresas/:slug/login-config (RF-AUT-09). */
export async function buscarConfiguracaoLogin(slug: string): Promise<LoginConfigResposta> {
  const { data } = await clienteHttp.get<unknown>(`/publico/empresas/${encodeURIComponent(slug)}/login-config`);
  return loginConfigRespostaSchema.parse(data);
}

/** Imagem pública de banner do login (sem autenticação). */
export function urlImagemBannerLogin(id: number, slug: string): string {
  return `${configuracao.apiBaseUrl}/publico/banners/${id}/imagem?empresa=${encodeURIComponent(slug)}`;
}

export async function entrar(entrada: LoginEntrada): Promise<LoginResposta> {
  const { data } = await clienteHttp.post<unknown>('/auth/login', entrada);
  return loginRespostaSchema.parse(data);
}

export async function confirmarMfa(entrada: LoginMfaEntrada): Promise<TokenAcesso> {
  const { data } = await clienteHttp.post<unknown>('/auth/login/mfa', entrada);
  return tokenAcessoSchema.parse(data);
}

export async function sair(): Promise<void> {
  await clienteHttp.post('/auth/logout');
}

export async function buscarEu(): Promise<EuResposta> {
  const { data } = await clienteHttp.get<unknown>('/auth/eu');
  return euRespostaSchema.parse(data);
}

export async function listarSessoes(): Promise<SessaoResposta[]> {
  const { data } = await clienteHttp.get<unknown>('/auth/sessoes');
  return z.array(sessaoRespostaSchema).parse(data);
}

export async function encerrarSessao(id: number): Promise<void> {
  await clienteHttp.delete(`/auth/sessoes/${id}`);
}

export async function solicitarRecuperacao(entrada: EsqueciSenhaEntrada): Promise<string> {
  const { data } = await clienteHttp.post<unknown>('/auth/esqueci-senha', entrada);
  return mensagemRespostaSchema.parse(data).mensagem;
}

export async function redefinirSenha(entrada: RedefinirSenhaEntrada): Promise<string> {
  const { data } = await clienteHttp.post<unknown>('/auth/redefinir-senha', entrada);
  return mensagemRespostaSchema.parse(data).mensagem;
}

export async function trocarSenha(entrada: TrocarSenhaEntrada): Promise<string> {
  const { data } = await clienteHttp.post<unknown>('/auth/trocar-senha', entrada);
  return mensagemRespostaSchema.parse(data).mensagem;
}

export async function listarTermosPendentes(): Promise<TermoPendente[]> {
  const { data } = await clienteHttp.get<unknown>('/auth/termos-pendentes');
  return z.array(termoPendenteSchema).parse(data);
}

export async function aceitarTermos(entrada: AceitarTermosEntrada): Promise<void> {
  await clienteHttp.post('/auth/aceitar-termos', entrada);
}
