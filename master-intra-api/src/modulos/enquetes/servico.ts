import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  SituacaoEnquete,
  TipoConteudo,
  TipoEnquete,
  type EnqueteDetalheDto,
  type EnqueteResumoDto,
  type FormatoExportacao,
  type Id,
  type ListarEnquetesQuery,
  type PontuacaoQuizDto,
  type RankingQuizDto,
  type RegraVisibilidade,
  type ResultadoEnqueteDto,
  type SalvarEnqueteEntrada,
  type VotarEnqueteEntrada,
  type VotoRegistradoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import { destinatariosVisiveis, type FontePerfilVisibilidade, type ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ConteudoRegistro, DadosConteudo, RepositorioConteudos } from '../comum/conteudos.js';
import type { CriadorEnquetes } from '../social/ports.js';
import type { ColunaOrdenacaoEnquete, ConfiguracaoEnquete, EnqueteRegistro, PerguntaDados, RepositorioEnquetes } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoEnquete[] = ['inicio_em', 'fim_em', 'titulo', 'criado_em'];
const ENTIDADE = 'enquetes';
const TIPO = TipoConteudo.ENQUETE;
const NAO_ENCONTRADA = 'Enquete não encontrada.';
/** Validade padrão da enquete anexada a uma publicação da linha do tempo (RF-ENQ-08). */
const VALIDADE_ENQUETE_PUBLICACAO_MS = 7 * 24 * 3_600_000;
const pct = (parte: number, total: number): number => (total === 0 ? 0 : Math.round((parte / total) * 1000) / 10);

export interface DependenciasServicoEnquetes {
  uow: UnidadeTrabalho;
  conteudos: RepositorioConteudos;
  repo: RepositorioEnquetes;
  perfis: FontePerfilVisibilidade;
  visibilidade: ServicoVisibilidade;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

interface AcessoEnquete {
  conteudo: ConteudoRegistro;
  enquete: EnqueteRegistro;
  gestor: boolean;
  autor: boolean;
}

export function situacaoEnquete(e: Pick<ConfiguracaoEnquete, 'inicioEm' | 'fimEm'>, agora: Date): SituacaoEnquete {
  if (e.inicioEm.getTime() > agora.getTime()) return SituacaoEnquete.AGENDADA;
  if (e.fimEm !== null && e.fimEm.getTime() <= agora.getTime()) return SituacaoEnquete.FECHADA;
  return SituacaoEnquete.ABERTA;
}

function dadosConteudo(titulo: string, descricao: string | null, inicio: Date, fim: Date | null, regra: RegraVisibilidade): DadosConteudo {
  return { titulo, resumo: descricao, corpoHtml: null, categoriaId: null, status: 'PUBLICADO', publicadoEm: inicio, expiraEm: fim, destaque: false, regra };
}

/** Assinatura estrutural (pergunta, alternativas, gabarito) usada para o bloqueio pós-voto. */
function estrutura(perguntas: readonly PerguntaDados[]): string {
  return JSON.stringify(perguntas.map((p) => [p.texto, p.opcoes.map((o) => [o.texto, o.correta])]));
}

/**
 * Enquetes e Quiz (RF-ENQ-01..11, RN-ENQ-01..04): um voto por usuário; anonimato, pergunta e
 * alternativas imutáveis após o primeiro voto; anônima nunca liga pessoa e voto (CA-05).
 */
export class ServicoEnquetes {
  constructor(private readonly d: DependenciasServicoEnquetes) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private pode(ator: UsuarioAutenticado, acao: AcaoPermissao): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.ENQ, acao);
  }

  /** Gestor, autor ou leitor com visibilidade de enquete já iniciada; senão 404. */
  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoEnquete> {
    const conteudo = await this.d.conteudos.buscar(ctx, TIPO, id);
    const enquete = conteudo ? await this.d.repo.buscar(ctx, id) : null;
    if (!conteudo || !enquete) throw new ErroNaoEncontrado(NAO_ENCONTRADA);
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const autor = conteudo.autorId === ator.usuarioId;
    if (!gestor && !autor) {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      const iniciada = situacaoEnquete(enquete, this.d.relogio.agora()) !== SituacaoEnquete.AGENDADA;
      if (!perfil || !iniciada || !this.d.visibilidade.visivel(conteudo.regra, perfil)) throw new ErroNaoEncontrado(NAO_ENCONTRADA);
    }
    return { conteudo, enquete, gestor, autor };
  }

  private async exigirAutorOuGestor(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoEnquete> {
    const a = await this.acesso(ctx, ator, id);
    if (!a.gestor && !a.autor) throw new ErroProibido();
    return a;
  }

  private resumo(c: ConteudoRegistro, e: EnqueteRegistro, total: number, participou: boolean): EnqueteResumoDto {
    return {
      id: c.id,
      titulo: c.titulo,
      tipo: e.tipo,
      situacao: situacaoEnquete(e, this.d.relogio.agora()),
      anonima: e.anonima,
      multipla_escolha: e.multiplaEscolha,
      inicio_em: e.inicioEm.toISOString(),
      fim_em: e.fimEm === null ? null : e.fimEm.toISOString(),
      autor: { id: c.autorId, nome: c.autorNome },
      total_participantes: total,
      ja_participou: participou,
      publicacao_id: e.publicacaoId,
    };
  }

  /** Quiz: gabarito só para gestor/autor, quem já respondeu ou após o encerramento. */
  private gabaritoVisivel(a: AcessoEnquete, participou: boolean): boolean {
    if (a.enquete.tipo !== TipoEnquete.QUIZ) return false;
    return a.gestor || a.autor || participou || situacaoEnquete(a.enquete, this.d.relogio.agora()) === SituacaoEnquete.FECHADA;
  }

  private entradaParaDados(entrada: SalvarEnqueteEntrada, agora: Date, inicioAtual?: Date): { config: Omit<ConfiguracaoEnquete, 'publicacaoId'>; perguntas: PerguntaDados[] } {
    const inicioEm = inicioAtual ?? (entrada.inicio_em ? new Date(entrada.inicio_em) : agora);
    const fimEm = entrada.fim_em ? new Date(entrada.fim_em) : null;
    if (fimEm && fimEm.getTime() <= Math.max(agora.getTime(), inicioEm.getTime()))
      throw new ErroValidacao(undefined, { fim_em: ['O fim deve ser futuro e posterior ao início'] });
    return {
      config: {
        tipo: entrada.tipo,
        anonima: entrada.anonima,
        multiplaEscolha: entrada.multipla_escolha,
        inicioEm,
        fimEm,
        resultadoVisivel: entrada.resultado_visivel,
      },
      perguntas: entrada.perguntas.map((p) => ({ texto: p.texto, opcoes: p.opcoes.map((o) => ({ texto: o.texto, correta: entrada.tipo === TipoEnquete.QUIZ && o.correta })) })),
    };
  }

  private async notificar(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, titulo: string, regra: RegraVisibilidade): Promise<void> {
    const perfis = await this.d.perfis.perfis(ctx);
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.ENQ,
      tipo: 'enquete.publicada',
      titulo,
      link: `/enquetes/${id}`,
      autorId: ator.usuarioId,
      destinatarios: destinatariosVisiveis(this.d.visibilidade, regra, perfis),
    });
  }

  // ------------------------------------------------------------------ escrita

  async criar(ator: UsuarioAutenticado, entrada: SalvarEnqueteEntrada, meta: MetadadosRequisicao): Promise<EnqueteDetalheDto> {
    if (!this.pode(ator, AcaoPermissao.CRIAR)) throw new ErroProibido();
    const agora = this.d.relogio.agora();
    const { config, perguntas } = this.entradaParaDados(entrada, agora);
    const id = await this.executar(ator, async (ctx) => {
      const novo = await this.d.conteudos.criar(ctx, TIPO, ator.usuarioId, dadosConteudo(entrada.titulo, entrada.descricao ?? null, config.inicioEm, config.fimEm, entrada.regra));
      await this.d.repo.criar(ctx, novo, { ...config, publicacaoId: null }, perguntas);
      await this.auditar(ctx, meta, 'enquete.criar', novo);
      if (config.inicioEm.getTime() <= agora.getTime()) await this.notificar(ctx, ator, novo, entrada.titulo, entrada.regra);
      return novo;
    });
    return this.detalhar(ator, id);
  }

  /** RN-ENQ-02: após o primeiro voto só título, descrição, fim, visibilidade e exibição do resultado mudam. */
  async atualizar(ator: UsuarioAutenticado, id: Id, entrada: SalvarEnqueteEntrada, meta: MetadadosRequisicao): Promise<EnqueteDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const { enquete } = await this.exigirAutorOuGestor(ctx, ator, id);
      const votos = (await this.d.repo.totaisParticipantes(ctx, [id])).get(id) ?? 0;
      const agora = this.d.relogio.agora();
      const { config, perguntas } = this.entradaParaDados(entrada, agora, votos > 0 ? enquete.inicioEm : undefined);
      if (votos > 0) {
        const mudou =
          config.tipo !== enquete.tipo ||
          config.anonima !== enquete.anonima ||
          config.multiplaEscolha !== enquete.multiplaEscolha ||
          estrutura(perguntas) !== estrutura(enquete.perguntas);
        if (mudou) throw new ErroConflito('Anonimato, perguntas e alternativas não podem ser alterados após o primeiro voto.');
      }
      await this.d.conteudos.atualizar(ctx, id, dadosConteudo(entrada.titulo, entrada.descricao ?? null, config.inicioEm, config.fimEm, entrada.regra));
      await this.d.repo.atualizarConfiguracao(ctx, id, { ...config, publicacaoId: enquete.publicacaoId });
      if (votos === 0) await this.d.repo.substituirPerguntas(ctx, id, perguntas);
      await this.auditar(ctx, meta, 'enquete.atualizar', id);
    });
    return this.detalhar(ator, id);
  }

  /** Encerramento antecipado (fim = agora). */
  async encerrar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<EnqueteDetalheDto> {
    await this.executar(ator, async (ctx) => {
      const { conteudo, enquete } = await this.exigirAutorOuGestor(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (situacaoEnquete(enquete, agora) !== SituacaoEnquete.ABERTA) throw new ErroConflito('A enquete não está aberta.');
      await this.d.conteudos.atualizar(ctx, id, { ...dadosConteudo(conteudo.titulo, conteudo.resumo, enquete.inicioEm, agora, conteudo.regra) });
      await this.d.repo.atualizarConfiguracao(ctx, id, { ...enquete, fimEm: agora });
      await this.auditar(ctx, meta, 'enquete.encerrar', id);
    });
    return this.detalhar(ator, id);
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutorOuGestor(ctx, ator, id);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'enquete.excluir', id);
    });
  }

  /**
   * RF-ENQ-03 / RN-ENQ-01: um voto por usuário (repetição → 409), todas as perguntas
   * respondidas, uma alternativa por pergunta (salvo múltipla escolha).
   */
  votar(ator: UsuarioAutenticado, id: Id, entrada: VotarEnqueteEntrada, meta: MetadadosRequisicao): Promise<VotoRegistradoDto> {
    return this.executar(ator, async (ctx) => {
      const { enquete } = await this.acesso(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (situacaoEnquete(enquete, agora) !== SituacaoEnquete.ABERTA) throw new ErroConflito('A enquete não está aberta para votação.');
      if (await this.d.repo.participouEm(ctx, id, ator.usuarioId)) throw new ErroConflito('Você já participou desta enquete.');
      const escolhidas = new Set(entrada.opcao_ids);
      if (escolhidas.size !== entrada.opcao_ids.length) throw new ErroValidacao(undefined, { opcao_ids: ['Alternativas repetidas'] });
      const validas = new Set(enquete.perguntas.flatMap((p) => p.opcoes.map((o) => o.id)));
      if ([...escolhidas].some((o) => !validas.has(o))) throw new ErroValidacao(undefined, { opcao_ids: ['Alternativa inexistente nesta enquete'] });
      for (const p of enquete.perguntas) {
        const n = p.opcoes.filter((o) => escolhidas.has(o.id)).length;
        if (n === 0 || (!enquete.multiplaEscolha && n > 1))
          throw new ErroValidacao(undefined, { opcao_ids: [enquete.multiplaEscolha ? 'Responda todas as perguntas' : 'Escolha exatamente uma alternativa por pergunta'] });
      }
      await this.d.repo.registrarVoto(ctx, id, ator.usuarioId, [...escolhidas], enquete.anonima, agora);
      // Auditoria registra só a participação (nunca as alternativas) — CA-05.
      await this.auditar(ctx, meta, 'enquete.participar', id);
      return { participou_em: agora.toISOString(), pontuacao: enquete.tipo === TipoEnquete.QUIZ ? this.pontuar(enquete, escolhidas) : null };
    });
  }

  private pontuar(e: EnqueteRegistro, escolhidas: ReadonlySet<Id>): PontuacaoQuizDto {
    const acertos = e.perguntas.filter((p) => p.opcoes.every((o) => o.correta === escolhidas.has(o.id))).length;
    return { acertos, total: e.perguntas.length, percentual: pct(acertos, e.perguntas.length) };
  }

  // ------------------------------------------------------------------ leitura

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<EnqueteDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      const total = (await this.d.repo.totaisParticipantes(ctx, [id])).get(id) ?? 0;
      const participou = (await this.d.repo.participouEm(ctx, id, ator.usuarioId)) !== null;
      const gabarito = this.gabaritoVisivel(a, participou);
      const minhas = participou && !a.enquete.anonima ? (await this.d.repo.votosIdentificados(ctx, id)).filter((v) => v.usuarioId === ator.usuarioId).map((v) => v.opcaoId) : [];
      return {
        ...this.resumo(a.conteudo, a.enquete, total, participou),
        descricao: a.conteudo.resumo,
        resultado_visivel: a.enquete.resultadoVisivel,
        regra: a.conteudo.regra,
        perguntas: a.enquete.perguntas.map((p) => ({
          id: p.id,
          texto: p.texto,
          ordem: p.ordem,
          opcoes: p.opcoes.map((o) => ({ id: o.id, texto: o.texto, ordem: o.ordem, correta: gabarito ? o.correta : null })),
        })),
        minhas_opcoes_ids: minhas,
        pode_gerenciar: a.gestor || a.autor,
        pode_votar: !participou && situacaoEnquete(a.enquete, this.d.relogio.agora()) === SituacaoEnquete.ABERTA,
        possui_votos: total > 0,
      };
    });
  }

  private async pagina(ator: UsuarioAutenticado, query: ListarEnquetesQuery, gestao: boolean): Promise<ResultadoPaginado<EnqueteResumoDto>> {
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const itens = await this.executar(ator, async (ctx) => {
      const perfil = gestao ? null : await this.d.perfis.perfil(ctx, ator.usuarioId);
      if (!gestao && !perfil) return { itens: [], total: 0 };
      const r = await this.d.repo.listar(ctx, {
        leitor: perfil,
        agora: this.d.relogio.agora(),
        filtro: query.filtro,
        autorId: gestao && !gestor ? ator.usuarioId : undefined,
        tipo: query.tipo,
        busca: query.busca,
        publicacaoId: query.publicacao_id,
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS, 'inicio_em'),
        direcao: query.direcao,
      });
      const totais = await this.d.repo.totaisParticipantes(ctx, r.itens);
      const participadas = await this.d.repo.participadas(ctx, r.itens, ator.usuarioId);
      const linhas: EnqueteResumoDto[] = [];
      for (const id of r.itens) {
        const c = await this.d.conteudos.buscar(ctx, TIPO, id);
        const e = await this.d.repo.buscar(ctx, id);
        if (c && e) linhas.push(this.resumo(c, e, totais.get(id) ?? 0, participadas.has(id)));
      }
      return { itens: linhas, total: r.total };
    });
    return { itens: itens.itens, paginacao: calcularPaginacaoMeta(query, itens.total) };
  }

  /** RF-ENQ-02: Abertas / Fechadas / Todas, só o que o usuário pode ver. */
  listar(ator: UsuarioAutenticado, query: ListarEnquetesQuery): Promise<ResultadoPaginado<EnqueteResumoDto>> {
    return this.pagina(ator, query, false);
  }

  /** Gestão: gestor vê todas (inclusive agendadas); quem só cria vê as próprias. */
  gestao(ator: UsuarioAutenticado, query: ListarEnquetesQuery): Promise<ResultadoPaginado<EnqueteResumoDto>> {
    if (!this.pode(ator, AcaoPermissao.GERENCIAR) && !this.pode(ator, AcaoPermissao.CRIAR)) throw new ErroProibido();
    return this.pagina(ator, query, true);
  }

  /**
   * RF-ENQ-05 / RN-ENQ-03: total e % por alternativa. Segmentação por departamento só em
   * enquete identificada e só para gestor/autor; anônima nunca é segmentada (não há vínculo).
   */
  resultado(ator: UsuarioAutenticado, id: Id): Promise<ResultadoEnqueteDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.acesso(ctx, ator, id);
      const gerencia = a.gestor || a.autor;
      const participou = (await this.d.repo.participouEm(ctx, id, ator.usuarioId)) !== null;
      const fechada = situacaoEnquete(a.enquete, this.d.relogio.agora()) === SituacaoEnquete.FECHADA;
      if (!gerencia && !(a.enquete.resultadoVisivel && (participou || fechada))) throw new ErroProibido('O resultado ainda não está disponível.');
      return this.montarResultado(ctx, a, gerencia, this.gabaritoVisivel(a, participou));
    });
  }

  private async montarResultado(ctx: ContextoTransacao, a: AcessoEnquete, segmentar: boolean, gabarito: boolean): Promise<ResultadoEnqueteDto> {
    const id = a.conteudo.id;
    const contagem = await this.d.repo.contagemPorOpcao(ctx, id);
    const participantes = (await this.d.repo.totaisParticipantes(ctx, [id])).get(id) ?? 0;
    const perguntas = a.enquete.perguntas.map((p) => ({
      id: p.id,
      texto: p.texto,
      total_votos: p.opcoes.reduce((s, o) => s + (contagem.get(o.id) ?? 0), 0),
      opcoes: p.opcoes.map((o) => {
        const votos = contagem.get(o.id) ?? 0;
        return { id: o.id, texto: o.texto, votos, percentual: pct(votos, participantes), correta: gabarito ? o.correta : null };
      }),
    }));
    const segmentado = segmentar && !a.enquete.anonima;
    const segmentos: ResultadoEnqueteDto['segmentos'] = [];
    if (segmentado) {
      const grupos = new Map<string, { departamento: { id: Id; nome: string } | null; usuarios: Set<Id>; opcoes: Map<Id, number> }>();
      for (const v of await this.d.repo.votosIdentificados(ctx, id)) {
        const chave = String(v.departamento?.id ?? 0);
        const g = grupos.get(chave) ?? { departamento: v.departamento, usuarios: new Set<Id>(), opcoes: new Map<Id, number>() };
        g.usuarios.add(v.usuarioId);
        g.opcoes.set(v.opcaoId, (g.opcoes.get(v.opcaoId) ?? 0) + 1);
        grupos.set(chave, g);
      }
      for (const g of grupos.values())
        segmentos.push({ departamento: g.departamento, participantes: g.usuarios.size, opcoes: [...g.opcoes].map(([opcao_id, votos]) => ({ opcao_id, votos })) });
      segmentos.sort((x, y) => (x.departamento?.nome ?? '').localeCompare(y.departamento?.nome ?? ''));
    }
    return { enquete_id: id, total_participantes: participantes, perguntas, segmentado, segmentos };
  }

  /** RF-ENQ-10: ranking do quiz para o criador/gestor (acertos desc, mais rápido primeiro). */
  ranking(ator: UsuarioAutenticado, id: Id): Promise<RankingQuizDto> {
    return this.executar(ator, async (ctx) => {
      const { enquete } = await this.exigirAutorOuGestor(ctx, ator, id);
      if (enquete.tipo !== TipoEnquete.QUIZ) throw new ErroValidacao('O ranking existe apenas para quiz.');
      const porUsuario = new Map<Id, Set<Id>>();
      for (const v of await this.d.repo.votosIdentificados(ctx, id)) {
        const s = porUsuario.get(v.usuarioId) ?? new Set<Id>();
        s.add(v.opcaoId);
        porUsuario.set(v.usuarioId, s);
      }
      const linhas = (await this.d.repo.participacoes(ctx, id))
        .map((p) => ({ p, nota: this.pontuar(enquete, porUsuario.get(p.usuarioId) ?? new Set<Id>()) }))
        .sort((x, y) => y.nota.acertos - x.nota.acertos || x.p.participouEm.getTime() - y.p.participouEm.getTime());
      return {
        enquete_id: id,
        total_perguntas: enquete.perguntas.length,
        itens: linhas.map((l, i) => ({
          posicao: i + 1,
          usuario: { id: l.p.usuarioId, nome: l.p.nome },
          acertos: l.nota.acertos,
          percentual: l.nota.percentual,
          respondido_em: l.p.participouEm.toISOString(),
        })),
      };
    });
  }

  /** RF-ENQ-06 / CA-05: exporta só agregados (pergunta, alternativa, votos, %) — nunca votantes. */
  exportar(ator: UsuarioAutenticado, id: Id, formato: FormatoExportacao, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    return this.executar(ator, async (ctx) => {
      const a = await this.exigirAutorOuGestor(ctx, ator, id);
      const r = await this.montarResultado(ctx, a, false, a.enquete.tipo === TipoEnquete.QUIZ);
      const linhas = r.perguntas.flatMap((p) => p.opcoes.map((o) => ({ pergunta: p.texto, opcao: o.texto, votos: o.votos, percentual: o.percentual, correta: o.correta })));
      await this.auditar(ctx, meta, 'enquete.exportar', id);
      return exportarPlanilha(formato, 'Resultado', [
        { titulo: 'Pergunta', valor: (l: (typeof linhas)[number]) => l.pergunta, largura: 50 },
        { titulo: 'Alternativa', valor: (l: (typeof linhas)[number]) => l.opcao, largura: 40 },
        { titulo: 'Votos', valor: (l: (typeof linhas)[number]) => l.votos },
        { titulo: 'Percentual', valor: (l: (typeof linhas)[number]) => l.percentual },
        { titulo: 'Correta', valor: (l: (typeof linhas)[number]) => (l.correta === null ? null : l.correta ? 'Sim' : 'Não') },
      ], linhas);
    });
  }
}

/** RF-ENQ-08: implementação do port da linha do tempo (enquete identificada de 1 pergunta, 7 dias). */
export class CriadorEnquetesLinhaDoTempo implements CriadorEnquetes {
  constructor(private readonly d: Pick<DependenciasServicoEnquetes, 'conteudos' | 'repo'>) {}

  async criarParaPublicacao(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    publicacaoId: Id,
    entrada: { pergunta: string; opcoes: string[]; regra: RegraVisibilidade; publicadoEm: Date },
  ): Promise<Id> {
    const fimEm = new Date(entrada.publicadoEm.getTime() + VALIDADE_ENQUETE_PUBLICACAO_MS);
    const id = await this.d.conteudos.criar(ctx, TIPO, ator.usuarioId, dadosConteudo(entrada.pergunta.slice(0, 200), null, entrada.publicadoEm, fimEm, entrada.regra));
    await this.d.repo.criar(
      ctx,
      id,
      { tipo: TipoEnquete.ENQUETE, anonima: false, multiplaEscolha: false, inicioEm: entrada.publicadoEm, fimEm, resultadoVisivel: true, publicacaoId },
      [{ texto: entrada.pergunta, opcoes: entrada.opcoes.map((texto) => ({ texto, correta: false })) }],
    );
    return id;
  }
}
