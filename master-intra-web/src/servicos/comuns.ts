import {
  anexoSchema,
  cargoSchema,
  departamentoSchema,
  respostaPaginadaSchema,
  resultadoBuscaSchema,
  segmentoSchema,
  unidadeSchema,
  type AnexoDto,
  type CriterioVisibilidade,
  type ModuloCodigo,
  type PaginacaoMeta,
  type ResultadoBuscaDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

/** RF-INI-05: busca global, filtrada por visibilidade no backend. */
export async function buscarGlobal(
  q: string,
  pagina = 1,
  modulo?: ModuloCodigo,
): Promise<{ itens: ResultadoBuscaDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, string | number> = { q, pagina, por_pagina: 20 };
  if (modulo) params['modulo'] = modulo;
  const { data } = await clienteHttp.get<unknown>('/busca', { params });
  return respostaPaginadaSchema(resultadoBuscaSchema).parse(data);
}

/** Upload multipart (campo `file`); antivírus e MIME real verificados na API. */
export async function enviarAnexo(arquivo: File): Promise<AnexoDto> {
  const corpo = new FormData();
  corpo.append('file', arquivo, arquivo.name);
  const { data } = await clienteHttp.post<unknown>('/anexos', corpo, { timeout: 120_000 });
  return anexoSchema.parse(data);
}

export interface OpcaoCriterio {
  readonly id: number;
  readonly nome: string;
}

const CAMINHO_CRITERIO: Readonly<Record<CriterioVisibilidade, string>> = {
  UNIDADE: '/estrutura/unidades',
  DEPARTAMENTO: '/estrutura/departamentos',
  CARGO: '/estrutura/cargos',
  SEGMENTO: '/estrutura/segmentos',
};

/** Opções do seletor de visibilidade (RF-GER-02). */
export async function listarOpcoesCriterio(criterio: CriterioVisibilidade): Promise<OpcaoCriterio[]> {
  const { data } = await clienteHttp.get<unknown>(CAMINHO_CRITERIO[criterio], { params: { pagina: 1, por_pagina: 100 } });
  const esquemas = {
    UNIDADE: respostaPaginadaSchema(unidadeSchema),
    DEPARTAMENTO: respostaPaginadaSchema(departamentoSchema),
    CARGO: respostaPaginadaSchema(cargoSchema),
    SEGMENTO: respostaPaginadaSchema(segmentoSchema),
  } as const;
  return esquemas[criterio].parse(data).itens.map((item) => ({ id: item.id, nome: item.nome }));
}
