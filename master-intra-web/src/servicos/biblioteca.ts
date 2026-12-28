import {
  emprestimoSchema,
  exemplarSchema,
  obraAvaliacaoSchema,
  obraSchema,
  regrasBibliotecaSchema,
  reservaObraSchema,
  respostaPaginadaSchema,
  type AvaliarObraEntrada,
  type CriarEmprestimoEntrada,
  type CriarExemplarEntrada,
  type EmprestimoDto,
  type ExemplarDto,
  type ListarEmprestimosQuery,
  type ListarObrasQuery,
  type ObraAvaliacaoDto,
  type ObraDto,
  type PaginacaoMeta,
  type RegrasBibliotecaDto,
  type ReservaObraDto,
  type SalvarObraEntrada,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function listarObras(
  query: Partial<ListarObrasQuery> = {},
): Promise<{ itens: ObraDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/biblioteca/obras', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(obraSchema).parse(data);
}

export async function detalharObra(id: number): Promise<ObraDto> {
  const { data } = await clienteHttp.get<unknown>(`/biblioteca/obras/${id}`);
  return obraSchema.parse(data);
}

export async function salvarObra(entrada: SalvarObraEntrada, id?: number): Promise<ObraDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/biblioteca/obras/${id}`, entrada)
    : await clienteHttp.post<unknown>('/biblioteca/obras', entrada);
  return obraSchema.parse(data);
}

export async function listarExemplaresObra(obraId: number): Promise<ExemplarDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/biblioteca/obras/${obraId}/exemplares`);
  return z.array(exemplarSchema).parse(data);
}

export async function criarExemplarObra(obraId: number, entrada: CriarExemplarEntrada): Promise<ExemplarDto> {
  const { data } = await clienteHttp.post<unknown>(`/biblioteca/obras/${obraId}/exemplares`, entrada);
  return exemplarSchema.parse(data);
}

export async function baixarDigitalObra(obraId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/biblioteca/obras/${obraId}/digital`, { responseType: 'blob' });
  return data;
}

export async function reservarObra(obraId: number): Promise<ReservaObraDto> {
  const { data } = await clienteHttp.post<unknown>(`/biblioteca/obras/${obraId}/reservar`);
  return reservaObraSchema.parse(data);
}

export async function listarMinhasReservas(): Promise<ReservaObraDto[]> {
  const { data } = await clienteHttp.get<unknown>('/biblioteca/reservas');
  return z.array(reservaObraSchema).parse(data);
}

export async function listarAvaliacoesObra(obraId: number): Promise<ObraAvaliacaoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/biblioteca/obras/${obraId}/avaliacoes`);
  return z.array(obraAvaliacaoSchema).parse(data);
}

export async function avaliarObra(obraId: number, entrada: AvaliarObraEntrada): Promise<ObraAvaliacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/biblioteca/obras/${obraId}/avaliacoes`, entrada);
  return obraAvaliacaoSchema.parse(data);
}

export async function obterRegrasBiblioteca(): Promise<RegrasBibliotecaDto> {
  const { data } = await clienteHttp.get<unknown>('/biblioteca/regras');
  return regrasBibliotecaSchema.parse(data);
}

export async function atualizarRegrasBiblioteca(entrada: RegrasBibliotecaDto): Promise<RegrasBibliotecaDto> {
  const { data } = await clienteHttp.put<unknown>('/biblioteca/regras', entrada);
  return regrasBibliotecaSchema.parse(data);
}

export async function listarEmprestimos(
  query: Partial<ListarEmprestimosQuery> = {},
): Promise<{ itens: EmprestimoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/biblioteca/emprestimos', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(emprestimoSchema).parse(data);
}

export async function criarEmprestimo(entrada: CriarEmprestimoEntrada): Promise<EmprestimoDto> {
  const { data } = await clienteHttp.post<unknown>('/biblioteca/emprestimos', entrada);
  return emprestimoSchema.parse(data);
}

export async function renovarEmprestimo(id: number): Promise<EmprestimoDto> {
  const { data } = await clienteHttp.post<unknown>(`/biblioteca/emprestimos/${id}/renovar`);
  return emprestimoSchema.parse(data);
}

export async function devolverEmprestimo(id: number): Promise<EmprestimoDto> {
  const { data } = await clienteHttp.post<unknown>(`/biblioteca/emprestimos/${id}/devolver`);
  return emprestimoSchema.parse(data);
}
