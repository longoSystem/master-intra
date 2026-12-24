import { z } from 'zod';
import {
  completudePerfilSchema,
  concessaoFichaSchema,
  fichaMedicaSchema,
  itemCurriculoSchema,
  noOrganogramaSchema,
  organogramaSchema,
  perfilColaboradorSchema,
  perfilProprioSchema,
  privacidadePerfilSchema,
  solicitacaoLgpdSchema,
  sugestaoEtiquetaSchema,
  type AtualizarPerfilColaboradorEntrada,
  type CompletudePerfilDto,
  type ConcessaoFichaDto,
  type CriarConcessaoFichaEntrada,
  type FichaMedicaDto,
  type ItemCurriculoDto,
  type NoOrganogramaDto,
  type OrganogramaDto,
  type PerfilColaboradorDto,
  type PerfilProprioDto,
  type PrivacidadePerfilDto,
  type SalvarFichaMedicaEntrada,
  type SalvarItemCurriculoEntrada,
  type SolicitacaoLgpdDto,
  type SugestaoEtiquetaDto,
  type TipoEtiqueta,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

/** RF-PER-01..17: perfil do próprio colaborador. */
export async function buscarMeuPerfil(): Promise<PerfilProprioDto> {
  const { data } = await clienteHttp.get<unknown>('/perfil/eu');
  return perfilProprioSchema.parse(data);
}

export async function atualizarMeuPerfil(entrada: AtualizarPerfilColaboradorEntrada): Promise<PerfilProprioDto> {
  const { data } = await clienteHttp.patch<unknown>('/perfil/eu', entrada);
  return perfilProprioSchema.parse(data);
}

export async function buscarCompletude(): Promise<CompletudePerfilDto> {
  const { data } = await clienteHttp.get<unknown>('/perfil/eu/completude');
  return completudePerfilSchema.parse(data);
}

export async function buscarPrivacidade(): Promise<PrivacidadePerfilDto> {
  const { data } = await clienteHttp.get<unknown>('/perfil/eu/privacidade');
  return privacidadePerfilSchema.parse(data);
}

export async function salvarPrivacidade(entrada: PrivacidadePerfilDto): Promise<PrivacidadePerfilDto> {
  const { data } = await clienteHttp.put<unknown>('/perfil/eu/privacidade', entrada);
  return privacidadePerfilSchema.parse(data);
}

export async function salvarEtiquetas(tipo: TipoEtiqueta, nomes: readonly string[]): Promise<string[]> {
  const { data } = await clienteHttp.put<unknown>('/perfil/eu/etiquetas', { tipo, nomes });
  return z.array(z.string()).parse(data);
}

export async function sugerirEtiquetas(tipo: TipoEtiqueta, termo: string, limite = 10): Promise<SugestaoEtiquetaDto[]> {
  const params: Record<string, string | number> = { tipo, limite };
  if (termo.trim()) params['termo'] = termo.trim();
  const { data } = await clienteHttp.get<unknown>('/perfil/etiquetas/sugestoes', { params });
  return z.array(sugestaoEtiquetaSchema).parse(data);
}

export async function criarItemCurriculo(entrada: SalvarItemCurriculoEntrada): Promise<ItemCurriculoDto> {
  const { data } = await clienteHttp.post<unknown>('/perfil/eu/curriculo', entrada);
  return itemCurriculoSchema.parse(data);
}

export async function atualizarItemCurriculo(id: number, entrada: SalvarItemCurriculoEntrada): Promise<ItemCurriculoDto> {
  const { data } = await clienteHttp.put<unknown>(`/perfil/eu/curriculo/${id}`, entrada);
  return itemCurriculoSchema.parse(data);
}

export async function excluirItemCurriculo(id: number): Promise<void> {
  await clienteHttp.delete(`/perfil/eu/curriculo/${id}`);
}

/** RF-PER-16: pedido de remoção do perfil vira solicitação LGPD com protocolo. */
export async function solicitarRemocaoPerfil(descricao: string | null): Promise<SolicitacaoLgpdDto> {
  const { data } = await clienteHttp.post<unknown>('/perfil/eu/remocao', descricao ? { descricao } : {});
  return solicitacaoLgpdSchema.parse(data);
}

export async function buscarPerfilColega(usuarioId: number): Promise<PerfilColaboradorDto> {
  const { data } = await clienteHttp.get<unknown>(`/perfil/${usuarioId}`);
  return perfilColaboradorSchema.parse(data);
}

/** RF-PER-12: quadro organizacional navegável. */
export async function buscarOrganograma(usuarioId: number): Promise<OrganogramaDto> {
  const { data } = await clienteHttp.get<unknown>(`/perfil/organograma/${usuarioId}`);
  return organogramaSchema.parse(data);
}

export async function buscarPessoasOrganograma(termo: string, limite = 10): Promise<NoOrganogramaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/perfil/organograma/busca', { params: { termo, limite } });
  return z.array(noOrganogramaSchema).parse(data);
}

/** RF-PER-13/14: ficha médica do titular (zero break-glass). */
export async function buscarMinhaFicha(): Promise<FichaMedicaDto> {
  const { data } = await clienteHttp.get<unknown>('/perfil/ficha-medica');
  return fichaMedicaSchema.parse(data);
}

export async function salvarMinhaFicha(entrada: SalvarFichaMedicaEntrada): Promise<FichaMedicaDto> {
  const { data } = await clienteHttp.put<unknown>('/perfil/ficha-medica', entrada);
  return fichaMedicaSchema.parse(data);
}

/** Sem concessão vigente a API responde 404 (a tela mostra "não encontrado"). */
export async function buscarFichaColega(usuarioId: number): Promise<FichaMedicaDto> {
  const { data } = await clienteHttp.get<unknown>(`/perfil/${usuarioId}/ficha-medica`);
  return fichaMedicaSchema.parse(data);
}

export async function listarConcessoesFicha(): Promise<ConcessaoFichaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/perfil/ficha-medica/concessoes');
  return z.array(concessaoFichaSchema).parse(data);
}

export async function concederFicha(entrada: CriarConcessaoFichaEntrada): Promise<ConcessaoFichaDto> {
  const { data } = await clienteHttp.post<unknown>('/perfil/ficha-medica/concessoes', entrada);
  return concessaoFichaSchema.parse(data);
}

export async function revogarConcessaoFicha(id: number): Promise<ConcessaoFichaDto> {
  const { data } = await clienteHttp.post<unknown>(`/perfil/ficha-medica/concessoes/${id}/revogar`);
  return concessaoFichaSchema.parse(data);
}
