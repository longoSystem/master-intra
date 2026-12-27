import { randomInt } from 'node:crypto';
import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  StatusSorteio,
  TipoConteudo,
  type AuditoriaSorteioDto,
  type Id,
  type ListarSorteiosQuery,
  type PaginacaoEntrada,
  type ResultadoSorteioDto,
  type SalvarSorteioEntrada,
  type SorteioDetalheDto,
  type SorteioResumoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { paraLocal } from '../../compartilhado/utilitarios/fuso.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { dadosPublicados, ServicoPublicavel, type AcessoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import type { DadosPremio, DadosSorteio, DivulgadorFeed, FiltroSorteios, RepositorioEventos, RepositorioSorteios, ResultadoRegistro, SorteioRegistro } from './ports.js';
import { ALGORITMO_SORTEIO, hashInscritos, sortear } from './sortear.js';

export interface DependenciasSorteios extends DependenciasPublicavel {
  repo: RepositorioSorteios;
  eventos: RepositorioEventos;
  feed: DivulgadorFeed;
  /** Inteiro uniforme em [0, limite); padrão `crypto.randomInt`. Injetável só para teste. */
  aleatorio?: (limite: number) => number;
}

interface AcessoSorteio extends AcessoPublicavel {
  sorteio: SorteioRegistro;
}

const MAXIMO_NOMES_FEED = 20;
const linkDe = (id: Id) => `/eventos/sorteios/${id}`;

function dataHora(instante: Date): string {
  const [dia = '', hora = ''] = paraLocal(instante).toISOString().split('T');
  return `${dia.split('-').reverse().join('/')} às ${hora.slice(0, 5)}`;
}

function statusExibido(s: Pick<SorteioRegistro, 'status' | 'inscricoesAte'>, agora: Date): StatusSorteio {
  return s.status === StatusSorteio.ABERTO && s.inscricoesAte <= agora ? StatusSorteio.ENCERRADO : s.status;
}

const resultadoDto = (r: ResultadoRegistro): ResultadoSorteioDto => ({
  executado_em: r.executadoEm.toISOString(),
  executado_por: r.executadoPor,
  algoritmo: r.algoritmo,
  inscritos_hash: r.inscritosHash,
  total_inscritos: r.inscritosCongelados.length,
  ganhadores: r.ganhadores.map((g) => ({ premio_id: g.premioId, premio_nome: g.premioNome, unidade_premio: g.unidadePremio, usuario: g.usuario })),
});

/** Sorteios com inscrição única, lista congelada e resultado auditável (RF-EVE-08..12, RN-EVE-01..03). */
export class ServicoSorteios extends ServicoPublicavel<DependenciasSorteios> {
  constructor(d: DependenciasSorteios) {
    super(d, ModuloCodigo.EVE, 'sorteios');
  }

  listar(ator: UsuarioAutenticado, q: ListarSorteiosQuery): Promise<ResultadoPaginado<SorteioResumoDto>> {
    return this.executar(ator, async (ctx) =>
      this.pagina(ctx, { ...q, leitor: await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora: this.d.relogio.agora(), eventoId: q.evento_id }),
    );
  }

  minhasParticipacoes(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<SorteioResumoDto>> {
    return this.executar(ator, async (ctx) =>
      this.pagina(ctx, { ...q, leitor: await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora: this.d.relogio.agora(), inscrito: true }),
    );
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<SorteioDetalheDto> {
    return this.executar(ator, (ctx) => this.detalhe(ctx, ator, id));
  }

  capa(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.capaDe(ator, TipoConteudo.SORTEIO, id);
  }

  criar(ator: UsuarioAutenticado, e: SalvarSorteioEntrada, meta: MetadadosRequisicao): Promise<SorteioDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const dados = await this.dados(ctx, ator, e);
      if (dados.inscricoesAte <= agora) throw new ErroValidacao(undefined, { inscricoes_ate: ['Informe uma data futura'] });
      const conteudo = await this.conteudo(ctx, ator, e, agora);
      const id = await this.d.conteudos.criar(ctx, TipoConteudo.SORTEIO, ator.usuarioId, conteudo);
      await this.vincularCapa(ctx, ator, e.capa_anexo_id, TipoConteudo.SORTEIO, id);
      await this.d.repo.criar(ctx, id, dados, this.premios(e));
      await this.d.feed.divulgar(ctx, {
        chave: `sorteio:${id}:divulgacao`,
        autorId: ator.usuarioId,
        texto: `Sorteio: ${e.titulo}. Inscrições até ${dataHora(dados.inscricoesAte)}. Sorteio em ${dataHora(dados.sorteioEm)}.`,
        imagemChave: conteudo.imagemChave ?? null,
        regra: e.regra,
      });
      await this.notificarPublico(ctx, ator.usuarioId, 'sorteio.aberto', `Novo sorteio: ${e.titulo}`, linkDe(id), e.regra);
      await this.auditar(ctx, meta, 'sorteio.criar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** Depois da primeira inscrição os prêmios não mudam. */
  atualizar(ator: UsuarioAutenticado, id: Id, e: SalvarSorteioEntrada, meta: MetadadosRequisicao): Promise<SorteioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo, sorteio } = await this.travarParaGestao(ctx, ator, id);
      const premios = this.premios(e);
      const iguais = JSON.stringify(premios) === JSON.stringify(sorteio.premios.map((p) => ({ nome: p.nome, descricao: p.descricao, quantidade: p.quantidade })));
      if (!iguais && sorteio.totalInscritos > 0) throw new ErroConflito('Os prêmios não podem mudar depois que há inscritos.');
      const dados = await this.dados(ctx, ator, e);
      await this.d.conteudos.atualizar(ctx, id, await this.conteudo(ctx, ator, e, conteudo.publicadoEm ?? this.d.relogio.agora()));
      await this.vincularCapa(ctx, ator, e.capa_anexo_id, TipoConteudo.SORTEIO, id);
      await this.d.repo.atualizar(ctx, sorteio.sorteioId, dados, iguais ? null : premios);
      await this.auditar(ctx, meta, 'sorteio.atualizar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  cancelar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<SorteioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { sorteio } = await this.travarParaGestao(ctx, ator, id);
      await this.d.repo.definirStatus(ctx, sorteio.sorteioId, StatusSorteio.CANCELADO);
      await this.notificarPessoas(ctx, ator.usuarioId, await this.d.repo.inscritos(ctx, sorteio.sorteioId), 'sorteio.cancelado', `Sorteio cancelado: ${sorteio.titulo}`, linkDe(id));
      await this.auditar(ctx, meta, 'sorteio.cancelar', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** RN-EVE-02: uma inscrição por pessoa, garantida também pelo índice único. */
  inscrever(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<SorteioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { sorteio } = await this.travarParaInscricao(ctx, ator, id);
      if (!(await this.d.repo.inscrever(ctx, sorteio.sorteioId, ator.usuarioId))) throw new ErroConflito('Você já está inscrito neste sorteio.');
      await this.auditar(ctx, meta, 'sorteio.inscrever', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  cancelarInscricao(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<SorteioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { sorteio } = await this.travarParaInscricao(ctx, ator, id);
      if (!(await this.d.repo.cancelarInscricao(ctx, sorteio.sorteioId, ator.usuarioId))) throw new ErroConflito('Você não está inscrito neste sorteio.');
      await this.auditar(ctx, meta, 'sorteio.cancelar_inscricao', id);
      return this.detalhe(ctx, ator, id);
    });
  }

  /** RN-EVE-01/03: congela os inscritos ativos, sorteia uma única vez e divulga. */
  executarSorteio(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<SorteioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo, sorteio } = await this.travarParaGestao(ctx, ator, id);
      const agora = this.d.relogio.agora();
      if (sorteio.sorteioEm > agora) throw new ErroConflito('O sorteio só pode ser executado na data marcada.');
      const ativos = await this.d.perfis.perfis(ctx, await this.d.repo.inscritos(ctx, sorteio.sorteioId));
      const congelados = ativos.map((p) => p.usuarioId).sort((a, b) => a - b);
      const registro = sortear(congelados, sorteio.premios, this.d.aleatorio ?? ((limite) => randomInt(limite)));
      await this.d.repo.gravarResultado(ctx, sorteio.sorteioId, ator.usuarioId, {
        executadoEm: agora,
        algoritmo: ALGORITMO_SORTEIO,
        inscritosHash: hashInscritos(congelados),
        inscritosCongelados: congelados,
        registro,
      });
      await this.d.repo.definirStatus(ctx, sorteio.sorteioId, StatusSorteio.REALIZADO);
      await this.auditar(ctx, meta, 'sorteio.executar', id);

      const ganhadores = registro.flatMap((p) => p.usuario_id ?? []);
      await this.notificarPessoas(ctx, null, ganhadores, 'sorteio.ganhador', `Você foi contemplado: ${sorteio.titulo}`, linkDe(id));
      await this.notificarPessoas(ctx, null, congelados.filter((u) => !ganhadores.includes(u)), 'sorteio.resultado', `Resultado disponível: ${sorteio.titulo}`, linkDe(id));
      const detalhe = await this.detalhe(ctx, ator, id);
      await this.d.feed.divulgar(ctx, {
        chave: `sorteio:${id}:resultado`,
        autorId: conteudo.autorId,
        texto: this.textoResultado(sorteio.titulo, agora, detalhe.resultado),
        imagemChave: conteudo.imagemChave,
        regra: conteudo.regra,
      });
      return detalhe;
    });
  }

  auditoria(ator: UsuarioAutenticado, id: Id): Promise<AuditoriaSorteioDto> {
    return this.executar(ator, async (ctx) => {
      const { sorteio, edita } = await this.acesso(ctx, ator, id);
      if (!edita) throw new ErroProibido();
      const r = await this.d.repo.resultado(ctx, sorteio.sorteioId);
      if (!r) throw new ErroNaoEncontrado('O sorteio ainda não foi realizado.');
      return { ...resultadoDto(r), inscritos_congelados: r.inscritosCongelados, registro_auditoria: r.registro };
    });
  }

  /** RF-NOT-08: avisa o autor do sorteio vencido e ainda não executado. */
  async lembretes(ctx: ContextoTransacao, agora: Date): Promise<LembretePrazo[]> {
    return (await this.d.repo.aExecutar(ctx, agora)).map((s) => ({
      modulo: ModuloCodigo.EVE,
      tipo: 'sorteio.executar',
      titulo: `Sorteio pronto para execução: ${s.titulo}`,
      link: linkDe(s.id),
      destinatarios: [s.autorId],
      chave: `sorteio:${s.id}:executar`,
    }));
  }

  // ---------------------------------------------------------------- internos

  private textoResultado(titulo: string, quando: Date, resultado: ResultadoSorteioDto | null): string {
    const nomes = (resultado?.ganhadores ?? []).flatMap((g) => (g.usuario ? [`${g.usuario.nome} (${g.premio_nome})`] : []));
    const lista = nomes.slice(0, MAXIMO_NOMES_FEED).join(', ');
    const resto = nomes.length > MAXIMO_NOMES_FEED ? ` e mais ${nomes.length - MAXIMO_NOMES_FEED}` : '';
    return `Resultado do sorteio ${titulo}, realizado em ${dataHora(quando)}. ${nomes.length === 0 ? 'Não houve inscritos.' : `Contemplados: ${lista}${resto}.`}`;
  }

  private premios(e: SalvarSorteioEntrada): DadosPremio[] {
    return e.premios.map((p) => ({ nome: p.nome, descricao: p.descricao ?? null, quantidade: p.quantidade }));
  }

  private async dados(ctx: ContextoTransacao, ator: UsuarioAutenticado, e: SalvarSorteioEntrada): Promise<DadosSorteio> {
    let eventoId: Id | null = null;
    if (e.evento_id) {
      await this.acessarEdicao(ctx, ator, TipoConteudo.EVENTO, e.evento_id);
      eventoId = (await this.d.eventos.buscar(ctx, e.evento_id, ator.usuarioId))?.eventoId ?? null;
    }
    return { eventoId, inscricoesAte: new Date(e.inscricoes_ate), sorteioEm: new Date(e.sorteio_em) };
  }

  private async conteudo(ctx: ContextoTransacao, ator: UsuarioAutenticado, e: SalvarSorteioEntrada, publicadoEm: Date) {
    return dadosPublicados({
      titulo: e.titulo,
      corpoHtml: e.descricao_html ? sanitizarHtml(e.descricao_html) : null,
      publicadoEm,
      imagemChave: await this.chaveCapa(ctx, ator, e.capa_anexo_id),
      regra: e.regra,
    });
  }

  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoSorteio> {
    const acesso = await this.acessar(ctx, ator, TipoConteudo.SORTEIO, id);
    const sorteio = await this.d.repo.buscar(ctx, id, ator.usuarioId);
    if (!sorteio) throw new ErroNaoEncontrado();
    return { ...acesso, sorteio };
  }

  private async travarParaGestao(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoSorteio> {
    await this.acessarEdicao(ctx, ator, TipoConteudo.SORTEIO, id);
    await this.d.repo.travar(ctx, id);
    const acesso = await this.acesso(ctx, ator, id);
    if (acesso.sorteio.status !== StatusSorteio.ABERTO) throw new ErroConflito('O sorteio já foi realizado ou cancelado.');
    return acesso;
  }

  private async travarParaInscricao(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoSorteio> {
    await this.acessar(ctx, ator, TipoConteudo.SORTEIO, id);
    await this.d.repo.travar(ctx, id);
    const acesso = await this.acesso(ctx, ator, id);
    if (!(await this.noPublico(ctx, ator, acesso.conteudo))) throw new ErroProibido();
    if (statusExibido(acesso.sorteio, this.d.relogio.agora()) !== StatusSorteio.ABERTO) throw new ErroConflito('As inscrições estão encerradas.');
    return acesso;
  }

  private async pagina(ctx: ContextoTransacao, filtro: FiltroSorteios): Promise<ResultadoPaginado<SorteioResumoDto>> {
    const { itens, total } = await this.d.repo.listar(ctx, filtro);
    return { itens: itens.map((s) => this.resumo(s)), paginacao: calcularPaginacaoMeta(filtro, total) };
  }

  private resumo(s: SorteioRegistro): SorteioResumoDto {
    return {
      id: s.id,
      titulo: s.titulo,
      evento_id: s.eventoId,
      inscricoes_ate: s.inscricoesAte.toISOString(),
      sorteio_em: s.sorteioEm.toISOString(),
      status: statusExibido(s, this.d.relogio.agora()),
      autor: s.autor,
      possui_capa: s.imagemChave !== null,
      quantidade_premios: s.premios.reduce((soma, p) => soma + p.quantidade, 0),
      total_inscritos: s.totalInscritos,
      inscrito: s.inscrito,
      premio_ganho: s.premioGanho,
    };
  }

  private async detalhe(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<SorteioDetalheDto> {
    const { conteudo, sorteio, edita } = await this.acesso(ctx, ator, id);
    const resumo = this.resumo(sorteio);
    const resultado = sorteio.status === StatusSorteio.REALIZADO ? await this.d.repo.resultado(ctx, sorteio.sorteioId) : null;
    return {
      ...resumo,
      descricao_html: conteudo.corpoHtml,
      premios: sorteio.premios.map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao, quantidade: p.quantidade, ordem: p.ordem })),
      regra: conteudo.regra,
      pode_gerenciar: edita,
      pode_inscrever: resumo.status === StatusSorteio.ABERTO && !sorteio.inscrito && (await this.noPublico(ctx, ator, conteudo)),
      resultado: resultado && resultadoDto(resultado),
    };
  }
}
