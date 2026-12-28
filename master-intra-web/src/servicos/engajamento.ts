import {
  classificadoSchema,
  comunidadeMembroSchema,
  comunidadeSchema,
  idSchema,
  ModeracaoPublicacao,
  reconhecimentoSchema,
  respostaPaginadaSchema,
  seloPerfilSchema,
  storySchema,
  valoresEnum,
  type ClassificadoDto,
  type ComunidadeDto,
  type ComunidadeMembroDto,
  type ConvidarMembroComunidadeEntrada,
  type CriarReconhecimentoEntrada,
  type CriarStoryEntrada,
  type ModerarEngajamentoEntrada,
  type PaginacaoMeta,
  type ReconhecimentoDto,
  type ResponderIngressoComunidadeEntrada,
  type SalvarClassificadoEntrada,
  type SalvarComunidadeEntrada,
  type SeloPerfilDto,
  type StoryDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

export type TipoRecursoModeracaoEngajamento = 'STORY' | 'RECONHECIMENTO' | 'CLASSIFICADO' | 'COMUNIDADE';

const respostaModeracaoSchema = z.object({
  id: idSchema,
  moderacao: z.enum(valoresEnum(ModeracaoPublicacao)),
});

// ---------------------------------------------------------------------------
// Stories (RF-ENG-01)
// ---------------------------------------------------------------------------

export async function listarStories(): Promise<StoryDto[]> {
  const { data } = await clienteHttp.get<unknown>('/engajamento/stories');
  return z.array(storySchema).parse(data);
}

export async function publicarStory(entrada: CriarStoryEntrada): Promise<StoryDto> {
  const { data } = await clienteHttp.post<unknown>('/engajamento/stories', entrada);
  return storySchema.parse(data);
}

export async function excluirStory(id: number): Promise<void> {
  await clienteHttp.delete(`/engajamento/stories/${id}`);
}

// ---------------------------------------------------------------------------
// Reconhecimentos & Selos (RF-ENG-02/03)
// ---------------------------------------------------------------------------

export async function listarReconhecimentos(pagina = 1): Promise<{ itens: ReconhecimentoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/engajamento/reconhecimentos', { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(reconhecimentoSchema).parse(data);
}

export async function criarReconhecimento(entrada: CriarReconhecimentoEntrada): Promise<ReconhecimentoDto> {
  const { data } = await clienteHttp.post<unknown>('/engajamento/reconhecimentos', entrada);
  return reconhecimentoSchema.parse(data);
}

export async function listarSelosUsuario(usuarioId: number): Promise<SeloPerfilDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/engajamento/selos/${usuarioId}`);
  return z.array(seloPerfilSchema).parse(data);
}

// ---------------------------------------------------------------------------
// Classificados (RF-ENG-04)
// ---------------------------------------------------------------------------

export async function listarClassificados(
  opcoes: { pagina?: number; categoria?: string; termo?: string } = {},
): Promise<{ itens: ClassificadoDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, string | number> = { pagina: opcoes.pagina ?? 1, por_pagina: 20 };
  if (opcoes.categoria?.trim()) params['categoria'] = opcoes.categoria.trim();
  if (opcoes.termo?.trim()) params['termo'] = opcoes.termo.trim();
  const { data } = await clienteHttp.get<unknown>('/engajamento/classificados', { params });
  return respostaPaginadaSchema(classificadoSchema).parse(data);
}

export async function criarClassificado(entrada: SalvarClassificadoEntrada): Promise<ClassificadoDto> {
  const { data } = await clienteHttp.post<unknown>('/engajamento/classificados', entrada);
  return classificadoSchema.parse(data);
}

export async function atualizarClassificado(id: number, entrada: SalvarClassificadoEntrada): Promise<ClassificadoDto> {
  const { data } = await clienteHttp.put<unknown>(`/engajamento/classificados/${id}`, entrada);
  return classificadoSchema.parse(data);
}

export async function excluirClassificado(id: number): Promise<void> {
  await clienteHttp.delete(`/engajamento/classificados/${id}`);
}

// ---------------------------------------------------------------------------
// Comunidades (RF-ENG-05)
// ---------------------------------------------------------------------------

export async function listarComunidades(pagina = 1): Promise<{ itens: ComunidadeDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/engajamento/comunidades', { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(comunidadeSchema).parse(data);
}

export async function criarComunidade(entrada: SalvarComunidadeEntrada): Promise<ComunidadeDto> {
  const { data } = await clienteHttp.post<unknown>('/engajamento/comunidades', entrada);
  return comunidadeSchema.parse(data);
}

export async function ingressarComunidade(id: number): Promise<ComunidadeDto> {
  const { data } = await clienteHttp.post<unknown>(`/engajamento/comunidades/${id}/ingressar`);
  return comunidadeSchema.parse(data);
}

export async function convidarMembroComunidade(id: number, entrada: ConvidarMembroComunidadeEntrada): Promise<ComunidadeMembroDto[]> {
  const { data } = await clienteHttp.post<unknown>(`/engajamento/comunidades/${id}/convidar`, entrada);
  return z.array(comunidadeMembroSchema).parse(data);
}

export async function responderConviteComunidade(id: number, entrada: ResponderIngressoComunidadeEntrada): Promise<ComunidadeDto> {
  const { data } = await clienteHttp.post<unknown>(`/engajamento/comunidades/${id}/convite/responder`, entrada);
  return comunidadeSchema.parse(data);
}

export async function sairComunidade(id: number): Promise<void> {
  await clienteHttp.delete(`/engajamento/comunidades/${id}/sair`);
}

// ---------------------------------------------------------------------------
// Moderação unificada (RF-ENG-06)
// ---------------------------------------------------------------------------

export async function moderarRecursoEngajamento(
  tipo: TipoRecursoModeracaoEngajamento,
  id: number,
  entrada: ModerarEngajamentoEntrada,
): Promise<{ id: number; moderacao: ModeracaoPublicacao }> {
  const { data } = await clienteHttp.post<unknown>(`/engajamento/moderacao/${tipo}/${id}`, entrada);
  return respostaModeracaoSchema.parse(data);
}
