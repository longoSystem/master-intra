import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ChaveParametro,
  CONFIGURACAO_CONHECIMENTO_PADRAO,
  configuracaoConhecimentoSchema,
  ListaConhecimento,
  ModuloCodigo,
  MotivoPontuacaoConhecimento,
  OrdemConhecimento,
  StatusAprovacaoConhecimento,
  TipoConteudo,
  TipoItemConhecimento,
  TipoPendencia,
  type ArquivoConhecimentoDto,
  type AssuntoConhecimentoDto,
  type ComparacaoVersoesDto,
  type ConfiguracaoConhecimentoDto,
  type DecidirConhecimentoEntrada,
  type Id,
  type InicioConhecimentoDto,
  type ItemConhecimentoDetalheDto,
  type ItemConhecimentoResumoDto,
  type ListarConhecimentoQuery,
  type PaginacaoEntrada,
  type PaginacaoMeta,
  type PendenciaDto,
  type PontuacaoConhecimentoDto,
  type RespostaConhecimentoDto,
  type SalvarAssuntoConhecimentoEntrada,
  type SalvarItemConhecimentoEntrada,
  type SugestoesConhecimentoDto,
  type VersaoConhecimentoDetalheDto,
  type VersaoConhecimentoDto,
} from '@master-intra/contratos';
import type { ProcessadorImagem } from '../../compartilhado/arquivos/processadorImagem.js';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { lerParametro, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { destinatariosVisiveis } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { exigirAnexos, exigirUrlVideo, vincularAnexos } from '../comum/anexosConteudo.js';
import { lerImagem, type ConteudoRegistro, type DadosConteudo } from '../comum/conteudos.js';
import type { AnexoInterno } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { dadosPublicados, ServicoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import { textoDeHtml } from '../comunicados/regras.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import type {
  AprovacaoItem,
  ArquivoRegistro,
  DadosItem,
  DadosTopico,
  ItemRegistro,
  LeitorConhecimento,
  RepositorioAreas,
  RepositorioConhecimento,
  RespostaRegistro,
  VersaoRegistro,
} from './ports.js';
import { compararTextos, corpoDaVersao, diaEm, situacaoVencimento } from './regras.js';

export interface DependenciasConhecimento extends DependenciasPublicavel {
  repo: RepositorioConhecimento;
  areas: RepositorioAreas;
  parametros: RepositorioParametros;
  imagens: ProcessadorImagem;
}

interface Pagina<T> {
  itens: T[];
  paginacao: PaginacaoMeta;
}

interface AcessoItem {
  conteudo: ConteudoRegistro;
  item: ItemRegistro;
  gestor: boolean;
  autor: boolean;
  edita: boolean;
  aprova: boolean;
}

/** Entrada validada, pronta para gravar. */
interface ItemPreparado {
  titulo: string;
  pergunta: string | null;
  corpoHtml: string | null;
  dados: DadosItem;
  topicos: DadosTopico[];
  corpoVersao: string | null;
  anexos: AnexoInterno[];
  capaChave: string | null | undefined;
  resumoAlteracao: string | null;
  /** Manual e fluxo (RF-BAS-18). */
  enviarParaAprovacao: boolean | null;
}

const TIPO = TipoConteudo.ITEM_CONHECIMENTO;
const LADO_MAXIMO_CAPA = 2048;
const TOTAL_SUGESTOES = 5;
const TOTAL_INICIO = 6;
const SEM_APROVACAO: AprovacaoItem = { statusAprovacao: StatusAprovacaoConhecimento.NAO_REQUERIDA, aprovadoPorId: null, aprovadoEm: null, motivoDevolucao: null };
const linkDe = (id: Id): string => `/conhecimento/${id}`;
const iso = (d: Date | null): string | null => d?.toISOString() ?? null;
const arquivoDto = (a: ArquivoRegistro): ArquivoConhecimentoDto => ({ id: a.id, nome: a.nome, tipo_mime: a.tipoMime, tamanho_bytes: a.tamanhoBytes });
const versaoDto = (v: VersaoRegistro): VersaoConhecimentoDto => ({ numero: v.numero, titulo: v.titulo, autor: v.autor, resumo_alteracao: v.resumoAlteracao, criado_em: v.criadoEm.toISOString() });

function resumoDto(i: ItemRegistro, agora: Date): ItemConhecimentoResumoDto {
  return {
    id: i.id,
    tipo: i.tipo,
    titulo: i.titulo,
    pergunta: i.pergunta,
    autor: i.autor,
    assunto: i.assunto,
    area: i.area,
    palavras_relacionadas: i.palavrasRelacionadas,
    status_aprovacao: i.statusAprovacao,
    situacao_vencimento: situacaoVencimento(i.venceEm, agora),
    vence_em: i.venceEm,
    possui_capa: i.imagemChave !== null,
    total_respostas: i.totalRespostas,
    possui_melhor_resposta: i.possuiMelhorResposta,
    total_visualizacoes: i.totalVisualizacoes,
    arquivado: i.arquivadoEm !== null,
    publicado_em: iso(i.publicadoEm),
    criado_em: i.criadoEm.toISOString(),
  };
}

export class ServicoConhecimento extends ServicoPublicavel<DependenciasConhecimento> {
  constructor(d: DependenciasConhecimento) {
    super(d, ModuloCodigo.BAS, 'itens_conhecimento');
  }

  // ---------------------------------------------------------------- assuntos e configuração

  assuntos(ator: UsuarioAutenticado): Promise<AssuntoConhecimentoDto[]> {
    return this.executar(ator, (ctx) => this.d.repo.listarAssuntos(ctx));
  }

  salvarAssunto(ator: UsuarioAutenticado, id: Id | null, e: SalvarAssuntoConhecimentoEntrada, meta: MetadadosRequisicao): Promise<AssuntoConhecimentoDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      if (id !== null) await this.exigirAssunto(ctx, id);
      const ativos = await this.d.perfis.perfis(ctx, e.especialistas_ids);
      if (ativos.length !== e.especialistas_ids.length) throw new ErroValidacao(undefined, { especialistas_ids: ['Há pessoas inválidas ou inativas'] });
      const salvo = await this.d.repo.salvarAssunto(ctx, id, e);
      if (salvo === null) throw new ErroConflito('Já existe um assunto com este nome.');
      await this.auditar(ctx, meta, id === null ? 'assunto_conhecimento.criar' : 'assunto_conhecimento.editar', salvo, 'assuntos_conhecimento');
      return this.exigirAssunto(ctx, salvo);
    });
  }

  excluirAssunto(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      await this.exigirAssunto(ctx, id);
      await this.d.repo.excluirAssunto(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'assunto_conhecimento.excluir', id, 'assuntos_conhecimento');
    });
  }

  configuracao(ator: UsuarioAutenticado): Promise<ConfiguracaoConhecimentoDto> {
    return this.executar(ator, (ctx) => this.config(ctx));
  }

  salvarConfiguracao(ator: UsuarioAutenticado, e: ConfiguracaoConhecimentoDto, meta: MetadadosRequisicao): Promise<ConfiguracaoConhecimentoDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      await this.d.parametros.salvar(ctx, ChaveParametro.BASE_CONHECIMENTO, e);
      await this.auditar(ctx, meta, 'conhecimento.configurar', ator.empresaId, 'parametros_empresa');
      return e;
    });
  }

  // ---------------------------------------------------------------- consulta

  inicio(ator: UsuarioAutenticado): Promise<InicioConhecimentoDto> {
    return this.executar(ator, async (ctx) => {
      const quem = await this.quemLe(ctx, ator);
      const base = { ...quem, pagina: 1, por_pagina: TOTAL_INICIO, arquivados: false };
      const recentes = await this.d.repo.listar(ctx, { ...base, ordem: OrdemConhecimento.RECENTES });
      const acessados = await this.d.repo.listar(ctx, { ...base, ordem: OrdemConhecimento.MAIS_ACESSADOS });
      const resumo = (i: ItemRegistro): ItemConhecimentoResumoDto => resumoDto(i, quem.agora);
      return {
        assuntos_populares: await this.d.repo.assuntosPopulares(ctx, quem, 8),
        totais_por_tipo: await this.d.repo.totaisPorTipo(ctx, quem),
        recentes: recentes.itens.map(resumo),
        mais_acessados: acessados.itens.map(resumo),
        meus_pontos: await this.d.repo.pontosDe(ctx, ator.usuarioId),
      };
    });
  }

  listar(ator: UsuarioAutenticado, q: ListarConhecimentoQuery): Promise<Pagina<ItemConhecimentoResumoDto>> {
    if (q.lista === ListaConhecimento.EM_APROVACAO) this.exigirAcao(ator, AcaoPermissao.APROVAR);
    return this.executar(ator, async (ctx) => {
      const quem = await this.quemLe(ctx, ator);
      const { itens, total } = await this.d.repo.listar(ctx, { ...q, ...quem });
      return { itens: itens.map((i) => resumoDto(i, quem.agora)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  sugerir(ator: UsuarioAutenticado, termo: string): Promise<SugestoesConhecimentoDto> {
    return this.executar(ator, async (ctx) => {
      const quem = await this.quemLe(ctx, ator);
      return { itens: (await this.d.repo.sugerir(ctx, quem, termo, TOTAL_SUGESTOES)).map((i) => resumoDto(i, quem.agora)) };
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<ItemConhecimentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acessarItem(ctx, ator, id);
      if (acesso.conteudo.status === 'PUBLICADO') await this.d.anexos.registrarVisualizacao(ctx, id, ator.usuarioId, this.d.relogio.agora());
      return this.detalhe(ctx, ator, acesso);
    });
  }

  capa(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { conteudo } = await this.acessarItem(ctx, ator, id);
      return lerImagem(conteudo.imagemChave === null ? null : await this.d.conteudos.anexoPorChave(ctx, conteudo.imagemChave), this.d.armazenamento);
    });
  }

  arquivo(ator: UsuarioAutenticado, id: Id, anexoId: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { item, edita, aprova } = await this.acessarItem(ctx, ator, id);
      const vinculados = await this.d.repo.arquivosVinculados(ctx, id);
      // Arquivo fora da versão atual (histórico) só para quem edita ou aprova.
      const atuais = await this.arquivosAtuais(ctx, item, vinculados);
      if (!(edita || aprova ? vinculados : atuais).some((a) => a.id === anexoId)) throw new ErroNaoEncontrado('Arquivo não encontrado.');
      return lerImagem(await this.d.anexos.buscarAnexo(ctx, anexoId), this.d.armazenamento);
    });
  }

  // ---------------------------------------------------------------- edição

  criar(ator: UsuarioAutenticado, e: SalvarItemConhecimentoEntrada, meta: MetadadosRequisicao): Promise<ItemConhecimentoDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const p = await this.preparar(ctx, ator, e, null);
      const sugestoes = e.tipo === TipoItemConhecimento.PERGUNTA ? await this.d.repo.sugerir(ctx, await this.quemLe(ctx, ator), e.pergunta, TOTAL_SUGESTOES) : [];
      if (e.tipo === TipoItemConhecimento.PERGUNTA && sugestoes.length > 0 && !e.nenhuma_solucao_serviu)
        throw new ErroConflito('Há conteúdos que podem responder à pergunta. Confirme que nenhuma solução serviu para publicá-la.');

      const id = await this.d.conteudos.criar(ctx, TIPO, ator.usuarioId, this.dadosConteudo(p, e.regra, agora));
      const itemId = await this.d.repo.criar(ctx, id, e.tipo, { ...p.dados, ...this.aprovacaoInicial(p) });
      await vincularAnexos(this.d.conteudos, ctx, ator, p.anexos, TIPO, id);
      if (p.capaChave && e.tipo === TipoItemConhecimento.FLUXO) await this.vincularCapa(ctx, ator, e.capa_anexo_id, TIPO, id);
      if (p.topicos.length > 0) await this.d.repo.gravarTopicos(ctx, itemId, p.topicos);
      await this.gravarVersao(ctx, ator, itemId, 1, p);
      const novos = await this.compartilhar(ctx, ator.usuarioId, itemId, e);
      if (e.tipo === TipoItemConhecimento.PERGUNTA)
        await this.d.repo.registrarSemSolucao(ctx, { usuarioId: ator.usuarioId, termo: e.pergunta, totalSugestoes: sugestoes.length, itemId });
      await this.auditar(ctx, meta, 'conhecimento.criar', id);

      const acesso = await this.acessarItem(ctx, ator, id);
      if (p.enviarParaAprovacao === null) await this.aoPublicar(ctx, acesso, novos, true);
      return this.detalhe(ctx, ator, acesso);
    });
  }

  editar(ator: UsuarioAutenticado, id: Id, e: SalvarItemConhecimentoEntrada, meta: MetadadosRequisicao): Promise<ItemConhecimentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo, item } = await this.acessarEdicaoItem(ctx, ator, id);
      if (item.tipo !== e.tipo) throw new ErroValidacao(undefined, { tipo: ['O tipo do conteúdo não pode mudar'] });
      const anteriores = await this.arquivosAtuais(ctx, item, await this.d.repo.arquivosVinculados(ctx, id));
      const p = await this.preparar(ctx, ator, e, item);

      const atual = await this.d.repo.versao(ctx, item.itemId, item.versaoAtual);
      const mudou = !atual || atual.titulo !== p.titulo || atual.corpoHtml !== p.corpoVersao || (atual.anexo?.id ?? null) !== p.dados.anexoId || atual.url !== p.dados.url;
      await this.d.conteudos.atualizar(ctx, id, this.dadosConteudo(p, e.regra, conteudo.publicadoEm ?? this.d.relogio.agora()));
      await this.d.repo.atualizar(ctx, item.itemId, { ...p.dados, ...this.aprovacaoInicial(p) });
      await vincularAnexos(this.d.conteudos, ctx, ator, p.anexos, TIPO, id);
      if (p.capaChave && e.tipo === TipoItemConhecimento.FLUXO) await this.vincularCapa(ctx, ator, e.capa_anexo_id, TIPO, id);
      if (item.tipo === TipoItemConhecimento.MANUAL) await this.d.repo.gravarTopicos(ctx, item.itemId, p.topicos);
      if (mudou) await this.gravarVersao(ctx, ator, item.itemId, item.versaoAtual + 1, p);
      // O anexo principal substituído fica no histórico de versões; os demais são descartados.
      const mantidos = new Set([...p.anexos.map((a) => a.id), item.anexo?.id]);
      for (const a of anteriores) if (!mantidos.has(a.id)) await this.d.anexos.excluirAnexo(ctx, a.id, this.d.relogio.agora());
      const novos = await this.compartilhar(ctx, conteudo.autorId, item.itemId, e);
      await this.auditar(ctx, meta, 'conhecimento.editar', id);

      const acesso = await this.acessarItem(ctx, ator, id);
      if (p.enviarParaAprovacao === null) await this.aoPublicar(ctx, acesso, novos, false);
      return this.detalhe(ctx, ator, acesso);
    });
  }

  /** Aprova e publica, ou devolve com motivo (RF-BAS-18). */
  decidir(ator: UsuarioAutenticado, id: Id, e: DecidirConhecimentoEntrada, meta: MetadadosRequisicao): Promise<ItemConhecimentoDetalheDto> {
    this.exigirAcao(ator, AcaoPermissao.APROVAR);
    return this.executar(ator, async (ctx) => {
      const { conteudo, item, aprova } = await this.acessarItem(ctx, ator, id);
      if (item.statusAprovacao !== StatusAprovacaoConhecimento.EM_APROVACAO) throw new ErroConflito('O conteúdo não está aguardando aprovação.');
      if (!aprova) throw new ErroProibido('Quem escreveu a versão não pode aprová-la.');
      const agora = this.d.relogio.agora();
      if (!e.aprovar) {
        await this.d.repo.definirAprovacao(ctx, item.itemId, { statusAprovacao: StatusAprovacaoConhecimento.DEVOLVIDO, aprovadoPorId: null, aprovadoEm: null, motivoDevolucao: e.motivo ?? null });
        await this.notificarPessoas(ctx, ator.usuarioId, [conteudo.autorId], 'conhecimento.devolvido', `Conteúdo devolvido para ajustes: ${conteudo.titulo}`, linkDe(id));
      } else {
        if (item.venceEm !== null && item.venceEm <= diaLocal(agora)) throw new ErroConflito('O vencimento informado já passou. Devolva para atualização.');
        await this.d.repo.definirAprovacao(ctx, item.itemId, { statusAprovacao: StatusAprovacaoConhecimento.APROVADO, aprovadoPorId: ator.usuarioId, aprovadoEm: agora, motivoDevolucao: null });
        await this.d.conteudos.atualizar(ctx, id, dadosPublicados({ titulo: conteudo.titulo, resumo: conteudo.resumo, corpoHtml: conteudo.corpoHtml, publicadoEm: agora, regra: conteudo.regra }));
        await this.notificarPessoas(ctx, ator.usuarioId, [conteudo.autorId], 'conhecimento.aprovado', `Conteúdo aprovado: ${conteudo.titulo}`, linkDe(id));
      }
      await this.auditar(ctx, meta, e.aprovar ? 'conhecimento.aprovar' : 'conhecimento.devolver', id);
      if (!e.aprovar) return this.detalhe(ctx, ator, { conteudo, item: await this.exigirItem(ctx, id), gestor: false, autor: false, edita: false, aprova: true });

      const publicado = await this.acessoPublicado(ctx, ator, id);
      await this.aoPublicar(ctx, publicado, (await this.d.repo.compartilhados(ctx, item.itemId)).map((u) => u.id), true);
      return this.detalhe(ctx, ator, publicado);
    });
  }

  /** O autor confirma que o conteúdo segue válido (RN-BAS-01). */
  revisar(ator: UsuarioAutenticado, id: Id, venceEm: string | null, meta: MetadadosRequisicao): Promise<ItemConhecimentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo, item } = await this.acessarEdicaoItem(ctx, ator, id);
      if (item.tipo === TipoItemConhecimento.PERGUNTA || conteudo.status !== 'PUBLICADO') throw new ErroConflito('Só conteúdo publicado pode ser revisado.');
      this.exigirVencimentoFuturo(venceEm);
      await this.d.repo.revisar(ctx, item.itemId, venceEm, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'conhecimento.revisar', id);
      return this.detalhe(ctx, ator, await this.acessarItem(ctx, ator, id));
    });
  }

  arquivar(ator: UsuarioAutenticado, id: Id, arquivar: boolean, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicaoItem(ctx, ator, id);
      await this.d.anexos.definirArquivado(ctx, id, arquivar ? this.d.relogio.agora() : null);
      await this.auditar(ctx, meta, arquivar ? 'conhecimento.arquivar' : 'conhecimento.desarquivar', id);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.acessarEdicaoItem(ctx, ator, id);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'conhecimento.excluir', id);
    });
  }

  // ---------------------------------------------------------------- versões (RF-BAS-17)

  versoes(ator: UsuarioAutenticado, id: Id, q: PaginacaoEntrada): Promise<Pagina<VersaoConhecimentoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.versoes(ctx, (await this.acessarHistorico(ctx, ator, id)).itemId, q);
      return { itens: itens.map(versaoDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  versao(ator: UsuarioAutenticado, id: Id, numero: number): Promise<VersaoConhecimentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const v = await this.exigirVersao(ctx, (await this.acessarHistorico(ctx, ator, id)).itemId, numero);
      return { ...versaoDto(v), corpo_html: v.corpoHtml, url: v.url, anexo: v.anexo && arquivoDto(v.anexo) };
    });
  }

  compararVersoes(ator: UsuarioAutenticado, id: Id, de: number, ate: number): Promise<ComparacaoVersoesDto> {
    return this.executar(ator, async (ctx) => {
      const { itemId } = await this.acessarHistorico(ctx, ator, id);
      const antes = await this.exigirVersao(ctx, itemId, de);
      const depois = await this.exigirVersao(ctx, itemId, ate);
      return {
        de: versaoDto(antes),
        ate: versaoDto(depois),
        titulo_alterado: antes.titulo !== depois.titulo,
        arquivo_alterado: antes.anexo?.id !== depois.anexo?.id || antes.url !== depois.url,
        linhas: compararTextos(antes.corpoHtml, depois.corpoHtml),
      };
    });
  }

  // ---------------------------------------------------------------- respostas (RF-BAS-05/06)

  respostas(ator: UsuarioAutenticado, id: Id, q: PaginacaoEntrada): Promise<Pagina<RespostaConhecimentoDto>> {
    return this.executar(ator, async (ctx) => {
      const { item, gestor } = await this.acessarPergunta(ctx, ator, id);
      const { itens, total } = await this.d.repo.respostas(ctx, item.itemId, q);
      return { itens: itens.map((r) => this.respostaDto(r, ator, gestor)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  responder(ator: UsuarioAutenticado, id: Id, corpo: string, meta: MetadadosRequisicao): Promise<RespostaConhecimentoDto> {
    this.exigirAcao(ator, AcaoPermissao.CRIAR);
    return this.executar(ator, async (ctx) => {
      const { conteudo, item, gestor } = await this.acessarPergunta(ctx, ator, id);
      if (conteudo.arquivadoEm !== null) throw new ErroConflito('A pergunta está arquivada.');
      const respostaId = await this.d.repo.responder(ctx, item.itemId, ator.usuarioId, this.corpoObrigatorio(corpo, 'corpo_html'));
      await this.pontuar(ctx, ator.usuarioId, item.itemId, MotivoPontuacaoConhecimento.RESPOSTA, respostaId);
      await this.notificarPessoas(ctx, ator.usuarioId, [conteudo.autorId], 'conhecimento.resposta', `Nova resposta: ${conteudo.titulo}`, linkDe(id));
      await this.auditar(ctx, meta, 'conhecimento.responder', respostaId, 'respostas_conhecimento');
      return this.respostaDto(await this.exigirResposta(ctx, item.itemId, respostaId), ator, gestor);
    });
  }

  marcarMelhor(ator: UsuarioAutenticado, id: Id, respostaId: Id, meta: MetadadosRequisicao): Promise<RespostaConhecimentoDto> {
    return this.executar(ator, async (ctx) => {
      const { conteudo, item, gestor, autor } = await this.acessarPergunta(ctx, ator, id);
      if (!autor) throw new ErroProibido('Só quem perguntou escolhe a melhor resposta.');
      const resposta = await this.exigirResposta(ctx, item.itemId, respostaId);
      if (!resposta.melhor) {
        const anterior = await this.d.repo.melhorResposta(ctx, item.itemId);
        if (anterior) {
          await this.d.repo.definirMelhor(ctx, anterior.id, null);
          await this.d.repo.estornar(ctx, anterior.id, [MotivoPontuacaoConhecimento.MELHOR_RESPOSTA]);
        }
        await this.d.repo.definirMelhor(ctx, respostaId, this.d.relogio.agora());
        await this.pontuar(ctx, resposta.autor.id, item.itemId, MotivoPontuacaoConhecimento.MELHOR_RESPOSTA, respostaId);
        await this.notificarPessoas(ctx, ator.usuarioId, [resposta.autor.id], 'conhecimento.melhor_resposta', `Sua resposta foi escolhida: ${conteudo.titulo}`, linkDe(id));
        await this.auditar(ctx, meta, 'conhecimento.melhor_resposta', respostaId, 'respostas_conhecimento');
      }
      return this.respostaDto({ ...resposta, melhor: true }, ator, gestor);
    });
  }

  excluirResposta(ator: UsuarioAutenticado, id: Id, respostaId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const { item, gestor } = await this.acessarPergunta(ctx, ator, id);
      const resposta = await this.exigirResposta(ctx, item.itemId, respostaId);
      if (!gestor && resposta.autor.id !== ator.usuarioId) throw new ErroProibido();
      if (resposta.melhor) await this.d.repo.definirMelhor(ctx, respostaId, null);
      await this.d.repo.excluirResposta(ctx, respostaId, this.d.relogio.agora());
      await this.d.repo.estornar(ctx, respostaId, [MotivoPontuacaoConhecimento.RESPOSTA, MotivoPontuacaoConhecimento.MELHOR_RESPOSTA]);
      await this.auditar(ctx, meta, 'conhecimento.excluir_resposta', respostaId, 'respostas_conhecimento');
    });
  }

  ranking(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<Pagina<PontuacaoConhecimentoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.ranking(ctx, q);
      return { itens, paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  // ---------------------------------------------------------------- pendências e prazos

  /** Vencidos e devolvidos do autor, mais a fila de quem aprova (RF-BAS-14, RN-BAS-01). */
  pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) => {
      const quem = await this.quemLe(ctx, ator);
      const pendencia = (id: Id, titulo: string, prazo: string | null = null): PendenciaDto => ({ tipo: TipoPendencia.CONHECIMENTO, id, titulo, prazo, link: linkDe(id) });
      const vencidos = await this.d.repo.vencimentos(ctx, diaEm(quem.agora, -1), ator.usuarioId);
      const devolvidos = await this.d.repo.devolvidos(ctx, ator.usuarioId);
      const fila = this.pode(ator, AcaoPermissao.APROVAR)
        ? (await this.d.repo.listar(ctx, { ...quem, lista: ListaConhecimento.EM_APROVACAO, arquivados: false, ordem: OrdemConhecimento.RECENTES, pagina: 1, por_pagina: 50 })).itens.filter((i) => i.autor.id !== ator.usuarioId)
        : [];
      return [
        ...vencidos.map((v) => pendencia(v.id, `Revisar conteúdo vencido: ${v.titulo}`, `${v.venceEm}T12:00:00.000Z`)),
        ...devolvidos.map((i) => pendencia(i.id, `Ajustar conteúdo devolvido: ${i.titulo}`)),
        ...fila.map((i) => pendencia(i.id, `Aprovar: ${i.titulo}`)),
      ];
    });
  }

  /** RF-BAS-16: avisa o autor antes do vencimento e de novo quando vence. */
  async lembretes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]> {
    const hoje = diaLocal(agora);
    return (await this.d.repo.vencimentos(ctx, diaLocal(limite))).map((v) => {
      const vencido = v.venceEm < hoje;
      return {
        modulo: ModuloCodigo.BAS,
        tipo: vencido ? 'conhecimento.vencido' : 'conhecimento.a_vencer',
        titulo: vencido ? `Conteúdo vencido, revise: ${v.titulo}` : `Conteúdo perto do vencimento: ${v.titulo}`,
        link: linkDe(v.id),
        destinatarios: [v.autorId],
        chave: `conhecimento:${v.id}:${v.venceEm}:${vencido ? 'vencido' : 'a_vencer'}`,
      };
    });
  }

  // ---------------------------------------------------------------- internos

  private config(ctx: ContextoTransacao): Promise<ConfiguracaoConhecimentoDto> {
    return lerParametro(this.d.parametros, ctx, ChaveParametro.BASE_CONHECIMENTO, configuracaoConhecimentoSchema, CONFIGURACAO_CONHECIMENTO_PADRAO);
  }

  private async quemLe(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<LeitorConhecimento> {
    return { leitor: await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora: this.d.relogio.agora() };
  }

  private async exigirItem(ctx: ContextoTransacao, id: Id): Promise<ItemRegistro> {
    const item = await this.d.repo.buscar(ctx, id);
    if (!item) throw new ErroNaoEncontrado();
    return item;
  }

  /** Acesso comum dos publicáveis, mais quem aprova enquanto o item está na fila. */
  private async acessarItem(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoItem> {
    const item = await this.exigirItem(ctx, id);
    const aprova = await this.podeAprovar(ctx, ator, item);
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    if (aprova && !gestor) {
      const conteudo = await this.d.conteudos.buscar(ctx, TIPO, id);
      if (!conteudo) throw new ErroNaoEncontrado();
      return { conteudo, item, gestor: false, autor: false, edita: false, aprova };
    }
    return { ...(await this.acessar(ctx, ator, TIPO, id)), item, aprova };
  }

  /** Quem aprovou segue vendo o resultado mesmo fora do público. */
  private async acessoPublicado(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoItem> {
    const conteudo = await this.d.conteudos.buscar(ctx, TIPO, id);
    if (!conteudo) throw new ErroNaoEncontrado();
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    return { conteudo, item: await this.exigirItem(ctx, id), gestor, autor: false, edita: gestor, aprova: false };
  }

  private async podeAprovar(ctx: ContextoTransacao, ator: UsuarioAutenticado, item: ItemRegistro): Promise<boolean> {
    if (item.statusAprovacao !== StatusAprovacaoConhecimento.EM_APROVACAO || !this.pode(ator, AcaoPermissao.APROVAR) || item.autor.id === ator.usuarioId) return false;
    return (await this.d.repo.versao(ctx, item.itemId, item.versaoAtual))?.autor.id !== ator.usuarioId;
  }

  private async acessarEdicaoItem(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoItem> {
    const acesso = await this.acessarItem(ctx, ator, id);
    if (!acesso.edita) throw new ErroProibido();
    return acesso;
  }

  /** O histórico pode conter versões nunca aprovadas: fica com quem edita ou aprova. */
  private async acessarHistorico(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ItemRegistro> {
    const { item, edita, aprova } = await this.acessarItem(ctx, ator, id);
    if (!edita && !aprova && !this.pode(ator, AcaoPermissao.APROVAR)) throw new ErroProibido();
    return item;
  }

  private async acessarPergunta(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoItem> {
    const acesso = await this.acessarItem(ctx, ator, id);
    if (acesso.item.tipo !== TipoItemConhecimento.PERGUNTA) throw new ErroNaoEncontrado();
    return acesso;
  }

  private async exigirVersao(ctx: ContextoTransacao, itemId: Id, numero: number): Promise<VersaoRegistro> {
    const v = await this.d.repo.versao(ctx, itemId, numero);
    if (!v) throw new ErroNaoEncontrado('Versão não encontrada.');
    return v;
  }

  private async exigirResposta(ctx: ContextoTransacao, itemId: Id, id: Id): Promise<RespostaRegistro> {
    const r = await this.d.repo.resposta(ctx, itemId, id);
    if (!r) throw new ErroNaoEncontrado('Resposta não encontrada.');
    return r;
  }

  private async exigirAssunto(ctx: ContextoTransacao, id: Id): Promise<AssuntoConhecimentoDto> {
    const assunto = (await this.d.repo.listarAssuntos(ctx)).find((a) => a.id === id);
    if (!assunto) throw new ErroNaoEncontrado('Assunto não encontrado.');
    return assunto;
  }

  private exigirVencimentoFuturo(venceEm: string | null): void {
    if (venceEm !== null && venceEm <= diaLocal(this.d.relogio.agora())) throw new ErroValidacao(undefined, { vence_em: ['O vencimento deve ser posterior à publicação'] });
  }

  private corpoObrigatorio(html: string, campo: string): string {
    const limpo = sanitizarHtml(html);
    if (textoDeHtml(limpo) === '' && !limpo.includes('<img')) throw new ErroValidacao(undefined, { [campo]: ['Escreva o conteúdo'] });
    return limpo;
  }

  private async preparar(ctx: ContextoTransacao, ator: UsuarioAutenticado, e: SalvarItemConhecimentoEntrada, atual: ItemRegistro | null): Promise<ItemPreparado> {
    const opcional = (html: string | null | undefined): string | null => (html ? sanitizarHtml(html) : null);
    const config = await this.config(ctx);
    if (e.assunto_id && !(await this.d.repo.listarAssuntos(ctx)).some((a) => a.id === e.assunto_id)) throw new ErroValidacao(undefined, { assunto_id: ['Assunto inválido'] });
    if (e.tipo === TipoItemConhecimento.PERGUNTA) {
      return {
        titulo: e.pergunta.length > 200 ? `${e.pergunta.slice(0, 199)}…` : e.pergunta,
        pergunta: e.pergunta,
        corpoHtml: opcional(e.detalhes_html),
        corpoVersao: opcional(e.detalhes_html),
        dados: { assuntoId: e.assunto_id ?? null, areaId: null, palavrasRelacionadas: e.palavras_relacionadas, anexoId: null, url: null, venceEm: null },
        topicos: [],
        anexos: [],
        capaChave: undefined,
        resumoAlteracao: null,
        enviarParaAprovacao: null,
      };
    }

    if (!(await this.d.areas.existeArea(ctx, e.area_id))) throw new ErroValidacao(undefined, { area_id: ['Área inválida'] });
    const venceEm = e.vence_em ?? null;
    this.exigirVencimentoFuturo(venceEm);
    const alvo = { tipo: TIPO, conteudoId: atual?.id ?? null, limiteBytes: config.limite_upload_mb * 1_048_576 };
    const exigir = (ids: readonly Id[], campo: string): Promise<AnexoInterno[]> => exigirAnexos(this.d.anexos, ctx, ator, ids, { ...alvo, campo });
    const base = { titulo: e.titulo, pergunta: null, topicos: [], capaChave: undefined, resumoAlteracao: e.resumo_alteracao ?? null, enviarParaAprovacao: null };
    const dados: DadosItem = { assuntoId: e.assunto_id, areaId: e.area_id, palavrasRelacionadas: [], anexoId: null, url: null, venceEm };

    switch (e.tipo) {
      case TipoItemConhecimento.ARTIGO: {
        const corpoHtml = this.corpoObrigatorio(e.corpo_html, 'corpo_html');
        return { ...base, corpoHtml, corpoVersao: corpoHtml, dados, anexos: await exigir(e.anexos_ids, 'anexos_ids') };
      }
      case TipoItemConhecimento.VIDEO: {
        const corpoHtml = opcional(e.descricao_html);
        return { ...base, corpoHtml, corpoVersao: corpoHtml, dados: { ...dados, url: exigirUrlVideo(e.url, config.hosts_video) }, anexos: [] };
      }
      case TipoItemConhecimento.MANUAL: {
        const corpoHtml = opcional(e.descricao_html);
        const topicos: DadosTopico[] = e.topicos.map((t) => ({ titulo: t.titulo, corpoHtml: opcional(t.corpo_html), arquivosIds: t.arquivos_ids }));
        const anexos = await exigir([e.anexo_id], 'anexo_id');
        const dosTopicos = await exigir(e.topicos.flatMap((t) => t.arquivos_ids), 'topicos');
        const nomes = new Map(dosTopicos.map((a) => [a.id, { id: a.id, nome: a.nome_original, tipoMime: a.mime_real, tamanhoBytes: a.tamanho_bytes }]));
        const corpoVersao = corpoDaVersao(corpoHtml, topicos.map((t) => ({ titulo: t.titulo, corpoHtml: t.corpoHtml, arquivos: t.arquivosIds.flatMap((id) => nomes.get(id) ?? []) })));
        return { ...base, corpoHtml, corpoVersao, topicos, dados: { ...dados, anexoId: e.anexo_id }, anexos: [...anexos, ...dosTopicos], enviarParaAprovacao: e.enviar_para_aprovacao };
      }
      case TipoItemConhecimento.FLUXO: {
        if (atual === null && e.capa_anexo_id === undefined) throw new ErroValidacao(undefined, { capa_anexo_id: ['Envie a imagem do fluxo'] });
        const corpoHtml = opcional(e.descricao_html);
        const capaChave = await this.chaveCapa(ctx, ator, e.capa_anexo_id);
        if (capaChave) await this.exigirImagemDoFluxo(capaChave);
        return {
          ...base,
          corpoHtml,
          corpoVersao: corpoHtml,
          capaChave,
          dados: { ...dados, anexoId: e.anexo_id ?? null, url: e.url ?? null },
          anexos: await exigir(e.anexo_id ? [e.anexo_id] : [], 'anexo_id'),
          enviarParaAprovacao: e.enviar_para_aprovacao,
        };
      }
    }
  }

  private async exigirImagemDoFluxo(chave: string): Promise<void> {
    const imagem = await this.d.imagens.processar(await this.d.armazenamento.ler(chave)).catch(() => null);
    if (!imagem || !['image/jpeg', 'image/png'].includes(imagem.tipoMime) || imagem.largura > LADO_MAXIMO_CAPA || imagem.altura > LADO_MAXIMO_CAPA)
      throw new ErroValidacao(undefined, { capa_anexo_id: [`Use JPEG ou PNG de até ${LADO_MAXIMO_CAPA}x${LADO_MAXIMO_CAPA}`] });
  }

  /** O que exige aprovação fica fora do ar até a decisão, inclusive ao editar algo já publicado. */
  private dadosConteudo(p: ItemPreparado, regra: DadosConteudo['regra'], publicadoEm: Date): DadosConteudo {
    const dados = dadosPublicados({ titulo: p.titulo, resumo: p.pergunta, corpoHtml: p.corpoHtml, publicadoEm, imagemChave: p.capaChave, regra });
    return p.enviarParaAprovacao === null ? dados : { ...dados, status: 'RASCUNHO', publicadoEm: null };
  }

  private aprovacaoInicial(p: ItemPreparado): AprovacaoItem {
    if (p.enviarParaAprovacao === null) return SEM_APROVACAO;
    return { ...SEM_APROVACAO, statusAprovacao: p.enviarParaAprovacao ? StatusAprovacaoConhecimento.EM_APROVACAO : StatusAprovacaoConhecimento.RASCUNHO };
  }

  private gravarVersao(ctx: ContextoTransacao, ator: UsuarioAutenticado, itemId: Id, numero: number, p: ItemPreparado): Promise<void> {
    return this.d.repo.criarVersao(ctx, itemId, numero, {
      titulo: p.titulo,
      corpoHtml: p.corpoVersao,
      anexoId: p.dados.anexoId,
      url: p.dados.url,
      autorId: ator.usuarioId,
      resumoAlteracao: p.resumoAlteracao,
    });
  }

  /** Compartilhar não amplia o público: só aceita quem já enxerga o conteúdo (RN-GER-02). Devolve os novos. */
  private async compartilhar(ctx: ContextoTransacao, autorId: Id, itemId: Id, e: SalvarItemConhecimentoEntrada): Promise<Id[]> {
    const ids = e.compartilhado_com_ids;
    const perfis = ids.length === 0 ? [] : await this.d.perfis.perfis(ctx, ids);
    const noPublico = perfis.filter((p) => this.d.visibilidade.visivel(e.regra, p, { autorId }));
    if (noPublico.length !== ids.length) throw new ErroValidacao(undefined, { compartilhado_com_ids: ['Há pessoas fora do público definido'] });
    const antes = new Set((await this.d.repo.compartilhados(ctx, itemId)).map((u) => u.id));
    await this.d.repo.gravarCompartilhados(ctx, itemId, ids);
    return ids.filter((id) => !antes.has(id));
  }

  /** Pontos da contribuição e avisos; `estreia` = primeira publicação ou nova aprovação. */
  private async aoPublicar(ctx: ContextoTransacao, { conteudo, item }: AcessoItem, compartilhadosNovos: readonly Id[], estreia: boolean): Promise<void> {
    await this.notificarPessoas(ctx, conteudo.autorId, compartilhadosNovos, 'conhecimento.compartilhado', `Compartilharam com você: ${conteudo.titulo}`, linkDe(item.id));
    if (!estreia) return;
    const motivo = { PERGUNTA: MotivoPontuacaoConhecimento.PERGUNTA, ARTIGO: MotivoPontuacaoConhecimento.ARTIGO, MANUAL: MotivoPontuacaoConhecimento.MANUAL, VIDEO: null, FLUXO: null }[item.tipo];
    if (motivo !== null) await this.pontuar(ctx, conteudo.autorId, item.itemId, motivo, null);
    if (item.tipo === TipoItemConhecimento.PERGUNTA && item.assunto !== null) {
      const especialistas = (await this.exigirAssunto(ctx, item.assunto.id)).especialistas.map((u) => u.id);
      const destinatarios = especialistas.length === 0 ? [] : destinatariosVisiveis(this.d.visibilidade, conteudo.regra, await this.d.perfis.perfis(ctx, especialistas));
      await this.notificarPessoas(ctx, conteudo.autorId, destinatarios, 'conhecimento.pergunta', `Nova pergunta: ${conteudo.titulo}`, linkDe(item.id));
    }
  }

  private async pontuar(ctx: ContextoTransacao, usuarioId: Id, itemId: Id, motivo: MotivoPontuacaoConhecimento, respostaId: Id | null): Promise<void> {
    const pontos = (await this.config(ctx)).pontos[motivo];
    if (pontos > 0) await this.d.repo.pontuar(ctx, { usuarioId, itemId, respostaId, motivo, pontos });
  }

  private async arquivosAtuais(ctx: ContextoTransacao, item: ItemRegistro, vinculados: readonly ArquivoRegistro[]): Promise<ArquivoRegistro[]> {
    if (item.tipo === TipoItemConhecimento.ARTIGO) return [...vinculados];
    const topicos = item.tipo === TipoItemConhecimento.MANUAL ? await this.d.repo.topicos(ctx, item.itemId) : [];
    return [...(item.anexo ? [item.anexo] : []), ...topicos.flatMap((t) => t.arquivos)];
  }

  private respostaDto(r: RespostaRegistro, ator: UsuarioAutenticado, gestor: boolean): RespostaConhecimentoDto {
    return { id: r.id, autor: r.autor, corpo_html: r.corpoHtml, melhor: r.melhor, criado_em: r.criadoEm.toISOString(), pode_excluir: gestor || r.autor.id === ator.usuarioId };
  }

  private async detalhe(ctx: ContextoTransacao, ator: UsuarioAutenticado, { conteudo, item, autor, edita, aprova }: AcessoItem): Promise<ItemConhecimentoDetalheDto> {
    const interno = edita || aprova;
    const topicos = item.tipo === TipoItemConhecimento.MANUAL ? await this.d.repo.topicos(ctx, item.itemId) : [];
    const anexos = item.tipo === TipoItemConhecimento.ARTIGO ? await this.d.repo.arquivosVinculados(ctx, item.id) : item.anexo ? [item.anexo] : [];
    return {
      ...resumoDto(item, this.d.relogio.agora()),
      corpo_html: item.corpoHtml,
      url: item.url,
      anexos: anexos.map(arquivoDto),
      topicos: topicos.map((t) => ({ id: t.id, titulo: t.titulo, corpo_html: t.corpoHtml, arquivos: t.arquivos.map(arquivoDto) })),
      versao_atual: item.versaoAtual,
      revisado_em: iso(item.revisadoEm),
      aprovado_por: item.aprovadoPor,
      motivo_devolucao: interno ? item.motivoDevolucao : null,
      regra: interno ? conteudo.regra : null,
      compartilhado_com: interno ? await this.d.repo.compartilhados(ctx, item.itemId) : [],
      pode_editar: edita,
      pode_aprovar: aprova,
      pode_responder: item.tipo === TipoItemConhecimento.PERGUNTA && conteudo.arquivadoEm === null && this.pode(ator, AcaoPermissao.CRIAR),
      pode_marcar_melhor: item.tipo === TipoItemConhecimento.PERGUNTA && autor,
    };
  }
}

export function provedorPendenciasConhecimento(servico: ServicoConhecimento): ProvedorPendencias {
  return { modulo: ModuloCodigo.BAS, listar: (ator) => servico.pendencias(ator) };
}
