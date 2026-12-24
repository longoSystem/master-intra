import {
  colaboradorPainelSchema,
  contatoExternoSalvoSchema,
  contatoExternoSchema,
  listaColaboradoresSchema,
  respostaPaginadaSchema,
  resultadoImportacaoContatosSchema,
  type ColaboradorPainelDto,
  type ContatoExternoDto,
  type ContatoExternoSalvoDto,
  type EscopoContatos,
  type FormatoExportacao,
  type ListaColaboradoresDto,
  type ResultadoImportacaoContatosDto,
  type SalvarContatoExternoEntrada,
  type TipoContatoExterno,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

export interface FiltroColaboradores {
  readonly pagina: number;
  readonly escopo: EscopoContatos;
  readonly letra?: string | null;
  readonly palavraChave?: string;
  readonly nome?: string;
  readonly email?: string;
  readonly cargoId?: number | null;
  readonly departamentoId?: number | null;
  readonly unidadeId?: number | null;
}

/** RF-CTT-01..04: guia de colaboradores com letras disponíveis. */
export async function listarColaboradores(f: FiltroColaboradores): Promise<ListaColaboradoresDto> {
  const params: Record<string, string | number> = { pagina: f.pagina, por_pagina: 20, escopo: f.escopo };
  if (f.letra) params['letra'] = f.letra;
  if (f.palavraChave?.trim()) params['palavra_chave'] = f.palavraChave.trim();
  if (f.nome?.trim()) params['nome'] = f.nome.trim();
  if (f.email?.trim()) params['email'] = f.email.trim();
  if (f.cargoId) params['cargo_id'] = f.cargoId;
  if (f.departamentoId) params['departamento_id'] = f.departamentoId;
  if (f.unidadeId) params['unidade_id'] = f.unidadeId;
  const { data } = await clienteHttp.get<unknown>('/contatos/colaboradores', { params });
  return listaColaboradoresSchema.parse(data);
}

/** RF-CTT-05: resumo do painel lateral. */
export async function buscarColaborador(id: number): Promise<ColaboradorPainelDto> {
  const { data } = await clienteHttp.get<unknown>(`/contatos/colaboradores/${id}`);
  return colaboradorPainelSchema.parse(data);
}

export interface FiltroExternos {
  readonly pagina: number;
  readonly tipo?: TipoContatoExterno | null;
  readonly letra?: string | null;
  readonly busca?: string;
  readonly porPagina?: number;
}

/** RF-CTT-06: agenda da empresa. */
export async function listarContatosExternos(f: FiltroExternos): Promise<Pagina<ContatoExternoDto>> {
  const params: Record<string, string | number> = { pagina: f.pagina, por_pagina: f.porPagina ?? 20 };
  if (f.tipo) params['tipo'] = f.tipo;
  if (f.letra) params['letra'] = f.letra;
  if (f.busca?.trim()) params['busca'] = f.busca.trim();
  const { data } = await clienteHttp.get<unknown>('/contatos/externos', { params });
  return respostaPaginadaSchema(contatoExternoSchema).parse(data);
}

export async function buscarContatoExterno(id: number): Promise<ContatoExternoDto> {
  const { data } = await clienteHttp.get<unknown>(`/contatos/externos/${id}`);
  return contatoExternoSchema.parse(data);
}

/** RF-CTT-07/08: a resposta traz `duplicados` (RN-CTT-02). */
export async function salvarContatoExterno(id: number | null, entrada: SalvarContatoExternoEntrada): Promise<ContatoExternoSalvoDto> {
  const { data } = id === null ? await clienteHttp.post<unknown>('/contatos/externos', entrada) : await clienteHttp.put<unknown>(`/contatos/externos/${id}`, entrada);
  return contatoExternoSalvoSchema.parse(data);
}

export async function excluirContatoExterno(id: number): Promise<void> {
  await clienteHttp.delete(`/contatos/externos/${id}`);
}

/** RF-CTT-09. */
export async function importarContatos(csv: string, importarDuplicados: boolean): Promise<ResultadoImportacaoContatosDto> {
  const { data } = await clienteHttp.post<unknown>('/contatos/externos/importar', { csv, importar_duplicados: importarDuplicados }, { timeout: 120_000 });
  return resultadoImportacaoContatosSchema.parse(data);
}

export async function exportarContatos(formato: FormatoExportacao, tipo?: TipoContatoExterno | null): Promise<Blob> {
  const params: Record<string, string> = { formato };
  if (tipo) params['tipo'] = tipo;
  const { data } = await clienteHttp.get<Blob>('/contatos/externos/exportar', { params, responseType: 'blob', timeout: 120_000 });
  return data;
}
