import {
  comentarioSchema,
  feedSchema,
  publicacaoDenunciadaSchema,
  publicacaoSchema,
  respostaPaginadaSchema,
  resultadoDenunciaSchema,
  resumoReacoesSchema,
  type ComentarioDto,
  type CriarPublicacaoEntrada,
  type DecisaoModeracao,
  type FeedDto,
  type PublicacaoDenunciadaDto,
  type PublicacaoDto,
  type ResultadoDenunciaDto,
  type ResumoReacoesDto,
  type TipoReacao,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

/** RF-SOC-04 / RF-INI-08: feed por cursor. */
export async function buscarFeed(cursor?: string, limite = 10, usuarioId?: number): Promise<FeedDto> {
  const params: Record<string, string | number> = { limite };
  if (cursor) params['cursor'] = cursor;
  if (usuarioId !== undefined) params['usuario_id'] = usuarioId;
  const { data } = await clienteHttp.get<unknown>('/social/feed', { params });
  return feedSchema.parse(data);
}

export async function publicar(entrada: CriarPublicacaoEntrada): Promise<PublicacaoDto> {
  const { data } = await clienteHttp.post<unknown>('/social/publicacoes', entrada);
  return publicacaoSchema.parse(data);
}

/** RF-SOC-09 / RN-SOC-03: edição marca "editado". */
export async function editarPublicacao(id: number, texto: string, mencoes: readonly number[]): Promise<PublicacaoDto> {
  const { data } = await clienteHttp.put<unknown>(`/social/publicacoes/${id}`, { texto, mencoes });
  return publicacaoSchema.parse(data);
}

export async function excluirPublicacao(id: number): Promise<void> {
  await clienteHttp.delete(`/social/publicacoes/${id}`);
}

/** RF-SOC-10 / RN-SOC-01. */
export async function denunciarPublicacao(id: number, motivo: string): Promise<ResultadoDenunciaDto> {
  const { data } = await clienteHttp.post<unknown>(`/social/publicacoes/${id}/denunciar`, { motivo });
  return resultadoDenunciaSchema.parse(data);
}

/** RF-SOC-11 / RN-SOC-02. */
export async function moderarPublicacao(id: number, decisao: DecisaoModeracao, motivo: string): Promise<PublicacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/social/publicacoes/${id}/moderar`, { decisao, motivo });
  return publicacaoSchema.parse(data);
}

export async function listarModeracao(pagina = 1): Promise<Pagina<PublicacaoDenunciadaDto>> {
  const { data } = await clienteHttp.get<unknown>('/social/moderacao', { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(publicacaoDenunciadaSchema).parse(data);
}

/** RF-SOC-12: fixa até a data/hora informada (ISO UTC). */
export async function fixarPublicacao(id: number, ate: string): Promise<PublicacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/social/publicacoes/${id}/fixar`, { ate });
  return publicacaoSchema.parse(data);
}

export async function desafixarPublicacao(id: number): Promise<PublicacaoDto> {
  const { data } = await clienteHttp.delete<unknown>(`/social/publicacoes/${id}/fixar`);
  return publicacaoSchema.parse(data);
}

// Reações e comentários (rotas comuns de conteúdo; id da publicação = id do conteúdo).
export async function buscarReacoes(conteudoId: number): Promise<ResumoReacoesDto> {
  const { data } = await clienteHttp.get<unknown>(`/conteudos/${conteudoId}/reacoes`);
  return resumoReacoesSchema.parse(data);
}

export async function reagir(conteudoId: number, tipo: TipoReacao): Promise<ResumoReacoesDto> {
  const { data } = await clienteHttp.put<unknown>(`/conteudos/${conteudoId}/reacao`, { tipo });
  return resumoReacoesSchema.parse(data);
}

export async function removerReacao(conteudoId: number): Promise<ResumoReacoesDto> {
  const { data } = await clienteHttp.delete<unknown>(`/conteudos/${conteudoId}/reacao`);
  return resumoReacoesSchema.parse(data);
}

export async function listarComentariosPublicacao(conteudoId: number): Promise<Pagina<ComentarioDto>> {
  const { data } = await clienteHttp.get<unknown>(`/conteudos/${conteudoId}/comentarios`, { params: { pagina: 1, por_pagina: 50 } });
  return respostaPaginadaSchema(comentarioSchema).parse(data);
}

export async function comentarPublicacao(conteudoId: number, texto: string): Promise<ComentarioDto> {
  const { data } = await clienteHttp.post<unknown>(`/conteudos/${conteudoId}/comentarios`, { texto });
  return comentarioSchema.parse(data);
}

/** Mídia da publicação e imagem do cartão automático (RF-SOC-07). */
export async function baixarAnexo(anexoId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/anexos/${anexoId}/download`, { responseType: 'blob', timeout: 60_000 });
  return data;
}
