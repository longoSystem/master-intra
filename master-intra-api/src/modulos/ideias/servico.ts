import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  SituacaoCampanha,
  SituacaoIdeia,
  TipoConteudo,
  TipoPendencia,
  type AcompanhamentoIdeiaDto,
  type AvaliarIdeiaEntrada,
  type CampanhaDetalheDto,
  type CampanhaResumoDto,
  type ComentarioIdeiaDto,
  type ConverterIdeiaEntrada,
  type DecidirIdeiaEntrada,
  type EnviarIdeiaEntrada,
  type Id,
  type IdeiaDetalheDto,
  type IdeiaEnviadaDto,
  type IdeiaResumoDto,
  type ListarCampanhasQuery,
  type ListarIdeiasQuery,
  type PaginacaoEntrada,
  type PendenciaDto,
  type PremiarIdeiaEntrada,
  type SalvarCampanhaEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { empresaDoTokenOpaco, gerarTokenOpaco, hashTokenOpaco } from '../../compartilhado/seguranca/tokenOpaco.js';
import { lerImagem, type ConteudoRegistro } from '../comum/conteudos.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { dadosPublicados, ServicoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import type { CampanhaRegistro, ComentarioRegistro, CriadorTarefas, DadosCampanha, DadosCriterio, IdeiaRegistro, NotaIdeia, RepositorioIdeias, RetornoRegistro } from './ports.js';

export interface DependenciasIdeias extends DependenciasPublicavel {
  repo: RepositorioIdeias;
  tarefas: CriadorTarefas;
  /** Segredo do hash do código de acompanhamento. */
  pepper: string;
}

interface AcessoCampanha {
  campanha: CampanhaRegistro;
  conteudo: ConteudoRegistro;
  gestor: boolean;
  /** Gestor ou quem criou a campanha. */
  edita: boolean;
  /** Quem edita ou responde pela campanha. */
  avalia: boolean;
}

const MAXIMO_PENDENCIAS = 20;
const { ENVIADA, EM_AVALIACAO, APROVADA, RECUSADA, PREMIADA, IMPLANTADA } = SituacaoIdeia;
/** Situações de onde cada decisão pode partir. */
const ORIGENS: Record<DecidirIdeiaEntrada['situacao'], readonly SituacaoIdeia[]> = {
  APROVADA: [ENVIADA, EM_AVALIACAO],
  RECUSADA: [ENVIADA, EM_AVALIACAO],
  IMPLANTADA: [APROVADA, PREMIADA],
};
const ROTULOS: Record<SituacaoIdeia, string> = {
  ENVIADA: 'enviada',
  EM_AVALIACAO: 'em avaliação',
  APROVADA: 'aprovada',
  RECUSADA: 'não aprovada',
  PREMIADA: 'premiada',
  IMPLANTADA: 'implantada',
};
const linkCampanha = (id: Id) => `/ideias/campanhas/${id}`;
const linkIdeia = (id: Id) => `/ideias/${id}`;

export function situacaoCampanha(c: Pick<CampanhaRegistro, 'inicioEm' | 'terminoEm' | 'encerradaEm'>, agora: Date): SituacaoCampanha {
  if (c.encerradaEm !== null || agora >= c.terminoEm) return SituacaoCampanha.ENCERRADA;
  return agora < c.inicioEm ? SituacaoCampanha.AGENDADA : SituacaoCampanha.ABERTA;
}

/** Média de todas as notas ponderada pelo peso do critério (0..10). */
export function notaMedia(notas: readonly NotaIdeia[], criterios: readonly { id: Id; peso: number }[]): number | null {
  const pesos = new Map(criterios.map((c) => [c.id, c.peso]));
  let soma = 0;
  let total = 0;
  for (const n of notas) {
    const peso = pesos.get(n.criterioId) ?? 0;
    soma += n.nota * peso;
    total += peso;
  }
  return total === 0 ? null : Math.round((soma / total) * 100) / 100;
}

/** Campanhas de ideias, participação, avaliação e retorno ao autor (RF-IDE-01..09). */
export class ServicoIdeias extends ServicoPublicavel<DependenciasIdeias> {
  constructor(d: DependenciasIdeias) {
    super(d, ModuloCodigo.IDE, 'ideias');
  }

  // ---------------------------------------------------------------- campanhas

  listarCampanhas(ator: UsuarioAutenticado, q: ListarCampanhasQuery): Promise<ResultadoPaginado<CampanhaResumoDto>> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const { itens, total } = await this.d.repo.listarCampanhas(ctx, { ...q, leitor: await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora });
      return { itens: itens.map((c) => campanhaResumo(c, agora)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  detalharCampanha(ator: UsuarioAutenticado, id: Id): Promise<CampanhaDetalheDto> {
    return this.executar(ator, (ctx) => this.detalheCampanha(ctx, ator, id));
  }

  criarCampanha(ator: UsuarioAutenticado, e: SalvarCampanhaEntrada, meta: MetadadosRequisicao): Promise<CampanhaDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const dados = await this.dadosCampanha(ctx, e, ator.usuarioId);
      if (dados.terminoEm <= agora) throw new ErroValidacao(undefined, { termino_em: ['A campanha já teria terminado'] });
      const id = await this.d.conteudos.criar(ctx, TipoConteudo.CAMPANHA_IDEIA, ator.usuarioId, this.conteudoCampanha(e, agora));
      await this.d.repo.criarCampanha(ctx, id, dados, criteriosDe(e));
      await this.notificarPublico(ctx, ator.usuarioId, 'ideia.campanha', `Nova campanha de ideias: ${e.titulo}`, linkCampanha(id), e.regra);
      await this.auditar(ctx, meta, 'ideia.campanha.criar', id, 'campanhas_ideias');
      return this.detalheCampanha(ctx, ator, id);
    });
  }

  atualizarCampanha(ator: UsuarioAutenticado, id: Id, e: SalvarCampanhaEntrada, meta: MetadadosRequisicao): Promise<CampanhaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { campanha, conteudo } = await this.editarCampanha(ctx, ator, id);
      const criterios = criteriosDe(e);
      const mudaram = JSON.stringify(criterios) !== JSON.stringify(campanha.criterios.map(({ nome, descricao, peso }) => ({ nome, descricao, peso })));
      if (mudaram && (await this.d.repo.temAvaliacoes(ctx, campanha.campanhaId))) throw new ErroConflito('Já há ideias avaliadas: os critérios não podem mais mudar.');
      await this.d.repo.atualizarCampanha(ctx, campanha.campanhaId, await this.dadosCampanha(ctx, e, campanha.responsavel.id), mudaram ? criterios : null);
      await this.d.conteudos.atualizar(ctx, id, this.conteudoCampanha(e, conteudo.publicadoEm ?? this.d.relogio.agora()));
      await this.auditar(ctx, meta, 'ideia.campanha.atualizar', id, 'campanhas_ideias');
      return this.detalheCampanha(ctx, ator, id);
    });
  }

  encerrarCampanha(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<CampanhaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { campanha } = await this.editarCampanha(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (situacaoCampanha(campanha, agora) === SituacaoCampanha.ENCERRADA) throw new ErroConflito('A campanha já está encerrada.');
      await this.d.repo.encerrarCampanha(ctx, campanha.campanhaId, agora);
      await this.auditar(ctx, meta, 'ideia.campanha.encerrar', id, 'campanhas_ideias');
      return this.detalheCampanha(ctx, ator, id);
    });
  }

  excluirCampanha(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const { campanha } = await this.editarCampanha(ctx, ator, id);
      if (campanha.totalIdeias > 0) throw new ErroConflito('A campanha já recebeu ideias; encerre-a em vez de excluir.');
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'ideia.campanha.excluir', id, 'campanhas_ideias');
    });
  }

  // ---------------------------------------------------------------- envio e acompanhamento

  async enviar(ator: UsuarioAutenticado, campanhaId: Id, e: EnviarIdeiaEntrada, meta: MetadadosRequisicao): Promise<IdeiaEnviadaDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    if (e.anonima) return this.enviarAnonima(ator, campanhaId, e);
    return this.executar(ator, async (ctx) => {
      const campanha = await this.participar(ctx, ator, campanhaId);
      const anexoId = e.anexo_id ?? null;
      const id = await this.d.repo.enviar(ctx, campanha.campanhaId, { ...this.textoIdeia(e), autorId: ator.usuarioId, codigoHash: null, anexoId });
      if (anexoId !== null && !(await this.d.conteudos.vincularAnexo(ctx, anexoId, TipoConteudo.IDEIA, id, ator.usuarioId)))
        throw new ErroValidacao(undefined, { anexo_id: ['Anexo inválido ou indisponível'] });
      await this.auditar(ctx, meta, 'ideia.enviar', id);
      return { id, codigo_acompanhamento: null };
    });
  }

  /** RF-IDE-09: só quem tem o código; a resposta não depende de quem consulta. */
  acompanhar(ator: UsuarioAutenticado, codigo: string): Promise<AcompanhamentoIdeiaDto> {
    if (empresaDoTokenOpaco(codigo) !== ator.empresaId) throw new ErroNaoEncontrado('Código não encontrado.');
    return this.d.uow.executar(ator.empresaId, async (ctx) => {
      const ideia = await this.d.repo.buscarPorCodigo(ctx, hashTokenOpaco(codigo, this.d.pepper));
      if (!ideia) throw new ErroNaoEncontrado('Código não encontrado.');
      const retornos = (await this.d.repo.retornos(ctx, ideia.id)).map(retornoDto);
      return { titulo: ideia.titulo, campanha_titulo: ideia.campanha.titulo, situacao: ideia.situacao, premio: ideia.premio, retornos };
    });
  }

  // ---------------------------------------------------------------- ideias

  listar(ator: UsuarioAutenticado, q: ListarIdeiasQuery): Promise<ResultadoPaginado<IdeiaResumoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listar(ctx, { ...q, leitor: await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora: this.d.relogio.agora() });
      return { itens: itens.map(ideiaResumo), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<IdeiaDetalheDto> {
    return this.executar(ator, (ctx) => this.detalhe(ctx, ator, id));
  }

  anexo(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { ideia } = await this.acesso(ctx, ator, id);
      return lerImagem(ideia.anexoId === null ? null : await this.d.anexos.buscarAnexo(ctx, ideia.anexoId), this.d.armazenamento);
    });
  }

  votar(ator: UsuarioAutenticado, id: Id, voto: boolean): Promise<IdeiaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { ideia } = await this.acesso(ctx, ator, id);
      await this.participar(ctx, ator, ideia.campanha.id);
      if (voto) await this.d.repo.votar(ctx, id, ator.usuarioId);
      else await this.d.repo.removerVoto(ctx, id, ator.usuarioId);
      return this.detalhe(ctx, ator, id);
    });
  }

  comentarios(ator: UsuarioAutenticado, id: Id, q: PaginacaoEntrada): Promise<ResultadoPaginado<ComentarioIdeiaDto>> {
    return this.executar(ator, async (ctx) => {
      const { gestor } = await this.acesso(ctx, ator, id);
      const { itens, total } = await this.d.repo.comentarios(ctx, id, q);
      return { itens: itens.map((c) => comentarioDto(c, gestor || c.autor.id === ator.usuarioId)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  comentar(ator: UsuarioAutenticado, id: Id, texto: string, meta: MetadadosRequisicao): Promise<ComentarioIdeiaDto> {
    return this.executar(ator, async (ctx) => {
      const { ideia } = await this.acesso(ctx, ator, id);
      await this.participar(ctx, ator, ideia.campanha.id);
      const comentario = await this.d.repo.comentar(ctx, id, ator.usuarioId, texto);
      if (ideia.autor) await this.notificarPessoas(ctx, ator.usuarioId, [ideia.autor.id], 'ideia.comentario', `Novo comentário na sua ideia: ${ideia.titulo}`, linkIdeia(id));
      await this.auditar(ctx, meta, 'ideia.comentar', comentario.id, 'ideia_comentarios');
      return comentarioDto(comentario, true);
    });
  }

  excluirComentario(ator: UsuarioAutenticado, id: Id, comentarioId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const { gestor } = await this.acesso(ctx, ator, id);
      const comentario = await this.d.repo.buscarComentario(ctx, id, comentarioId);
      if (!comentario) throw new ErroNaoEncontrado();
      if (!gestor && comentario.autor.id !== ator.usuarioId) throw new ErroProibido();
      await this.d.repo.excluirComentario(ctx, comentarioId, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'ideia.comentario.excluir', comentarioId, 'ideia_comentarios');
    });
  }

  // ---------------------------------------------------------------- avaliação e retorno

  avaliar(ator: UsuarioAutenticado, id: Id, e: AvaliarIdeiaEntrada, meta: MetadadosRequisicao): Promise<IdeiaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { ideia, campanha } = await this.comoAvaliador(ctx, ator, id);
      if (ideia.situacao !== ENVIADA && ideia.situacao !== EM_AVALIACAO) throw new ErroConflito('A ideia já recebeu uma decisão.');
      const esperados = new Set(campanha.criterios.map((c) => c.id));
      const recebidos = new Set(e.notas.map((n) => n.criterio_id));
      if (recebidos.size !== e.notas.length || recebidos.size !== esperados.size || [...recebidos].some((c) => !esperados.has(c)))
        throw new ErroValidacao(undefined, { notas: ['Dê uma nota para cada critério da campanha'] });
      await this.d.repo.salvarAvaliacao(ctx, id, ator.usuarioId, e.notas.map((n) => ({ criterioId: n.criterio_id, nota: n.nota, comentario: n.comentario ?? null })));
      if (ideia.situacao === ENVIADA) await this.d.repo.definirSituacao(ctx, id, EM_AVALIACAO);
      await this.auditar(ctx, meta, 'ideia.avaliar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** RN-IDE-02: a decisão só existe junto do retorno ao autor. */
  decidir(ator: UsuarioAutenticado, id: Id, e: DecidirIdeiaEntrada, meta: MetadadosRequisicao): Promise<IdeiaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { ideia } = await this.comoAvaliador(ctx, ator, id);
      if (!ORIGENS[e.situacao].includes(ideia.situacao)) throw new ErroConflito(`A ideia está ${ROTULOS[ideia.situacao]} e não pode passar para ${ROTULOS[e.situacao]}.`);
      await this.d.repo.definirSituacao(ctx, id, e.situacao);
      await this.retornar(ctx, ator, ideia, e.situacao, e.mensagem);
      await this.auditar(ctx, meta, 'ideia.decidir', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** RF-IDE-07. */
  premiar(ator: UsuarioAutenticado, id: Id, e: PremiarIdeiaEntrada, meta: MetadadosRequisicao): Promise<IdeiaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { ideia } = await this.comoAvaliador(ctx, ator, id);
      if (ideia.premio !== null) throw new ErroConflito('A ideia já foi premiada.');
      if (ideia.situacao !== APROVADA && ideia.situacao !== IMPLANTADA) throw new ErroConflito('Só ideias aprovadas podem ser premiadas.');
      await this.d.repo.definirSituacao(ctx, id, PREMIADA, { premio: e.premio, quando: this.d.relogio.agora() });
      await this.retornar(ctx, ator, ideia, PREMIADA, e.mensagem);
      await this.auditar(ctx, meta, 'ideia.premiar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** RF-IDE-08. */
  converterEmTarefa(ator: UsuarioAutenticado, id: Id, e: ConverterIdeiaEntrada, meta: MetadadosRequisicao): Promise<IdeiaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { ideia } = await this.comoAvaliador(ctx, ator, id);
      if (ideia.tarefaId !== null) throw new ErroConflito('A ideia já foi convertida em tarefa.');
      if (ideia.situacao !== APROVADA && ideia.situacao !== PREMIADA) throw new ErroConflito('Só ideias aprovadas viram tarefa.');
      if (!(await this.d.perfis.perfil(ctx, e.responsavel_id))) throw new ErroValidacao(undefined, { responsavel_id: ['Responsável inválido'] });
      const tarefaId = await this.d.tarefas.criarDeIdeia(ctx, {
        ideiaId: id,
        titulo: ideia.titulo,
        descricaoHtml: ideia.descricaoHtml,
        criadorId: ator.usuarioId,
        responsavelId: e.responsavel_id,
        prazoEm: e.prazo_em ? new Date(e.prazo_em) : null,
      });
      await this.d.repo.vincularTarefa(ctx, id, tarefaId);
      await this.auditar(ctx, meta, 'ideia.converter', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  // ---------------------------------------------------------------- pendências e lembretes

  /** RF-INI-11: ideias que esperam retorno de quem responde pela campanha. */
  pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) =>
      (await this.d.repo.aguardandoRetorno(ctx, ator.usuarioId, MAXIMO_PENDENCIAS)).map((i) => ({ tipo: TipoPendencia.IDEIA, id: i.id, titulo: i.titulo, prazo: null, link: linkIdeia(i.id) })),
    );
  }

  /** RF-NOT-08. */
  async lembretes(ctx: ContextoTransacao, agora: Date): Promise<LembretePrazo[]> {
    return (await this.d.repo.campanhasSemRetorno(ctx, agora)).map((c) => ({
      modulo: ModuloCodigo.IDE,
      tipo: 'ideia.sem_retorno',
      titulo: `Há ideias sem retorno na campanha: ${c.titulo}`,
      link: linkCampanha(c.id),
      destinatarios: [c.responsavelId],
      chave: `ideias_sem_retorno:${c.id}`,
    }));
  }

  // ---------------------------------------------------------------- internos

  /**
   * O acesso é conferido em uma transação identificada e a ideia é gravada em outra sem usuário:
   * nem a linha, nem a auditoria (sem requisição e sem IP) ligam a ideia a quem enviou.
   */
  private async enviarAnonima(ator: UsuarioAutenticado, campanhaId: Id, e: EnviarIdeiaEntrada): Promise<IdeiaEnviadaDto> {
    const campanha = await this.executar(ator, (ctx) => this.participar(ctx, ator, campanhaId));
    if (!campanha.aceitaAnonimo) throw new ErroValidacao(undefined, { anonima: ['A campanha não aceita ideias anônimas'] });
    const codigo = gerarTokenOpaco(ator.empresaId);
    return this.d.uow.executar(ator.empresaId, async (ctx) => {
      const id = await this.d.repo.enviar(ctx, campanha.campanhaId, { ...this.textoIdeia(e), autorId: null, codigoHash: hashTokenOpaco(codigo, this.d.pepper), anexoId: null });
      await this.d.auditoria.registrar(ctx, { acao: 'ideia.enviar_anonima', entidade: 'ideias', entidadeId: id });
      return { id, codigo_acompanhamento: codigo };
    });
  }

  private textoIdeia(e: EnviarIdeiaEntrada) {
    const descricaoHtml = sanitizarHtml(e.descricao_html);
    if (descricaoHtml.trim() === '') throw new ErroValidacao(undefined, { descricao_html: ['Descreva a ideia'] });
    return { titulo: e.titulo, descricaoHtml };
  }

  private conteudoCampanha(e: SalvarCampanhaEntrada, publicadoEm: Date) {
    return dadosPublicados({ titulo: e.titulo, corpoHtml: e.descricao_html ? sanitizarHtml(e.descricao_html) : null, publicadoEm, regra: e.regra });
  }

  private async dadosCampanha(ctx: ContextoTransacao, e: SalvarCampanhaEntrada, responsavelPadrao: Id): Promise<DadosCampanha> {
    if (e.responsavel_id !== undefined && !(await this.d.perfis.perfil(ctx, e.responsavel_id))) throw new ErroValidacao(undefined, { responsavel_id: ['Responsável inválido'] });
    return {
      responsavelId: e.responsavel_id ?? responsavelPadrao,
      inicioEm: new Date(e.inicio_em),
      terminoEm: new Date(e.termino_em),
      aceitaAnonimo: e.aceita_anonimo,
      premiacao: e.premiacao ?? null,
    };
  }

  /** `liberado`: autor de ideia segue vendo a própria mesmo se o público da campanha mudar. */
  private async acessoCampanha(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, liberado = false): Promise<AcessoCampanha> {
    const campanha = await this.d.repo.buscarCampanha(ctx, id);
    if (!campanha) throw new ErroNaoEncontrado();
    const responde = campanha.responsavel.id === ator.usuarioId;
    const conteudo = responde || liberado ? await this.d.conteudos.buscar(ctx, TipoConteudo.CAMPANHA_IDEIA, id) : (await this.acessar(ctx, ator, TipoConteudo.CAMPANHA_IDEIA, id)).conteudo;
    if (!conteudo) throw new ErroNaoEncontrado();
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const edita = gestor || conteudo.autorId === ator.usuarioId;
    return { campanha, conteudo, gestor, edita, avalia: edita || responde };
  }

  private async editarCampanha(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoCampanha> {
    const acesso = await this.acessoCampanha(ctx, ator, id);
    if (!acesso.edita) throw new ErroProibido();
    return acesso;
  }

  /** RN-IDE-01: enviar, votar e comentar só pelo público da campanha e dentro do período. */
  private async participar(ctx: ContextoTransacao, ator: UsuarioAutenticado, campanhaId: Id): Promise<CampanhaRegistro> {
    const { campanha, conteudo } = await this.acessoCampanha(ctx, ator, campanhaId);
    if (!(await this.noPublico(ctx, ator, conteudo))) throw new ErroProibido();
    if (situacaoCampanha(campanha, this.d.relogio.agora()) !== SituacaoCampanha.ABERTA) throw new ErroConflito('A campanha não está no período de participação.');
    return campanha;
  }

  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoCampanha & { ideia: IdeiaRegistro }> {
    const ideia = await this.d.repo.buscar(ctx, id, ator.usuarioId);
    if (!ideia) throw new ErroNaoEncontrado();
    return { ...(await this.acessoCampanha(ctx, ator, ideia.campanha.id, ideia.autor?.id === ator.usuarioId)), ideia };
  }

  private async comoAvaliador(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoCampanha & { ideia: IdeiaRegistro }> {
    if (!(await this.acesso(ctx, ator, id)).avalia) throw new ErroProibido();
    await this.d.repo.travar(ctx, id);
    return this.acesso(ctx, ator, id);
  }

  private async retornar(ctx: ContextoTransacao, ator: UsuarioAutenticado, ideia: IdeiaRegistro, situacao: SituacaoIdeia, mensagem: string): Promise<void> {
    await this.d.repo.registrarRetorno(ctx, ideia.id, ator.usuarioId, situacao, mensagem);
    if (ideia.autor) await this.notificarPessoas(ctx, ator.usuarioId, [ideia.autor.id], 'ideia.retorno', `Sua ideia foi ${ROTULOS[situacao]}: ${ideia.titulo}`, linkIdeia(ideia.id), mensagem);
  }

  private async detalheCampanha(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<CampanhaDetalheDto> {
    const { campanha, conteudo, edita, avalia } = await this.acessoCampanha(ctx, ator, id);
    const agora = this.d.relogio.agora();
    const aberta = situacaoCampanha(campanha, agora) === SituacaoCampanha.ABERTA;
    return {
      ...campanhaResumo(campanha, agora),
      premiacao: campanha.premiacao,
      criterios: campanha.criterios.map((c) => ({ ...c })),
      regra: conteudo.regra,
      pode_gerenciar: edita,
      pode_avaliar: avalia,
      pode_enviar: aberta && this.pode(ator, AcaoPermissao.CRIAR) && (await this.noPublico(ctx, ator, conteudo)),
    };
  }

  private async detalhe(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<IdeiaDetalheDto> {
    const { ideia, campanha, conteudo, avalia } = await this.acesso(ctx, ator, id);
    const notas = avalia ? await this.d.repo.avaliacoes(ctx, id) : [];
    const veRetornos = avalia || ideia.autor?.id === ator.usuarioId;
    const aberta = situacaoCampanha(campanha, this.d.relogio.agora()) === SituacaoCampanha.ABERTA;
    return {
      ...ideiaResumo(ideia),
      descricao_html: ideia.descricaoHtml,
      possui_anexo: ideia.anexoId !== null,
      tarefa_id: ideia.tarefaId,
      retornos: veRetornos ? (await this.d.repo.retornos(ctx, id)).map(retornoDto) : [],
      nota_media: notaMedia(notas, campanha.criterios),
      minhas_notas: notas.filter((n) => n.avaliadorId === ator.usuarioId).map((n) => ({ criterio_id: n.criterioId, nota: n.nota, comentario: n.comentario })),
      pode_votar: aberta && (await this.noPublico(ctx, ator, conteudo)),
      pode_avaliar: avalia,
    };
  }
}

const criteriosDe = (e: SalvarCampanhaEntrada): DadosCriterio[] => e.criterios.map((c) => ({ nome: c.nome, descricao: c.descricao ?? null, peso: c.peso }));
const retornoDto = (r: RetornoRegistro) => ({ situacao: r.situacao, mensagem: r.mensagem, criado_em: r.criadoEm.toISOString() });
const comentarioDto = (c: ComentarioRegistro, podeExcluir: boolean): ComentarioIdeiaDto => ({
  id: c.id,
  autor: c.autor,
  texto: c.texto,
  criado_em: c.criadoEm.toISOString(),
  pode_excluir: podeExcluir,
});

function campanhaResumo(c: CampanhaRegistro, agora: Date): CampanhaResumoDto {
  return {
    id: c.id,
    titulo: c.titulo,
    descricao_html: c.descricaoHtml,
    inicio_em: c.inicioEm.toISOString(),
    termino_em: c.terminoEm.toISOString(),
    situacao: situacaoCampanha(c, agora),
    responsavel: c.responsavel,
    total_ideias: c.totalIdeias,
    aceita_anonimo: c.aceitaAnonimo,
  };
}

function ideiaResumo(i: IdeiaRegistro): IdeiaResumoDto {
  return {
    id: i.id,
    campanha: i.campanha,
    titulo: i.titulo,
    situacao: i.situacao,
    autor: i.autor,
    anonima: i.anonima,
    total_votos: i.totalVotos,
    total_comentarios: i.totalComentarios,
    votei: i.votei,
    premio: i.premio,
    criado_em: i.criadoEm.toISOString(),
  };
}

export function provedorPendenciasIdeias(servico: ServicoIdeias): ProvedorPendencias {
  return { modulo: ModuloCodigo.IDE, listar: (ator) => servico.pendencias(ator) };
}
