import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ChaveParametro,
  DecisaoModeracao,
  ModeracaoPublicacao,
  ModuloCodigo,
  type CriarPublicacaoEntrada,
  type DenunciarPublicacaoEntrada,
  type EditarPublicacaoEntrada,
  type FeedDto,
  type FeedQuery,
  type FixarPublicacaoEntrada,
  type Id,
  type ModerarPublicacaoEntrada,
  type PaginacaoEntrada,
  type PublicacaoDenunciadaDto,
  type PublicacaoDto,
  type ResultadoDenunciaDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroServicoIndisponivel, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import { lerParametro, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { FontePerfilVisibilidade, PerfilVisibilidade, ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { CriadorEnquetes, CursorFeed, NovaPublicacao, PublicacaoRegistro, RepositorioSocial } from './ports.js';

const ENTIDADE = 'publicacoes_sociais';
/** RN-SOC-01: limite padrão de denúncias para ocultar automaticamente. */
export const LIMITE_DENUNCIAS_PADRAO = 5;
const moderacaoSocialSchema = z.object({ limite_denuncias: z.number().int().min(1).max(100) });

/** Port padrão até a Wave 07 entregar enquetes (RF-ENQ-08). */
export const enquetesIndisponiveis: CriadorEnquetes = {
  criarParaPublicacao: () => Promise.reject(new ErroServicoIndisponivel('Enquetes em publicações ainda não estão disponíveis.')),
};

export function codificarCursor(c: CursorFeed): string {
  return Buffer.from(`${c.publicadoEm.toISOString()}|${c.id}`, 'utf8').toString('base64url');
}

export function decodificarCursor(valor: string): CursorFeed {
  const [iso, id] = Buffer.from(valor, 'base64url').toString('utf8').split('|');
  const data = new Date(iso ?? '');
  const numero = Number(id);
  if (Number.isNaN(data.getTime()) || !Number.isInteger(numero) || numero <= 0) throw new ErroValidacao(undefined, { cursor: ['Cursor inválido'] });
  return { publicadoEm: data, id: numero };
}

export interface DependenciasServicoSocial {
  uow: UnidadeTrabalho;
  repo: RepositorioSocial;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  parametros: RepositorioParametros;
  enquetes: CriadorEnquetes;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** Linha do Tempo (RF-SOC-01..12, RN-SOC-01..03). Comentários/reações: `/comum`. */
export class ServicoSocial {
  constructor(private readonly d: DependenciasServicoSocial) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private moderador(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.SOC, AcaoPermissao.GERENCIAR);
  }

  private async perfil(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<PerfilVisibilidade> {
    const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
    if (!perfil) throw new ErroNaoEncontrado('Publicação não encontrada.');
    return perfil;
  }

  /** Mesma regra do feed: invisível, agendada (de outro), removida ou oculta (para comuns) → 404. */
  private async visivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<PublicacaoRegistro> {
    const p = await this.d.repo.buscar(ctx, id);
    const agora = this.d.relogio.agora().getTime();
    const autor = p?.autor.id === ator.usuarioId;
    const ok =
      p !== null &&
      p.moderacao !== ModeracaoPublicacao.REMOVIDA &&
      (p.moderacao === ModeracaoPublicacao.VISIVEL || autor || this.moderador(ator)) &&
      (p.publicadoEm.getTime() <= agora || autor) &&
      this.d.visibilidade.visivel(p.regra, await this.perfil(ctx, ator), { autorId: p.autor.id });
    if (!ok || p === null) throw new ErroNaoEncontrado('Publicação não encontrada.');
    return p;
  }

  dto(p: PublicacaoRegistro, ator: UsuarioAutenticado): PublicacaoDto {
    return {
      id: p.id,
      autor: p.autor,
      alvo: p.alvo,
      texto: p.texto,
      midias: p.midias.map((anexo_id) => ({ anexo_id })),
      mencoes: p.mencoes,
      regra: p.regra,
      publicado_em: p.publicadoEm.toISOString(),
      agendada: p.publicadoEm.getTime() > this.d.relogio.agora().getTime(),
      editado_em: p.editadoEm?.toISOString() ?? null,
      fixada_ate: p.fixadoAte?.toISOString() ?? null,
      origem_automatica: p.origemAutomatica,
      moderacao: p.moderacao,
      enquete_id: null,
      pode_editar: p.autor.id === ator.usuarioId && p.origemAutomatica === null,
    };
  }

  private async validarPessoas(ctx: ContextoTransacao, ids: readonly Id[], campo: string): Promise<Id[]> {
    const unicos = [...new Set(ids)];
    if (unicos.length === 0) return [];
    const ativos = new Set(await this.d.repo.ativos(ctx, unicos));
    if (unicos.some((id) => !ativos.has(id))) throw new ErroValidacao(undefined, { [campo]: ['Colaborador não encontrado ou inativo'] });
    return unicos;
  }

  private async notificarCriacao(ctx: ContextoTransacao, autorId: Id, id: Id, alvoId: Id | null, mencoes: readonly Id[]): Promise<void> {
    const link = `/linha-do-tempo/${id}`;
    if (mencoes.length > 0)
      await this.d.notificador.notificar(ctx, { modulo: ModuloCodigo.SOC, tipo: 'social.mencao', titulo: 'Você foi mencionado em uma publicação', link, autorId, destinatarios: [...mencoes] });
    if (alvoId !== null && !mencoes.includes(alvoId))
      await this.d.notificador.notificar(ctx, { modulo: ModuloCodigo.SOC, tipo: 'social.mural', titulo: 'Nova publicação na sua linha do tempo', link, autorId, destinatarios: [alvoId] });
  }

  /** RF-SOC-01/02/03/08. */
  criar(ator: UsuarioAutenticado, entrada: CriarPublicacaoEntrada, meta: MetadadosRequisicao): Promise<PublicacaoDto> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const publicadoEm = entrada.publicado_em ? new Date(entrada.publicado_em) : agora;
      if (publicadoEm.getTime() < agora.getTime() - 60_000) throw new ErroValidacao(undefined, { publicado_em: ['O agendamento deve ser futuro'] });
      const alvoId = entrada.alvo_usuario_id ?? null;
      if (alvoId !== null && alvoId !== ator.usuarioId) await this.validarPessoas(ctx, [alvoId], 'alvo_usuario_id');
      const mencoes = await this.validarPessoas(ctx, entrada.mencoes, 'mencoes');
      const id = await this.d.repo.criar(ctx, {
        autorId: ator.usuarioId,
        alvoId: alvoId === ator.usuarioId ? null : alvoId,
        texto: entrada.texto,
        mencoes,
        regra: entrada.regra,
        publicadoEm,
      });
      for (const anexoId of [...new Set(entrada.midia_anexo_ids)])
        if (!(await this.d.repo.vincularMidia(ctx, anexoId, id, ator.usuarioId)))
          throw new ErroValidacao(undefined, { midia_anexo_ids: ['Mídia inválida ou indisponível'] });
      if (entrada.enquete) await this.d.enquetes.criarParaPublicacao(ctx, ator, id, { pergunta: entrada.enquete.pergunta, opcoes: entrada.enquete.opcoes, regra: entrada.regra, publicadoEm });
      if (publicadoEm.getTime() <= agora.getTime()) await this.notificarCriacao(ctx, ator.usuarioId, id, alvoId === ator.usuarioId ? null : alvoId, mencoes);
      await this.auditar(ctx, meta, 'social.publicar', id);
      const criada = await this.d.repo.buscar(ctx, id);
      if (!criada) throw new ErroNaoEncontrado();
      return this.dto(criada, ator);
    });
  }

  /**
   * Cards automáticos (RF-SOC-06/07, RF-ANI-06): idempotentes por `chaveAutomatica`.
   * Executa no contexto (transação) de quem chama — ex.: job diário de aniversariantes.
   */
  async publicarAutomatica(ctx: ContextoTransacao, dados: NovaPublicacao & { chaveAutomatica: string }): Promise<Id | null> {
    if (await this.d.repo.existeChaveAutomatica(ctx, dados.chaveAutomatica)) return null;
    return this.d.repo.criar(ctx, dados);
  }

  /** Publicação simples em contexto existente (mensagem de parabéns — RF-ANI-03). */
  async publicarNoContexto(ctx: ContextoTransacao, dados: NovaPublicacao): Promise<Id> {
    const id = await this.d.repo.criar(ctx, dados);
    await this.notificarCriacao(ctx, dados.autorId, id, dados.alvoId, dados.mencoes);
    return id;
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<PublicacaoDto> {
    return this.executar(ator, async (ctx) => this.dto(await this.visivel(ctx, ator, id), ator));
  }

  /** RF-SOC-04/08/12: fixadas vigentes na 1ª página + cronológico por cursor. */
  feed(ator: UsuarioAutenticado, query: FeedQuery): Promise<FeedDto> {
    return this.executar(ator, async (ctx) => {
      const base = { perfil: await this.perfil(ctx, ator), agora: this.d.relogio.agora(), moderador: this.moderador(ator), usuarioId: query.usuario_id };
      const cursor = query.cursor ? decodificarCursor(query.cursor) : undefined;
      const fixadas = cursor ? [] : await this.d.repo.feed(ctx, { ...base, fixadas: true, limite: 10 });
      const lista = await this.d.repo.feed(ctx, { ...base, fixadas: false, cursor, limite: query.limite + 1 });
      const itens = lista.slice(0, query.limite);
      const ultimo = itens[itens.length - 1];
      return {
        fixadas: fixadas.map((p) => this.dto(p, ator)),
        itens: itens.map((p) => this.dto(p, ator)),
        proximo_cursor: lista.length > query.limite && ultimo ? codificarCursor({ publicadoEm: ultimo.publicadoEm, id: ultimo.id }) : null,
      };
    });
  }

  /** Atividade recente para a Página Inicial (RF-INI-09) — já filtrada por visibilidade. */
  recentes(ator: UsuarioAutenticado, limite: number): Promise<PublicacaoRegistro[]> {
    return this.executar(ator, async (ctx) =>
      this.d.repo.feed(ctx, { perfil: await this.perfil(ctx, ator), agora: this.d.relogio.agora(), moderador: false, fixadas: false, limite }),
    );
  }

  /** RF-SOC-09, RN-SOC-03: só o autor edita; cards automáticos não são editáveis. */
  editar(ator: UsuarioAutenticado, id: Id, entrada: EditarPublicacaoEntrada, meta: MetadadosRequisicao): Promise<PublicacaoDto> {
    return this.executar(ator, async (ctx) => {
      const p = await this.visivel(ctx, ator, id);
      if (p.autor.id !== ator.usuarioId) throw new ErroProibido('Somente o autor pode editar a publicação.');
      if (p.origemAutomatica !== null) throw new ErroValidacao('Publicações automáticas não podem ser editadas.');
      const mencoes = await this.validarPessoas(ctx, entrada.mencoes, 'mencoes');
      await this.d.repo.editar(ctx, id, entrada.texto, mencoes, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'social.editar', id);
      const atual = await this.d.repo.buscar(ctx, id);
      if (!atual) throw new ErroNaoEncontrado();
      return this.dto(atual, ator);
    });
  }

  /** Autor ou moderador. */
  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const p = await this.visivel(ctx, ator, id);
      if (p.autor.id !== ator.usuarioId && !this.moderador(ator)) throw new ErroProibido('Somente o autor ou a moderação podem excluir.');
      await this.d.repo.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'social.excluir', id);
    });
  }

  /** RF-SOC-10, RN-SOC-01: ao atingir o limite configurado (padrão 5) a publicação fica oculta. */
  denunciar(ator: UsuarioAutenticado, id: Id, entrada: DenunciarPublicacaoEntrada, meta: MetadadosRequisicao): Promise<ResultadoDenunciaDto> {
    return this.executar(ator, async (ctx) => {
      const p = await this.visivel(ctx, ator, id);
      if (p.autor.id === ator.usuarioId) throw new ErroValidacao('Não é possível denunciar a própria publicação.');
      if (!(await this.d.repo.denunciar(ctx, id, ator.usuarioId, entrada.motivo, this.d.relogio.agora())))
        throw new ErroConflito('Você já denunciou esta publicação.');
      const config = await lerParametro(this.d.parametros, ctx, ChaveParametro.MODERACAO_SOCIAL, moderacaoSocialSchema, { limite_denuncias: LIMITE_DENUNCIAS_PADRAO });
      const total = await this.d.repo.contarDenuncias(ctx, id);
      let oculta = p.moderacao === ModeracaoPublicacao.OCULTA;
      if (!oculta && total >= config.limite_denuncias) {
        await this.d.repo.definirModeracao(ctx, id, ModeracaoPublicacao.OCULTA, null);
        oculta = true;
      }
      await this.auditar(ctx, meta, 'social.denunciar', id);
      return { denuncias: total, oculta };
    });
  }

  denunciadas(ator: UsuarioAutenticado, query: PaginacaoEntrada): Promise<ResultadoPaginado<PublicacaoDenunciadaDto>> {
    return this.executar(ator, async (ctx) => {
      const pagina = await this.d.repo.denunciadas(ctx, query.pagina, query.por_pagina);
      return {
        itens: pagina.itens.map((i) => ({ publicacao: this.dto(i.publicacao, ator), denuncias_total: i.total, motivos: i.motivos })),
        paginacao: calcularPaginacaoMeta(query, pagina.total),
      };
    });
  }

  /** RF-SOC-11, RN-SOC-02: remoção avisa o autor com o motivo. */
  moderar(ator: UsuarioAutenticado, id: Id, entrada: ModerarPublicacaoEntrada, meta: MetadadosRequisicao): Promise<PublicacaoDto> {
    return this.executar(ator, async (ctx) => {
      const p = await this.d.repo.buscar(ctx, id);
      if (!p || p.moderacao === ModeracaoPublicacao.REMOVIDA) throw new ErroNaoEncontrado('Publicação não encontrada.');
      const agora = this.d.relogio.agora();
      if (entrada.decisao === DecisaoModeracao.REMOVER) {
        await this.d.repo.definirModeracao(ctx, id, ModeracaoPublicacao.REMOVIDA, entrada.motivo);
        await this.d.notificador.notificar(ctx, {
          modulo: ModuloCodigo.SOC,
          tipo: 'social.removida',
          titulo: 'Sua publicação foi removida pela moderação',
          texto: `Motivo: ${entrada.motivo}`,
          autorId: ator.usuarioId,
          destinatarios: [p.autor.id],
        });
      } else {
        await this.d.repo.definirModeracao(ctx, id, ModeracaoPublicacao.VISIVEL, null);
      }
      await this.d.repo.marcarDenunciasAnalisadas(ctx, id, agora);
      await this.auditar(ctx, meta, entrada.decisao === DecisaoModeracao.REMOVER ? 'social.moderar.remover' : 'social.moderar.manter', id);
      const atual = await this.d.repo.buscar(ctx, id);
      if (!atual) throw new ErroNaoEncontrado();
      return this.dto(atual, ator);
    });
  }

  /** RF-SOC-12: fixar até uma data futura; `null` desafixa. */
  fixar(ator: UsuarioAutenticado, id: Id, entrada: FixarPublicacaoEntrada | null, meta: MetadadosRequisicao): Promise<PublicacaoDto> {
    return this.executar(ator, async (ctx) => {
      const p = await this.visivel(ctx, ator, id);
      const ate = entrada ? new Date(entrada.ate) : null;
      if (ate && ate.getTime() <= this.d.relogio.agora().getTime()) throw new ErroValidacao(undefined, { ate: ['A data deve ser futura'] });
      await this.d.repo.fixar(ctx, p.id, ate);
      await this.auditar(ctx, meta, ate ? 'social.fixar' : 'social.desafixar', id);
      const atual = await this.d.repo.buscar(ctx, id);
      if (!atual) throw new ErroNaoEncontrado();
      return this.dto(atual, ator);
    });
  }
}
