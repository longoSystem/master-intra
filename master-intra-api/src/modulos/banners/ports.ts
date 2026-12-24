import type { Id, PaginacaoEntrada } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface BannerRegistro {
  id: Id;
  titulo: string;
  categoriaId: Id | null;
  imagemChave: string;
  link: string | null;
  ordem: number;
  inicioEm: Date | null;
  fimEm: Date | null;
  exibirNoLogin: boolean;
  ativo: boolean;
}

export type DadosBanner = Omit<BannerRegistro, 'id'>;

export type ColunaOrdenacaoBanner = 'ordem' | 'titulo' | 'inicio_em';

export interface FiltroBanners extends PaginacaoEntrada {
  busca?: string | undefined;
  categoriaId?: Id | undefined;
  /** Somente ativos dentro do período em `vigentesEm` (RN-CAN-02). */
  vigentesEm?: Date | undefined;
  somenteLogin?: boolean | undefined;
  ordenarPor: ColunaOrdenacaoBanner;
  direcao: Direcao;
}

/** Banners do carrossel (RF-CAN-01). */
export interface RepositorioBanners {
  criar(ctx: ContextoTransacao, dados: DadosBanner): Promise<BannerRegistro>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosBanner): Promise<BannerRegistro>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<BannerRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroBanners): Promise<PaginaRegistros<BannerRegistro>>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  categoriaValida(ctx: ContextoTransacao, id: Id): Promise<boolean>;
}
