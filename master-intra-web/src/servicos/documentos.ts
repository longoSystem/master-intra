import {
  assinaturaSchema,
  conteudoDocumentoSchema,
  documentoDetalheSchema,
  documentoSchema,
  linhaAssinaturaSchema,
  meuDocumentoSchema,
  respostaPaginadaSchema,
  type AssinarDocumentoEntrada,
  type AssinaturaDto,
  type AtualizarDocumentoEntrada,
  type ConteudoDocumentoDto,
  type CriarDocumentoEntrada,
  type DocumentoDetalheDto,
  type DocumentoDto,
  type ExportarAssinaturasQuery,
  type LinhaAssinaturaDto,
  type ListarDocumentosQuery,
  type ListarMeusDocumentosQuery,
  type MeuDocumentoDto,
  type RelatorioAssinaturasQuery,
  type VersaoDocumentoEntrada,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaMeus = respostaPaginadaSchema(meuDocumentoSchema);
const paginaGestao = respostaPaginadaSchema(documentoSchema);
const paginaRelatorio = respostaPaginadaSchema(linhaAssinaturaSchema);

export async function listarMeusDocumentos(query: Partial<ListarMeusDocumentosQuery>): Promise<Pagina<MeuDocumentoDto>> {
  const { data } = await clienteHttp.get<unknown>('/documentos/meus', { params: query });
  return paginaMeus.parse(data);
}

export async function abrirDocumento(id: number): Promise<ConteudoDocumentoDto> {
  const { data } = await clienteHttp.get<unknown>(`/documentos/${id}/conteudo`);
  return conteudoDocumentoSchema.parse(data);
}

export async function baixarArquivoDocumento(id: number, gestao = false): Promise<Blob> {
  const caminho = gestao ? `/documentos/${id}/gestao/arquivo` : `/documentos/${id}/arquivo`;
  const { data } = await clienteHttp.get<Blob>(caminho, { responseType: 'blob', timeout: 60_000 });
  return data;
}

export async function assinarDocumento(id: number, entrada: AssinarDocumentoEntrada): Promise<AssinaturaDto> {
  const { data } = await clienteHttp.post<unknown>(`/documentos/${id}/assinar`, entrada);
  return assinaturaSchema.parse(data);
}

export async function verificarComprovante(codigo: string): Promise<AssinaturaDto> {
  const { data } = await clienteHttp.get<unknown>(`/documentos/comprovantes/${encodeURIComponent(codigo)}`);
  return assinaturaSchema.parse(data);
}

export async function baixarComprovantePdf(codigo: string): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/documentos/comprovantes/${encodeURIComponent(codigo)}/arquivo`, {
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function listarRelatorioAssinaturas(id: number, query: Partial<RelatorioAssinaturasQuery>): Promise<Pagina<LinhaAssinaturaDto>> {
  const { data } = await clienteHttp.get<unknown>(`/documentos/${id}/assinaturas`, { params: query });
  return paginaRelatorio.parse(data);
}

export async function exportarRelatorioAssinaturas(id: number, query: Partial<ExportarAssinaturasQuery>): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/documentos/${id}/assinaturas/exportar`, {
    params: query,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function listarDocumentosGestao(query: Partial<ListarDocumentosQuery>): Promise<Pagina<DocumentoDto>> {
  const { data } = await clienteHttp.get<unknown>('/documentos', { params: query });
  return paginaGestao.parse(data);
}

export async function obterDocumentoGestao(id: number): Promise<DocumentoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/documentos/${id}`);
  return documentoDetalheSchema.parse(data);
}

export async function criarDocumento(entrada: CriarDocumentoEntrada): Promise<DocumentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/documentos', entrada);
  return documentoDetalheSchema.parse(data);
}

export async function atualizarDocumento(id: number, entrada: AtualizarDocumentoEntrada): Promise<DocumentoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/documentos/${id}`, entrada);
  return documentoDetalheSchema.parse(data);
}

export async function publicarDocumento(id: number): Promise<DocumentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/documentos/${id}/publicar`);
  return documentoDetalheSchema.parse(data);
}

export async function criarNovaVersaoDocumento(id: number, entrada: VersaoDocumentoEntrada): Promise<DocumentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/documentos/${id}/versoes`, entrada);
  return documentoDetalheSchema.parse(data);
}

export async function arquivarDocumento(id: number): Promise<DocumentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/documentos/${id}/arquivar`);
  return documentoDetalheSchema.parse(data);
}

export async function excluirDocumento(id: number): Promise<void> {
  await clienteHttp.delete(`/documentos/${id}`);
}
