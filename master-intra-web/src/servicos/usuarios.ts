import { z } from 'zod';
import {
  movimentacaoSchema,
  respostaPaginadaSchema,
  resultadoImportacaoSchema,
  resultadoTransferenciaSchema,
  simulacaoImportacaoSchema,
  usuarioDetalheSchema,
  usuarioSchema,
  type AplicarImportacaoEntrada,
  type AtualizarUsuarioEntrada,
  type CriarUsuarioEntrada,
  type ImportacaoEntrada,
  type MovimentacaoDto,
  type ResultadoImportacao,
  type ResultadoTransferencia,
  type SimulacaoImportacao,
  type SituacaoUsuario,
  type UsuarioDetalheDto,
  type UsuarioDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

export interface FiltroUsuarios {
  readonly pagina: number;
  readonly busca?: string;
  readonly situacao?: SituacaoUsuario;
  readonly ordenar_por?: string;
  readonly direcao?: 'asc' | 'desc';
  readonly por_pagina?: number;
}

/** RF-ADM-01: cadastro de usuários. */
export async function listarUsuarios(filtro: FiltroUsuarios): Promise<Pagina<UsuarioDto>> {
  const params: Record<string, string | number> = { pagina: filtro.pagina, por_pagina: filtro.por_pagina ?? 20 };
  if (filtro.busca?.trim()) params['busca'] = filtro.busca.trim();
  if (filtro.situacao) params['situacao'] = filtro.situacao;
  if (filtro.ordenar_por) params['ordenar_por'] = filtro.ordenar_por;
  if (filtro.direcao) params['direcao'] = filtro.direcao;
  const { data } = await clienteHttp.get<unknown>('/usuarios', { params });
  return respostaPaginadaSchema(usuarioSchema).parse(data);
}

export async function buscarUsuario(id: number): Promise<UsuarioDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/usuarios/${id}`);
  return usuarioDetalheSchema.parse(data);
}

export async function listarMovimentacoes(id: number): Promise<MovimentacaoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/usuarios/${id}/movimentacoes`);
  return z.array(movimentacaoSchema).parse(data);
}

export async function criarUsuario(entrada: CriarUsuarioEntrada): Promise<UsuarioDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/usuarios', entrada);
  return usuarioDetalheSchema.parse(data);
}

export async function atualizarUsuario(id: number, entrada: AtualizarUsuarioEntrada): Promise<UsuarioDetalheDto> {
  const { data } = await clienteHttp.patch<unknown>(`/usuarios/${id}`, entrada);
  return usuarioDetalheSchema.parse(data);
}

export async function inativarUsuario(id: number): Promise<void> {
  await clienteHttp.post(`/usuarios/${id}/inativar`);
}

export async function reativarUsuario(id: number): Promise<void> {
  await clienteHttp.post(`/usuarios/${id}/reativar`);
}

/** RF-ADM-04: transferência de atividades ao inativar. */
export async function transferirAtividades(id: number, destinoId: number): Promise<ResultadoTransferencia> {
  const { data } = await clienteHttp.post<unknown>(`/usuarios/${id}/transferir-atividades`, { destino_id: destinoId });
  return resultadoTransferenciaSchema.parse(data);
}

/** RF-ADM-02/03: importação CSV com simulação obrigatória e segunda aprovação (RN-ADM-03). */
export async function simularImportacao(entrada: ImportacaoEntrada): Promise<SimulacaoImportacao> {
  const { data } = await clienteHttp.post<unknown>('/usuarios/importacao/simular', entrada, { timeout: 120_000 });
  return simulacaoImportacaoSchema.parse(data);
}

export async function aplicarImportacao(entrada: AplicarImportacaoEntrada): Promise<ResultadoImportacao> {
  const { data } = await clienteHttp.post<unknown>('/usuarios/importacao/aplicar', entrada, { timeout: 120_000 });
  return resultadoImportacaoSchema.parse(data);
}
