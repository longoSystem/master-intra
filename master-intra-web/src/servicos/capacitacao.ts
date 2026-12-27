import { z } from 'zod';
import {
  areaConhecimentoSchema,
  aulaDetalheSchema,
  avaliacaoParaResponderSchema,
  certificadoSchema,
  cursoDetalheSchema,
  cursoResumoSchema,
  linhaEquipeCapacitacaoSchema,
  matriculaResumoSchema,
  painelCapacitacaoSchema,
  pendenciaSchema,
  respostaPaginadaSchema,
  resultadoAvaliacaoSchema,
  trilhaSchema,
  verificacaoCertificadoSchema,
  type AreaConhecimentoDto,
  type AulaDetalheDto,
  type AvaliacaoParaResponderDto,
  type CertificadoDto,
  type CursoDetalheDto,
  type CursoResumoDto,
  type ExportarEquipeCapacitacaoQuery,
  type LinhaEquipeCapacitacaoDto,
  type ListarCursosQuery,
  type ListarEquipeCapacitacaoQuery,
  type MatriculaResumoDto,
  type PaginacaoMeta,
  type PainelCapacitacaoDto,
  type PendenciaDto,
  type RegistrarProgressoEntrada,
  type ResponderAvaliacaoEntrada,
  type ResultadoAvaliacaoDto,
  type SalvarAreaConhecimentoEntrada,
  type SalvarAvaliacaoEntrada,
  type SalvarCursoEntrada,
  type SalvarGradeCursoEntrada,
  type SalvarObrigatoriedadesEntrada,
  type SalvarTrilhaEntrada,
  type TrilhaDto,
  type VerificacaoCertificadoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function buscarPainelCapacitacao(): Promise<PainelCapacitacaoDto> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/painel');
  return painelCapacitacaoSchema.parse(data);
}

export async function listarPendenciasCapacitacao(): Promise<PendenciaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/pendencias');
  return z.array(pendenciaSchema).parse(data);
}

export async function listarAreasCapacitacao(): Promise<AreaConhecimentoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/areas');
  return z.array(areaConhecimentoSchema).parse(data);
}

export async function salvarAreaCapacitacao(id: number | null, entrada: SalvarAreaConhecimentoEntrada): Promise<AreaConhecimentoDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/capacitacao/areas/${id}`, entrada)
    : await clienteHttp.post<unknown>('/capacitacao/areas', entrada);
  return areaConhecimentoSchema.parse(data);
}

export async function excluirAreaCapacitacao(id: number): Promise<void> {
  await clienteHttp.delete(`/capacitacao/areas/${id}`);
}

export async function listarCursos(
  query: Partial<ListarCursosQuery> = {},
): Promise<{ itens: CursoResumoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/cursos', { params: query });
  return respostaPaginadaSchema(cursoResumoSchema).parse(data);
}

export async function detalharCurso(id: number): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/capacitacao/cursos/${id}`);
  return cursoDetalheSchema.parse(data);
}

export async function criarCurso(entrada: SalvarCursoEntrada): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/capacitacao/cursos', entrada);
  return cursoDetalheSchema.parse(data);
}

export async function editarCurso(id: number, entrada: SalvarCursoEntrada): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/capacitacao/cursos/${id}`, entrada);
  return cursoDetalheSchema.parse(data);
}

export async function excluirCurso(id: number): Promise<void> {
  await clienteHttp.delete(`/capacitacao/cursos/${id}`);
}

export async function baixarCapaCurso(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/capacitacao/cursos/${id}/capa`, { responseType: 'blob' });
  return data;
}

export async function salvarGradeCurso(id: number, entrada: SalvarGradeCursoEntrada): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/capacitacao/cursos/${id}/grade`, entrada);
  return cursoDetalheSchema.parse(data);
}

export async function salvarAvaliacaoCurso(id: number, entrada: SalvarAvaliacaoEntrada): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/capacitacao/cursos/${id}/avaliacao`, entrada);
  return cursoDetalheSchema.parse(data);
}

export async function excluirAvaliacaoCurso(id: number): Promise<void> {
  await clienteHttp.delete(`/capacitacao/cursos/${id}/avaliacao`);
}

export async function salvarObrigatoriedadesCurso(id: number, entrada: SalvarObrigatoriedadesEntrada): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/capacitacao/cursos/${id}/obrigatoriedades`, entrada);
  return cursoDetalheSchema.parse(data);
}

export async function publicarCurso(id: number): Promise<CursoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/capacitacao/cursos/${id}/publicar`);
  return cursoDetalheSchema.parse(data);
}

export async function inscreverCurso(id: number): Promise<MatriculaResumoDto> {
  const { data } = await clienteHttp.post<unknown>(`/capacitacao/cursos/${id}/inscrever`);
  return matriculaResumoSchema.parse(data);
}

export async function iniciarCurso(id: number): Promise<MatriculaResumoDto> {
  const { data } = await clienteHttp.post<unknown>(`/capacitacao/cursos/${id}/iniciar`);
  return matriculaResumoSchema.parse(data);
}

export async function concluirCurso(id: number): Promise<MatriculaResumoDto> {
  const { data } = await clienteHttp.post<unknown>(`/capacitacao/cursos/${id}/concluir`);
  return matriculaResumoSchema.parse(data);
}

export async function buscarAula(cursoId: number, aulaId: number): Promise<AulaDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/capacitacao/cursos/${cursoId}/aulas/${aulaId}`);
  return aulaDetalheSchema.parse(data);
}

export async function baixarArquivoAula(cursoId: number, aulaId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/capacitacao/cursos/${cursoId}/aulas/${aulaId}/arquivo`, { responseType: 'blob' });
  return data;
}

export async function registrarProgressoAula(
  cursoId: number,
  aulaId: number,
  entrada: RegistrarProgressoEntrada,
): Promise<MatriculaResumoDto> {
  const { data } = await clienteHttp.post<unknown>(`/capacitacao/cursos/${cursoId}/aulas/${aulaId}/progresso`, entrada);
  return matriculaResumoSchema.parse(data);
}

export async function buscarAvaliacaoParaResponder(cursoId: number): Promise<AvaliacaoParaResponderDto> {
  const { data } = await clienteHttp.get<unknown>(`/capacitacao/cursos/${cursoId}/avaliacao`);
  return avaliacaoParaResponderSchema.parse(data);
}

export async function responderAvaliacao(
  cursoId: number,
  respostas: ResponderAvaliacaoEntrada['respostas'],
): Promise<ResultadoAvaliacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/capacitacao/cursos/${cursoId}/avaliacao/tentativas`, { respostas });
  return resultadoAvaliacaoSchema.parse(data);
}

export async function listarCertificados(): Promise<CertificadoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/certificados');
  return z.array(certificadoSchema).parse(data);
}

export async function baixarCertificadoPdf(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/capacitacao/certificados/${id}/arquivo`, { responseType: 'blob' });
  return data;
}

export async function verificarCertificadoPublico(codigo: string): Promise<VerificacaoCertificadoDto> {
  const { data } = await clienteHttp.get<unknown>(`/publico/certificados/${encodeURIComponent(codigo)}`);
  return verificacaoCertificadoSchema.parse(data);
}

export async function listarTrilhas(): Promise<TrilhaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/trilhas');
  return z.array(trilhaSchema).parse(data);
}

export async function detalharTrilha(id: number): Promise<TrilhaDto> {
  const { data } = await clienteHttp.get<unknown>(`/capacitacao/trilhas/${id}`);
  return trilhaSchema.parse(data);
}

export async function salvarTrilha(id: number | null, entrada: SalvarTrilhaEntrada): Promise<TrilhaDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/capacitacao/trilhas/${id}`, entrada)
    : await clienteHttp.post<unknown>('/capacitacao/trilhas', entrada);
  return trilhaSchema.parse(data);
}

export async function excluirTrilha(id: number): Promise<void> {
  await clienteHttp.delete(`/capacitacao/trilhas/${id}`);
}

export async function listarEquipeCapacitacao(
  query: Partial<ListarEquipeCapacitacaoQuery> = {},
): Promise<{ itens: LinhaEquipeCapacitacaoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/capacitacao/equipe', { params: query });
  return respostaPaginadaSchema(linhaEquipeCapacitacaoSchema).parse(data);
}

export async function exportarEquipeCapacitacao(query: Partial<ExportarEquipeCapacitacaoQuery> = {}): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>('/capacitacao/equipe/exportar', { params: query, responseType: 'blob' });
  return data;
}
