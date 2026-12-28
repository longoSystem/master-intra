import { z } from 'zod';
import {
  compartilhamentoExternoSchema,
  conviteExternoSchema,
  denunciaGestaoSchema,
  denunciaPublicaSchema,
  formularioPublicoSchema,
  idSchema,
  noticiaResumoSchema,
  respostaPaginadaSchema,
  vagaSchema,
  type AceitarConviteExternoEntrada,
  type AtualizarDenunciaEntrada,
  type CandidaturaPublicaEntrada,
  type CompartilhamentoExternoDto,
  type ConviteExternoDto,
  type CriarCompartilhamentoExternoEntrada,
  type CriarConviteExternoEntrada,
  type CriarDenunciaEntrada,
  type DenunciaGestaoDto,
  type DenunciaPublicaDto,
  type EnviarFormularioPublicoEntrada,
  type FormularioPublicoDto,
  type ListarDenunciasQuery,
  type NoticiaResumoDto,
  type SalvarFormularioPublicoEntrada,
  type VagaDto,
} from '@master-intra/contratos';
import { clienteHttp, clientePublico } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaDenuncias = respostaPaginadaSchema(denunciaGestaoSchema);
const idRespostaSchema = z.object({ id: idSchema });
const aceiteRespostaSchema = z.object({ usuario_id: idSchema });

// ---------------------------------------------------------------------------
// Rotas autenticadas (/api/v1/extranet) — usuário externo ou gestor
// ---------------------------------------------------------------------------

export async function convidarUsuarioExterno(entrada: CriarConviteExternoEntrada): Promise<ConviteExternoDto> {
  const { data } = await clienteHttp.post<unknown>('/extranet/convites', entrada);
  return conviteExternoSchema.parse(data);
}

export async function listarCompartilhamentos(): Promise<CompartilhamentoExternoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/extranet/compartilhamentos');
  return z.array(compartilhamentoExternoSchema).parse(data);
}

export async function criarCompartilhamento(entrada: CriarCompartilhamentoExternoEntrada): Promise<CompartilhamentoExternoDto> {
  const { data } = await clienteHttp.post<unknown>('/extranet/compartilhamentos', entrada);
  return compartilhamentoExternoSchema.parse(data);
}

export async function baixarCompartilhamento(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/extranet/compartilhamentos/${id}/download`, {
    responseType: 'blob',
  });
  return data;
}

export async function listarNoticiasExternas(): Promise<NoticiaResumoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/extranet/noticias');
  return z.array(noticiaResumoSchema).parse(data);
}

export async function listarFormulariosExtranet(): Promise<FormularioPublicoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/extranet/formularios');
  return z.array(formularioPublicoSchema).parse(data);
}

export async function criarFormularioExtranet(entrada: SalvarFormularioPublicoEntrada): Promise<FormularioPublicoDto> {
  const { data } = await clienteHttp.post<unknown>('/extranet/formularios', entrada);
  return formularioPublicoSchema.parse(data);
}

export async function listarDenunciasGestao(query: Partial<ListarDenunciasQuery>): Promise<Pagina<DenunciaGestaoDto>> {
  const { data } = await clienteHttp.get<unknown>('/extranet/denuncias', { params: query });
  return paginaDenuncias.parse(data);
}

export async function atualizarDenunciaGestao(id: number, entrada: AtualizarDenunciaEntrada): Promise<DenunciaGestaoDto> {
  const { data } = await clienteHttp.patch<unknown>(`/extranet/denuncias/${id}`, entrada);
  return denunciaGestaoSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Rotas públicas (/api/v1/publico) — sem sessão e sem cookies
// ---------------------------------------------------------------------------

export async function aceitarConviteExterno(slug: string, entrada: AceitarConviteExternoEntrada): Promise<{ usuario_id: number }> {
  const { data } = await clientePublico.post<unknown>(`/publico/${encodeURIComponent(slug)}/extranet/convites/aceitar`, entrada);
  return aceiteRespostaSchema.parse(data);
}

export async function obterFormularioPublico(slug: string, formSlug: string): Promise<FormularioPublicoDto> {
  const { data } = await clientePublico.get<unknown>(`/publico/${encodeURIComponent(slug)}/formularios/${encodeURIComponent(formSlug)}`);
  return formularioPublicoSchema.parse(data);
}

export async function responderFormularioPublico(
  slug: string,
  formSlug: string,
  entrada: EnviarFormularioPublicoEntrada,
): Promise<{ id: number }> {
  const { data } = await clientePublico.post<unknown>(
    `/publico/${encodeURIComponent(slug)}/formularios/${encodeURIComponent(formSlug)}/responder`,
    entrada,
  );
  return idRespostaSchema.parse(data);
}

export async function listarVagasPublicas(slug: string): Promise<VagaDto[]> {
  const { data } = await clientePublico.get<unknown>(`/publico/${encodeURIComponent(slug)}/vagas`);
  return z.array(vagaSchema).parse(data);
}

export async function candidatarVagaPublica(
  slug: string,
  vagaId: number,
  entrada: CandidaturaPublicaEntrada,
): Promise<{ id: number }> {
  const { data } = await clientePublico.post<unknown>(`/publico/${encodeURIComponent(slug)}/vagas/${vagaId}/candidaturas`, entrada);
  return idRespostaSchema.parse(data);
}

export async function registrarDenunciaPublica(slug: string, entrada: CriarDenunciaEntrada): Promise<DenunciaPublicaDto> {
  const { data } = await clientePublico.post<unknown>(`/publico/${encodeURIComponent(slug)}/denuncias`, entrada);
  return denunciaPublicaSchema.parse(data);
}

export async function consultarDenunciaPublica(slug: string, protocolo: string): Promise<DenunciaPublicaDto> {
  const { data } = await clientePublico.get<unknown>(
    `/publico/${encodeURIComponent(slug)}/denuncias/${encodeURIComponent(protocolo)}`,
  );
  return denunciaPublicaSchema.parse(data);
}
