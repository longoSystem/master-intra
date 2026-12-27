import { AcaoPermissao, type Id, type ModuloCodigo, type ReferenciaDto, type RegraVisibilidade, type TipoConteudo } from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ArmazenamentoArquivos, ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { destinatariosVisiveis, type FontePerfilVisibilidade, type PerfilVisibilidade, type ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { exigirImagem, leitorPode, lerImagem, type ConteudoRegistro, type DadosConteudo, type RepositorioConteudos } from './conteudos.js';
import type { RepositorioComum } from './ports.js';
import type { ArquivoParaDownload } from './servicoAnexos.js';

export interface DependenciasPublicavel {
  uow: UnidadeTrabalho;
  conteudos: RepositorioConteudos;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** Campos de `conteudos` presentes em toda listagem; `id` é o id público (o do conteúdo). */
export interface ResumoPublicavel {
  id: Id;
  titulo: string;
  autor: ReferenciaDto;
  categoria: ReferenciaDto | null;
  imagemChave: string | null;
  publicadoEm: Date | null;
}

export interface AcessoPublicavel {
  conteudo: ConteudoRegistro;
  gestor: boolean;
  autor: boolean;
  /** Gestor do módulo ou autor. */
  edita: boolean;
}

export interface ConteudoSimples {
  titulo: string;
  resumo?: string | null;
  corpoHtml: string | null;
  categoriaId?: Id | null;
  publicadoEm: Date;
  imagemChave?: string | null | undefined;
  regra: RegraVisibilidade;
}

export function dadosPublicados(c: ConteudoSimples): DadosConteudo {
  return {
    titulo: c.titulo,
    resumo: c.resumo ?? null,
    corpoHtml: c.corpoHtml,
    categoriaId: c.categoriaId ?? null,
    status: 'PUBLICADO',
    publicadoEm: c.publicadoEm,
    expiraEm: null,
    destaque: false,
    ...(c.imagemChave === undefined ? {} : { imagemChave: c.imagemChave }),
    regra: c.regra,
  };
}

/** Acesso, autoria, capa e notificação comuns aos conteúdos publicáveis da Fase 2 (EVE, GAL, IDE). */
export abstract class ServicoPublicavel<D extends DependenciasPublicavel> {
  constructor(
    protected readonly d: D,
    private readonly modulo: ModuloCodigo,
    private readonly entidade: string,
  ) {}

  protected executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  protected auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id, entidade = this.entidade): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  protected pode(ator: UsuarioAutenticado, acao: AcaoPermissao): boolean {
    return this.d.verificador.podeNoModulo(ator, this.modulo, acao);
  }

  protected exigirAcao(ator: UsuarioAutenticado, acao: AcaoPermissao): void {
    if (!this.pode(ator, acao)) throw new ErroProibido();
  }

  /** Filtro de listagem: `null` para o gestor do módulo (vê tudo). */
  protected async leitor(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<PerfilVisibilidade | null> {
    return this.pode(ator, AcaoPermissao.GERENCIAR) ? null : this.perfil(ctx, ator);
  }

  protected async perfil(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<PerfilVisibilidade> {
    const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
    if (!perfil) throw new ErroProibido();
    return perfil;
  }

  /** Gestor, autor ou leitor com visibilidade; senão 404 (CA-04). */
  protected async acessar(ctx: ContextoTransacao, ator: UsuarioAutenticado, tipo: TipoConteudo, id: Id): Promise<AcessoPublicavel> {
    const conteudo = await this.d.conteudos.buscar(ctx, tipo, id);
    if (!conteudo) throw new ErroNaoEncontrado();
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const autor = conteudo.autorId === ator.usuarioId;
    if (!gestor && !autor) {
      const visivel =
        this.pode(ator, AcaoPermissao.VISUALIZAR) && leitorPode(conteudo, await this.d.perfis.perfil(ctx, ator.usuarioId), this.d.visibilidade, this.d.relogio.agora(), false);
      if (!visivel) throw new ErroNaoEncontrado();
    }
    return { conteudo, gestor, autor, edita: gestor || autor };
  }

  protected async acessarEdicao(ctx: ContextoTransacao, ator: UsuarioAutenticado, tipo: TipoConteudo, id: Id): Promise<AcessoPublicavel> {
    const acesso = await this.acessar(ctx, ator, tipo, id);
    if (!acesso.edita) throw new ErroProibido();
    return acesso;
  }

  /** Pertence ao público do conteúdo: gestor de fora administra, mas não participa. */
  protected async noPublico(ctx: ContextoTransacao, ator: UsuarioAutenticado, conteudo: ConteudoRegistro): Promise<boolean> {
    return leitorPode(conteudo, await this.d.perfis.perfil(ctx, ator.usuarioId), this.d.visibilidade, this.d.relogio.agora(), false);
  }

  /** `undefined` mantém a capa, `null` remove; devolve a chave a gravar no conteúdo. */
  protected async chaveCapa(ctx: ContextoTransacao, ator: UsuarioAutenticado, anexoId: Id | null | undefined): Promise<string | null | undefined> {
    if (anexoId === undefined || anexoId === null) return anexoId;
    return (await exigirImagem(this.d.anexos, ctx, ator, anexoId, 'capa_anexo_id')).chave;
  }

  protected async vincularCapa(ctx: ContextoTransacao, ator: UsuarioAutenticado, anexoId: Id | null | undefined, tipo: TipoConteudo, id: Id): Promise<void> {
    if (!anexoId) return;
    if (!(await this.d.conteudos.vincularAnexo(ctx, anexoId, tipo, id, ator.usuarioId)))
      throw new ErroValidacao(undefined, { capa_anexo_id: ['Imagem inválida ou indisponível'] });
  }

  protected capaDe(ator: UsuarioAutenticado, tipo: TipoConteudo, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { conteudo } = await this.acessar(ctx, ator, tipo, id);
      const anexo = conteudo.imagemChave === null ? null : await this.d.conteudos.anexoPorChave(ctx, conteudo.imagemChave);
      return lerImagem(anexo, this.d.armazenamento);
    });
  }

  /** Notifica quem enxerga o conteúdo (RN-GER-02); o notificador nunca avisa o autor. */
  protected async notificarPublico(ctx: ContextoTransacao, autorId: Id, tipo: string, titulo: string, link: string, regra: RegraVisibilidade): Promise<void> {
    const destinatarios = destinatariosVisiveis(this.d.visibilidade, regra, await this.d.perfis.perfis(ctx));
    await this.d.notificador.notificar(ctx, { modulo: this.modulo, tipo, titulo, link, autorId, destinatarios });
  }

  protected async notificarPessoas(ctx: ContextoTransacao, autorId: Id | null, destinatarios: readonly Id[], tipo: string, titulo: string, link: string, texto?: string): Promise<void> {
    if (destinatarios.length === 0) return;
    await this.d.notificador.notificar(ctx, { modulo: this.modulo, tipo, titulo, link, autorId, destinatarios, ...(texto === undefined ? {} : { texto }) });
  }
}
