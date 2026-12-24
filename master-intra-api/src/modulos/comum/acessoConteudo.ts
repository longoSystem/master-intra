import { AcaoPermissao, MODULO_DO_CONTEUDO, StatusPublicacao, TipoConteudo, type Id } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Relogio } from '../../compartilhado/ports/index.js';
import type {
  FontePerfilVisibilidade,
  PerfilVisibilidade,
  ServicoVisibilidade,
} from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ConteudoAcesso, FonteConteudos } from './ports.js';

export interface ConteudoAutorizado extends ConteudoAcesso {
  /** Ator gerencia o módulo do conteúdo. */
  gerencia: boolean;
}

/** Tipos de conteúdo pesquisáveis/listáveis (comentários são acessados via conteúdo pai). */
export const TIPOS_CONTEUDO: readonly TipoConteudo[] = Object.values(TipoConteudo).filter((t) => t !== TipoConteudo.COMENTARIO);

/** Conteúdo publicado e vigente em `agora`. */
export function publicadoEm(conteudo: ConteudoAcesso, agora: Date): boolean {
  return (
    conteudo.status === StatusPublicacao.PUBLICADO &&
    conteudo.arquivadoEm === null &&
    conteudo.publicadoEm !== null &&
    conteudo.publicadoEm.getTime() <= agora.getTime() &&
    (conteudo.expiraEm === null || conteudo.expiraEm.getTime() > agora.getTime())
  );
}

/**
 * Controle de acesso a conteúdos (CA-04): quem não pode ver recebe 404, nunca 403,
 * para não revelar a existência do recurso privado.
 */
export class ControleAcessoConteudo {
  constructor(
    private readonly fonte: FonteConteudos,
    private readonly perfis: FontePerfilVisibilidade,
    private readonly visibilidade: ServicoVisibilidade,
    private readonly verificador: VerificadorModulo,
    private readonly relogio: Relogio,
  ) {}

  gerencia(ator: UsuarioAutenticado, tipo: TipoConteudo): boolean {
    return this.verificador.podeNoModulo(ator, MODULO_DO_CONTEUDO[tipo], AcaoPermissao.GERENCIAR);
  }

  visualizaModulo(ator: UsuarioAutenticado, tipo: TipoConteudo): boolean {
    return this.verificador.podeNoModulo(ator, MODULO_DO_CONTEUDO[tipo], AcaoPermissao.VISUALIZAR);
  }

  /** Decisão pura (sem I/O) dado o perfil já carregado. */
  podeVer(ator: UsuarioAutenticado, perfil: PerfilVisibilidade | null, conteudo: ConteudoAcesso): boolean {
    if (this.gerencia(ator, conteudo.tipo)) return true;
    if (!this.visualizaModulo(ator, conteudo.tipo)) return false;
    if (conteudo.autorId === ator.usuarioId) return true;
    if (perfil === null || !publicadoEm(conteudo, this.relogio.agora())) return false;
    return this.visibilidade.visivel(conteudo.regra, perfil);
  }

  /** Carrega o conteúdo e exige visibilidade; 404 caso contrário. */
  async exigirVisivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ConteudoAutorizado> {
    const conteudo = await this.fonte.buscarConteudo(ctx, id);
    if (!conteudo) throw new ErroNaoEncontrado('Conteúdo não encontrado.');
    const perfil = await this.perfis.perfil(ctx, ator.usuarioId);
    if (!this.podeVer(ator, perfil, conteudo)) throw new ErroNaoEncontrado('Conteúdo não encontrado.');
    return { ...conteudo, gerencia: this.gerencia(ator, conteudo.tipo) };
  }

  /** Exige visibilidade e, além disso, ser autor ou gestor do módulo (403). */
  async exigirAutorOuGestor(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ConteudoAutorizado> {
    const conteudo = await this.exigirVisivel(ctx, ator, id);
    if (!conteudo.gerencia && conteudo.autorId !== ator.usuarioId) throw new ErroProibido();
    return conteudo;
  }

  /** Destinatários (entre `candidatos`) que enxergam o conteúdo publicado; autor sempre enxerga. */
  async destinatariosQueVeem(ctx: ContextoTransacao, conteudo: ConteudoAcesso, candidatos: readonly Id[]): Promise<Id[]> {
    const unicos = [...new Set(candidatos)];
    if (unicos.length === 0) return [];
    const perfis = await this.perfis.perfis(ctx, unicos);
    const publicado = publicadoEm(conteudo, this.relogio.agora());
    return perfis
      .filter((p) => p.usuarioId === conteudo.autorId || (publicado && this.visibilidade.visivel(conteudo.regra, p)))
      .map((p) => p.usuarioId);
  }
}
