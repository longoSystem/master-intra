import type { Id, SecaoInstitucional, UnidadeInstitucionalDto } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';

export interface DadosEmpresaRegistro {
  id: Id;
  razaoSocial: string;
  nomeFantasia: string | null;
  cnpj: string | null;
  ramoAtividade: string | null;
  dataFundacao: Date | null;
  endereco: string | null;
  siteUrl: string | null;
  capaChave: string | null;
  logotipoChave: string | null;
  atualizadoEm: Date;
}

export type NovosDadosEmpresa = Omit<DadosEmpresaRegistro, 'id' | 'atualizadoEm' | 'capaChave' | 'logotipoChave'> & {
  /** `undefined` mantém a imagem atual. */
  capaChave?: string;
  logotipoChave?: string;
};

export interface PosicaoPagina {
  secao: SecaoInstitucional;
  ordem: number;
}

/** Institucional (RF-INS): dados da empresa, páginas por seção e unidades do cadastro único. */
export interface RepositorioInstitucional {
  dados(ctx: ContextoTransacao): Promise<DadosEmpresaRegistro | null>;
  salvarDados(ctx: ContextoTransacao, dados: NovosDadosEmpresa): Promise<DadosEmpresaRegistro>;
  salvarPosicao(ctx: ContextoTransacao, conteudoId: Id, posicao: PosicaoPagina): Promise<void>;
  posicoes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, PosicaoPagina>>;
  /** RN-INS-01: reutiliza `unidades` (não excluídas). */
  unidades(ctx: ContextoTransacao): Promise<UnidadeInstitucionalDto[]>;
}
