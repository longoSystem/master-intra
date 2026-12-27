import {
  StatusEntregaWebhook,
  StatusExecucaoAutomacao,
  StatusPublicacao,
  StatusPublicacaoPrevista,
  type CargaWebhook,
  type EscopoApi,
  type EventoWebhook,
  type Id,
  type ListarChamadasQuery,
  type ListarEntregasQuery,
  type ListarExecucoesQuery,
  type ListarPrevistasQuery,
  type PaginacaoEntrada,
  type ReferenciaDto,
  type TipoIndicador,
} from '@master-intra/contratos';
import type { DiretorioPessoas, PessoaAtiva } from '../compartilhado/pessoas/diretorio.js';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import type {
  AnexadorFoto,
  AutomacaoRegistro,
  CampanhaRegistro,
  DadosAutomacao,
  DadosCampanha,
  ExecucaoRegistro,
  MudancaCargo,
  NovaExecucao,
  NovaPrevista,
  PrevistaRegistro,
  RepositorioCampanhas,
} from '../modulos/campanhas/ports.js';
import type {
  AssinaturaRegistro,
  DadosDocumento,
  DocumentoRegistro,
  FiltroDocumentos,
  NovaAssinatura,
  NovaVersao,
  RepositorioDocumentos,
  VersaoRegistro,
} from '../modulos/documentos/ports.js';
import type {
  AcessoBruto,
  ContagemEngajamento,
  DadosPerfilBruto,
  EntradaAcesso,
  FiltroConsultaIndicador,
  NovoAgregado,
  NovoRelatorio,
  PontoAgregado,
  PrazosConsolidados,
  RelatorioRegistro,
  RepositorioIndicadores,
} from '../modulos/indicadores/ports.js';
import type {
  ChamadaRegistro,
  ChaveRegistro,
  CredencialRegistro,
  DadosWebhook,
  EntregaRegistro,
  NovaChamada,
  NovaChave,
  NovaCredencial,
  RepositorioAvatar,
  RepositorioChamadas,
  RepositorioCredenciais,
  RepositorioWebhooks,
  ResultadoEntrega,
  TokenRegistro,
  TransporteWebhook,
  WebhookRegistro,
} from '../modulos/integracoes/ports.js';
import type { BancoMemoria } from './memoria.js';

interface DocInterno extends Omit<DocumentoRegistro, 'versao'> {
  empresaId: Id;
  excluidoEm: Date | null;
  versoes: VersaoRegistro[];
  versaoAtualId: Id;
}

interface AssinaturaInterna extends AssinaturaRegistro {
  empresaId: Id;
  usuarioId: Id;
  versaoId: Id;
}

export class DadosPessoas {
  proximoId = 1;
  documentos: DocInterno[] = [];
  aberturas = new Set<string>();
  assinaturas: AssinaturaInterna[] = [];

  automacoes: Array<AutomacaoRegistro & { empresaId: Id; excluidoEm: Date | null }> = [];
  campanhas: Array<CampanhaRegistro & { empresaId: Id; excluidoEm: Date | null }> = [];
  mudancas: Array<MudancaCargo & { empresaId: Id }> = [];
  previstas: Array<{ id: Id; empresaId: Id; automacaoId: Id; usuarioId: Id | null; campanhaId: Id | null; chavePeriodo: string; previstaPara: Date; status: StatusPublicacaoPrevista }> = [];
  execucoes: Array<{ id: Id; empresaId: Id } & NovaExecucao & { criadoEm: Date }> = [];

  acessos: Array<EntradaAcesso & { empresaId: Id; quantidade: number }> = [];
  agregados: Array<NovoAgregado & { empresaId: Id; atualizadoEm: Date }> = [];
  relatorios: Array<RelatorioRegistro & { empresaId: Id; excluidoEm: Date | null }> = [];

  credenciais: Array<CredencialRegistro & { empresaId: Id }> = [];
  tokens: Array<TokenRegistro & { empresaId: Id; hash: string }> = [];
  chaves: Array<ChaveRegistro & { empresaId: Id }> = [];
  chamadas: Array<ChamadaRegistro & { empresaId: Id }> = [];
  webhooks: Array<WebhookRegistro & { empresaId: Id }> = [];
  entregas: Array<EntregaRegistro & { empresaId: Id }> = [];
  webhookSaidas: Array<{ url: string; corpo: string; cabecalhos: Readonly<Record<string, string>> }> = [];

  constructor(readonly base: BancoMemoria) {}

  refUsuario(empresaId: Id, usuarioId: Id): ReferenciaDto {
    const u = this.base.usuarios.find((x) => x.empresaId === empresaId && x.id === usuarioId);
    return { id: usuarioId, nome: u?.nome ?? `Usuário ${usuarioId}` };
  }
}

export class DiretorioPessoasMemoria implements DiretorioPessoas {
  constructor(private readonly b: BancoMemoria) {}

  async ativas(ctx: ContextoTransacao, ids?: readonly Id[]): Promise<PessoaAtiva[]> {
    return this.b.usuarios
      .filter(
        (u) =>
          u.empresaId === ctx.empresaId &&
          !u.externo &&
          u.situacao !== 'INATIVO' &&
          !u.desligado_em &&
          (!ids || ids.includes(u.id)),
      )
      .map((u) => ({
        id: u.id,
        nome: u.nome,
        unidade: u.unidade_id ? { id: u.unidade_id, nome: `Unidade ${u.unidade_id}` } : null,
        departamento: u.departamento_id ? { id: u.departamento_id, nome: `Dep ${u.departamento_id}` } : null,
        cargo: u.cargo_id ? { id: u.cargo_id, nome: `Cargo ${u.cargo_id}` } : null,
        superiorId: u.superior_id,
        admissao: u.admissao ? u.admissao.slice(0, 10) : null,
        avatarChave: null,
        exibirTempoCasa: true,
      }));
  }
}

// ---------------------------------------------------------------- Documentos
export class RepositorioDocumentosMemoria implements RepositorioDocumentos {
  constructor(private readonly d: DadosPessoas) {}

  private montar(doc: DocInterno): DocumentoRegistro {
    const versao = doc.versoes.find((v) => v.id === doc.versaoAtualId) ?? doc.versoes[doc.versoes.length - 1]!;
    return {
      id: doc.id,
      titulo: doc.titulo,
      descricao: doc.descricao,
      categoria: doc.categoria,
      responsavel: doc.responsavel,
      status: doc.status,
      avisoObrigatorio: doc.avisoObrigatorio,
      prazoDias: doc.prazoDias,
      signatarios: doc.signatarios,
      publicadoEm: doc.publicadoEm,
      versao,
    };
  }

  async criar(ctx: ContextoTransacao, dados: DadosDocumento, versao: NovaVersao): Promise<Id> {
    const id = this.d.proximoId++;
    const versaoId = this.d.proximoId++;
    const v: VersaoRegistro = { id: versaoId, numero: versao.numero, formato: versao.formato, corpoHtml: versao.corpoHtml, anexoId: versao.anexoId, hash: versao.hash, publicadaEm: versao.publicadaEm };
    this.d.documentos.push({
      id,
      empresaId: ctx.empresaId,
      titulo: dados.titulo,
      descricao: dados.descricao,
      categoria: dados.categoriaId ? { id: dados.categoriaId, nome: `Cat ${dados.categoriaId}` } : null,
      responsavel: this.d.refUsuario(ctx.empresaId, dados.responsavelId),
      status: StatusPublicacao.RASCUNHO,
      avisoObrigatorio: dados.avisoObrigatorio,
      prazoDias: dados.prazoDias,
      signatarios: [...dados.signatarios],
      publicadoEm: null,
      excluidoEm: null,
      versoes: [v],
      versaoAtualId: versaoId,
    });
    return id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosDocumento): Promise<void> {
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm);
    if (!doc) return;
    doc.titulo = dados.titulo;
    doc.descricao = dados.descricao;
    doc.categoria = dados.categoriaId ? { id: dados.categoriaId, nome: `Cat ${dados.categoriaId}` } : null;
    doc.responsavel = this.d.refUsuario(ctx.empresaId, dados.responsavelId);
    doc.avisoObrigatorio = dados.avisoObrigatorio;
    doc.prazoDias = dados.prazoDias;
    doc.signatarios = [...dados.signatarios];
  }

  async bloquear(): Promise<void> {}

  async buscar(ctx: ContextoTransacao, id: Id): Promise<DocumentoRegistro | null> {
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm);
    return doc ? this.montar(doc) : null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroDocumentos): Promise<PaginaRegistros<DocumentoRegistro>> {
    const todos = this.d.documentos
      .filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm && (!f.status || x.status === f.status) && (!f.categoria_id || x.categoria?.id === f.categoria_id) && (!f.busca || x.titulo.toLowerCase().includes(f.busca.toLowerCase())))
      .map((x) => this.montar(x));
    return { itens: todos.slice(deslocamento(f), deslocamento(f) + f.por_pagina), total: todos.length };
  }

  async publicados(ctx: ContextoTransacao): Promise<DocumentoRegistro[]> {
    return this.d.documentos.filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm && x.status === StatusPublicacao.PUBLICADO).map((x) => this.montar(x));
  }

  async versoes(ctx: ContextoTransacao, documentoId: Id): Promise<VersaoRegistro[]> {
    return [...(this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === documentoId)?.versoes ?? [])];
  }

  async novaVersao(ctx: ContextoTransacao, documentoId: Id, versao: NovaVersao): Promise<void> {
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === documentoId);
    if (!doc) return;
    const versaoId = this.d.proximoId++;
    doc.versoes.push({ id: versaoId, numero: versao.numero, formato: versao.formato, corpoHtml: versao.corpoHtml, anexoId: versao.anexoId, hash: versao.hash, publicadaEm: versao.publicadaEm });
    doc.versaoAtualId = versaoId;
  }

  async publicar(ctx: ContextoTransacao, documentoId: Id, versaoId: Id, em: Date): Promise<void> {
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === documentoId);
    if (!doc) return;
    doc.status = StatusPublicacao.PUBLICADO;
    doc.publicadoEm = em;
    const v = doc.versoes.find((x) => x.id === versaoId);
    if (v) v.publicadaEm = em;
  }

  async arquivar(ctx: ContextoTransacao, id: Id): Promise<void> {
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (doc) doc.status = StatusPublicacao.ARQUIVADO;
  }

  async excluir(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (doc) doc.excluidoEm = em;
  }

  async registrarAbertura(ctx: ContextoTransacao, versaoId: Id, usuarioId: Id): Promise<void> {
    this.d.aberturas.add(`${ctx.empresaId}:${versaoId}:${usuarioId}`);
  }

  async abertas(ctx: ContextoTransacao, usuarioId: Id, versoesIds: readonly Id[]): Promise<Set<Id>> {
    return new Set(versoesIds.filter((v) => this.d.aberturas.has(`${ctx.empresaId}:${v}:${usuarioId}`)));
  }

  async assinar(ctx: ContextoTransacao, a: NovaAssinatura): Promise<boolean> {
    if (this.d.assinaturas.some((x) => x.empresaId === ctx.empresaId && x.versaoId === a.versaoId && x.usuarioId === a.usuarioId)) return false;
    const doc = this.d.documentos.find((x) => x.empresaId === ctx.empresaId && x.id === a.documentoId);
    const v = doc?.versoes.find((x) => x.id === a.versaoId);
    this.d.assinaturas.unshift({
      empresaId: ctx.empresaId,
      usuarioId: a.usuarioId,
      versaoId: a.versaoId,
      documento: { id: a.documentoId, nome: doc?.titulo ?? '' },
      versaoNumero: v?.numero ?? 1,
      signatario: this.d.refUsuario(ctx.empresaId, a.usuarioId),
      assinadaEm: a.assinadaEm,
      hashDocumento: a.hashDocumento,
      codigoVerificacao: a.codigoVerificacao,
      desatualizada: false,
    });
    return true;
  }

  async assinaturas(ctx: ContextoTransacao, filtro: { documentosIds?: readonly Id[]; usuarioId?: Id }): Promise<AssinaturaRegistro[]> {
    return this.d.assinaturas.filter(
      (a) =>
        a.empresaId === ctx.empresaId &&
        (!filtro.documentosIds || filtro.documentosIds.includes(a.documento.id)) &&
        (!filtro.usuarioId || a.usuarioId === filtro.usuarioId),
    );
  }

  async assinaturaPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<AssinaturaRegistro | null> {
    return this.d.assinaturas.find((a) => a.empresaId === ctx.empresaId && a.codigoVerificacao === codigo) ?? null;
  }

  async desatualizarAssinaturas(ctx: ContextoTransacao, documentoId: Id, versaoVigenteId: Id): Promise<number> {
    let n = 0;
    for (const a of this.d.assinaturas) {
      if (a.empresaId === ctx.empresaId && a.documento.id === documentoId && a.versaoId !== versaoVigenteId && !a.desatualizada) {
        a.desatualizada = true;
        n += 1;
      }
    }
    return n;
  }
}

// ---------------------------------------------------------------- Campanhas
export class AnexadorFotoMemoria implements AnexadorFoto {
  async anexar(): Promise<void> {}
}

export class RepositorioCampanhasMemoria implements RepositorioCampanhas {
  constructor(private readonly d: DadosPessoas) {}

  async criarAutomacao(ctx: ContextoTransacao, dados: DadosAutomacao): Promise<Id> {
    const id = this.d.proximoId++;
    this.d.automacoes.push({ id, empresaId: ctx.empresaId, ...dados, ativa: true, excluidoEm: null });
    return id;
  }

  async atualizarAutomacao(ctx: ContextoTransacao, id: Id, dados: DadosAutomacao): Promise<void> {
    const a = this.d.automacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm);
    if (a) Object.assign(a, dados);
  }

  async ativarAutomacao(ctx: ContextoTransacao, id: Id, ativa: boolean): Promise<void> {
    const a = this.d.automacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm);
    if (a) a.ativa = ativa;
  }

  async excluirAutomacao(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const a = this.d.automacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (a) {
      a.excluidoEm = em;
      a.ativa = false;
    }
  }

  async automacao(ctx: ContextoTransacao, id: Id): Promise<AutomacaoRegistro | null> {
    return this.d.automacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm) ?? null;
  }

  async listarAutomacoes(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<AutomacaoRegistro>> {
    const itens = this.d.automacoes.filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm);
    return { itens: itens.slice(deslocamento(q), deslocamento(q) + q.por_pagina), total: itens.length };
  }

  async automacoesAtivas(ctx: ContextoTransacao): Promise<AutomacaoRegistro[]> {
    return this.d.automacoes.filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm && x.ativa);
  }

  async criarCampanha(ctx: ContextoTransacao, dados: DadosCampanha): Promise<Id> {
    const id = this.d.proximoId++;
    this.d.campanhas.push({ id, empresaId: ctx.empresaId, ...dados, excluidoEm: null });
    return id;
  }

  async atualizarCampanha(ctx: ContextoTransacao, id: Id, dados: DadosCampanha): Promise<void> {
    const c = this.d.campanhas.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm);
    if (c) Object.assign(c, dados);
  }

  async excluirCampanha(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const c = this.d.campanhas.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (c) c.excluidoEm = em;
  }

  async campanha(ctx: ContextoTransacao, id: Id): Promise<CampanhaRegistro | null> {
    return this.d.campanhas.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm) ?? null;
  }

  async listarCampanhas(ctx: ContextoTransacao, q: PaginacaoEntrada): Promise<PaginaRegistros<CampanhaRegistro>> {
    const itens = await this.campanhas(ctx);
    return { itens: itens.slice(deslocamento(q), deslocamento(q) + q.por_pagina), total: itens.length };
  }

  async campanhas(ctx: ContextoTransacao): Promise<CampanhaRegistro[]> {
    return this.d.campanhas.filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm);
  }

  async mudancasCargo(ctx: ContextoTransacao, filtro: { desde?: string; usuarioId?: Id }): Promise<MudancaCargo[]> {
    return this.d.mudancas.filter(
      (m) => m.empresaId === ctx.empresaId && (!filtro.desde || m.dia >= filtro.desde) && (!filtro.usuarioId || m.usuarioId === filtro.usuarioId),
    );
  }

  async sincronizarPrevistas(ctx: ContextoTransacao, previstas: readonly NovaPrevista[]): Promise<void> {
    for (const p of previstas) {
      const ex = this.d.previstas.find((x) => x.empresaId === ctx.empresaId && x.automacaoId === p.automacaoId && x.chavePeriodo === p.chavePeriodo);
      if (!ex) {
        this.d.previstas.push({ id: this.d.proximoId++, empresaId: ctx.empresaId, ...p, status: StatusPublicacaoPrevista.PREVISTA });
      } else if (ex.status === StatusPublicacaoPrevista.PREVISTA) {
        ex.previstaPara = p.previstaPara;
      }
    }
  }

  private montarPrevista(p: (typeof this.d.previstas)[number]): PrevistaRegistro | null {
    const a = this.d.automacoes.find((x) => x.id === p.automacaoId);
    if (!a) return null;
    const c = p.campanhaId ? this.d.campanhas.find((x) => x.id === p.campanhaId) : null;
    return {
      id: p.id,
      automacaoId: p.automacaoId,
      usuarioId: p.usuarioId,
      campanhaId: p.campanhaId,
      chavePeriodo: p.chavePeriodo,
      previstaPara: p.previstaPara,
      status: p.status,
      tipo: a.tipo,
      automacao: { id: a.id, nome: a.nome },
      usuario: p.usuarioId ? this.d.refUsuario(p.empresaId, p.usuarioId) : null,
      campanha: c ? { id: c.id, nome: c.nome } : null,
    };
  }

  async prevista(ctx: ContextoTransacao, id: Id): Promise<PrevistaRegistro | null> {
    const p = this.d.previstas.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return p ? this.montarPrevista(p) : null;
  }

  async previstasDevidas(ctx: ContextoTransacao, ate: Date, limite: number): Promise<PrevistaRegistro[]> {
    return this.d.previstas
      .filter((x) => x.empresaId === ctx.empresaId && (x.status === StatusPublicacaoPrevista.PREVISTA || x.status === StatusPublicacaoPrevista.ADIADA) && x.previstaPara <= ate)
      .slice(0, limite)
      .map((p) => this.montarPrevista(p))
      .filter((p): p is PrevistaRegistro => p !== null);
  }

  async atualizarPrevista(ctx: ContextoTransacao, id: Id, dados: { status?: StatusPublicacaoPrevista; previstaPara?: Date }): Promise<void> {
    const p = this.d.previstas.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (!p) return;
    if (dados.status) p.status = dados.status;
    if (dados.previstaPara) p.previstaPara = dados.previstaPara;
  }

  async listarPrevistas(ctx: ContextoTransacao, q: ListarPrevistasQuery): Promise<PaginaRegistros<PrevistaRegistro>> {
    const itens = this.d.previstas
      .filter((x) => x.empresaId === ctx.empresaId && (!q.status || x.status === q.status) && (!q.automacao_id || x.automacaoId === q.automacao_id))
      .map((p) => this.montarPrevista(p))
      .filter((p): p is PrevistaRegistro => p !== null);
    return { itens: itens.slice(deslocamento(q), deslocamento(q) + q.por_pagina), total: itens.length };
  }

  async registrarExecucao(ctx: ContextoTransacao, dados: NovaExecucao): Promise<void> {
    this.d.execucoes.push({ id: this.d.proximoId++, empresaId: ctx.empresaId, ...dados, criadoEm: new Date() });
  }

  async listarExecucoes(ctx: ContextoTransacao, q: ListarExecucoesQuery): Promise<PaginaRegistros<ExecucaoRegistro>> {
    const itens: ExecucaoRegistro[] = this.d.execucoes
      .filter((x) => x.empresaId === ctx.empresaId && (!q.status || x.status === q.status) && (!q.automacao_id || x.automacaoId === q.automacao_id))
      .map((x) => {
        const a = this.d.automacoes.find((aut) => aut.id === x.automacaoId);
        const c = x.campanhaId ? this.d.campanhas.find((cam) => cam.id === x.campanhaId) : null;
        return {
          ...x,
          automacao: { id: x.automacaoId, nome: a?.nome ?? '' },
          usuario: x.usuarioId ? this.d.refUsuario(ctx.empresaId, x.usuarioId) : null,
          campanha: c ? { id: c.id, nome: c.nome } : null,
        };
      });
    return { itens: itens.slice(deslocamento(q), deslocamento(q) + q.por_pagina), total: itens.length };
  }

  async autorInstitucional(ctx: ContextoTransacao): Promise<Id | null> {
    return this.d.base.usuarios.find((u) => u.empresaId === ctx.empresaId && !u.desligado_em)?.id ?? null;
  }
}

// ---------------------------------------------------------------- Indicadores
export class RepositorioIndicadoresMemoria implements RepositorioIndicadores {
  constructor(private readonly d: DadosPessoas) {}

  async registrarAcesso(ctx: ContextoTransacao, e: EntradaAcesso): Promise<void> {
    const dia = e.data.toISOString().slice(0, 10);
    const ex = this.d.acessos.find((a) => a.empresaId === ctx.empresaId && a.data.toISOString().slice(0, 10) === dia && a.usuarioId === e.usuarioId && a.modulo === e.modulo);
    if (ex) ex.quantidade += 1;
    else this.d.acessos.push({ ...e, empresaId: ctx.empresaId, quantidade: 1 });
  }

  async gravarAgregados(ctx: ContextoTransacao, itens: readonly NovoAgregado[]): Promise<void> {
    const agora = new Date();
    for (const item of itens) this.d.agregados.push({ ...item, empresaId: ctx.empresaId, atualizadoEm: agora });
  }

  async ultimaAtualizacao(ctx: ContextoTransacao): Promise<Date | null> {
    const daEmpresa = this.d.agregados.filter((a) => a.empresaId === ctx.empresaId);
    return daEmpresa.at(-1)?.atualizadoEm ?? null;
  }

  async listarAcessos(ctx: ContextoTransacao, f: FiltroConsultaIndicador): Promise<AcessoBruto[]> {
    return this.d.acessos
      .filter((a) => {
        const dia = a.data.toISOString().slice(0, 10);
        return (
          a.empresaId === ctx.empresaId &&
          dia >= f.de &&
          dia <= f.ate &&
          (f.unidadeId === undefined || a.unidadeId === f.unidadeId) &&
          (f.departamentoId === undefined || a.departamentoId === f.departamentoId) &&
          (f.usuariosIds === undefined || f.usuariosIds.includes(a.usuarioId))
        );
      })
      .map((a) => ({ data: a.data.toISOString().slice(0, 10), usuarioId: a.usuarioId, modulo: a.modulo, unidadeId: a.unidadeId, departamentoId: a.departamentoId, quantidade: a.quantidade }));
  }

  async listarAgregados(ctx: ContextoTransacao, f: Omit<FiltroConsultaIndicador, 'usuariosIds'> & { tipos?: readonly TipoIndicador[] }): Promise<PontoAgregado[]> {
    return this.d.agregados
      .filter((a) => {
        const dia = a.dataReferencia.toISOString().slice(0, 10);
        return a.empresaId === ctx.empresaId && dia >= f.de && dia <= f.ate && (!f.tipos || f.tipos.includes(a.tipo));
      })
      .map((a) => ({ ...a, data: a.dataReferencia.toISOString().slice(0, 10) }));
  }

  async contarEngajamento(): Promise<ContagemEngajamento> {
    return { ativosNoPeriodo: 0, interagiram: 0, comunicadosRecebidos: 0, comunicadosLidos: 0 };
  }

  async contarPrazos(): Promise<PrazosConsolidados> {
    return {
      requisicoes: { abertas: 0, no_prazo: 0, vencidas: 0, sem_prazo: 0, concluidas_no_periodo: 0 },
      tarefas: { abertas: 0, no_prazo: 0, vencidas: 0, sem_prazo: 0, concluidas_no_periodo: 0 },
    };
  }

  async dadosPerfil(ctx: ContextoTransacao): Promise<DadosPerfilBruto[]> {
    return this.d.base.usuarios
      .filter((u) => u.empresaId === ctx.empresaId && !u.externo && u.situacao !== 'INATIVO' && !u.desligado_em)
      .map((u) => ({
        usuarioId: u.id,
        unidade: u.unidade_id ? { id: u.unidade_id, nome: `Unidade ${u.unidade_id}` } : null,
        departamento: u.departamento_id ? { id: u.departamento_id, nome: `Dep ${u.departamento_id}` } : null,
        temFoto: false,
        temSobre: false,
        temTelefone: false,
        temNascimento: Boolean(u.nascimento),
        temCidade: false,
        temCurriculo: false,
      }));
  }

  async listarRelatorios(ctx: ContextoTransacao): Promise<{ itens: RelatorioRegistro[]; total: number }> {
    const itens = this.d.relatorios.filter((r) => r.empresaId === ctx.empresaId && !r.excluidoEm);
    return { itens, total: itens.length };
  }

  async buscarRelatorio(ctx: ContextoTransacao, id: Id): Promise<RelatorioRegistro | null> {
    return this.d.relatorios.find((r) => r.empresaId === ctx.empresaId && r.id === id && !r.excluidoEm) ?? null;
  }

  async criarRelatorio(ctx: ContextoTransacao, dados: NovoRelatorio): Promise<Id> {
    const id = this.d.proximoId++;
    this.d.relatorios.push({
      id,
      empresaId: ctx.empresaId,
      nome: dados.nome,
      criadoPorId: dados.criadoPorId,
      tipo: dados.tipo,
      filtros: dados.filtros,
      formato: dados.formato,
      frequencia: dados.frequencia,
      ativo: dados.ativo,
      proximoEnvioEm: dados.proximoEnvioEm,
      ultimoEnvioEm: null,
      destinatarios: dados.destinatariosIds.map((uid) => this.d.refUsuario(ctx.empresaId, uid)),
      excluidoEm: null,
    });
    return id;
  }

  async atualizarRelatorio(ctx: ContextoTransacao, id: Id, dados: Omit<NovoRelatorio, 'criadoPorId'>): Promise<void> {
    const r = await this.buscarRelatorio(ctx, id);
    if (!r) return;
    r.nome = dados.nome;
    r.tipo = dados.tipo;
    r.filtros = dados.filtros;
    r.formato = dados.formato;
    r.frequencia = dados.frequencia;
    r.ativo = dados.ativo;
    r.proximoEnvioEm = dados.proximoEnvioEm;
    r.destinatarios = dados.destinatariosIds.map((uid) => this.d.refUsuario(ctx.empresaId, uid));
  }

  async excluirRelatorio(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void> {
    const r = this.d.relatorios.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (r) r.excluidoEm = agora;
  }

  async relatoriosDevidos(ctx: ContextoTransacao, agora: Date): Promise<RelatorioRegistro[]> {
    return this.d.relatorios.filter((r) => r.empresaId === ctx.empresaId && !r.excluidoEm && r.ativo && r.proximoEnvioEm <= agora);
  }

  async marcarEnviado(ctx: ContextoTransacao, id: Id, ultimoEnvioEm: Date, proximoEnvioEm: Date): Promise<void> {
    const r = await this.buscarRelatorio(ctx, id);
    if (r) {
      r.ultimoEnvioEm = ultimoEnvioEm;
      r.proximoEnvioEm = proximoEnvioEm;
    }
  }

  async contatosUsuarios(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Array<{ id: Id; nome: string; email: string }>> {
    return this.d.base.usuarios.filter((u) => u.empresaId === ctx.empresaId && ids.includes(u.id)).map((u) => ({ id: u.id, nome: u.nome, email: u.email }));
  }
}

// ---------------------------------------------------------------- Integrações
export class RepositorioCredenciaisMemoria implements RepositorioCredenciais, RepositorioChamadas {
  constructor(private readonly d: DadosPessoas) {}

  async criarCredencial(ctx: ContextoTransacao, dados: NovaCredencial): Promise<Id> {
    const id = this.d.proximoId++;
    this.d.credenciais.push({ id, empresaId: ctx.empresaId, ...dados, escopos: [...dados.escopos], revogadaEm: null, ultimoUsoEm: null, criadoEm: new Date() });
    return id;
  }

  async credencial(ctx: ContextoTransacao, id: Id): Promise<CredencialRegistro | null> {
    return this.d.credenciais.find((c) => c.empresaId === ctx.empresaId && c.id === id) ?? null;
  }

  async credencialPorClientId(ctx: ContextoTransacao, clientId: string): Promise<CredencialRegistro | null> {
    return this.d.credenciais.find((c) => c.empresaId === ctx.empresaId && c.clientId === clientId) ?? null;
  }

  async listarCredenciais(ctx: ContextoTransacao, f: PaginacaoEntrada): Promise<PaginaRegistros<CredencialRegistro>> {
    const itens = this.d.credenciais.filter((c) => c.empresaId === ctx.empresaId);
    return { itens: itens.slice(deslocamento(f), deslocamento(f) + f.por_pagina), total: itens.length };
  }

  async renovarCredencial(ctx: ContextoTransacao, id: Id, dados: { segredoHash: string; expiraEm: Date | null }): Promise<void> {
    const c = await this.credencial(ctx, id);
    if (c) {
      c.segredoHash = dados.segredoHash;
      c.expiraEm = dados.expiraEm;
    }
  }

  async revogarCredencial(ctx: ContextoTransacao, id: Id, _porId: Id, em: Date): Promise<void> {
    const c = await this.credencial(ctx, id);
    if (c) c.revogadaEm = em;
  }

  async registrarUso(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const c = await this.credencial(ctx, id);
    if (c) c.ultimoUsoEm = em;
  }

  async criarToken(ctx: ContextoTransacao, token: { credencialId: Id; hash: string; escopos: readonly EscopoApi[]; expiraEm: Date }): Promise<void> {
    this.d.tokens.push({ empresaId: ctx.empresaId, credencialId: token.credencialId, hash: token.hash, escopos: [...token.escopos], expiraEm: token.expiraEm, revogadoEm: null });
  }

  async tokenPorHash(ctx: ContextoTransacao, hash: string): Promise<TokenRegistro | null> {
    return this.d.tokens.find((t) => t.empresaId === ctx.empresaId && t.hash === hash) ?? null;
  }

  async revogarTokens(ctx: ContextoTransacao, credencialId: Id, em: Date): Promise<void> {
    for (const t of this.d.tokens) if (t.empresaId === ctx.empresaId && t.credencialId === credencialId) t.revogadoEm = em;
  }

  async reservarChave(ctx: ContextoTransacao, dados: NovaChave, agora: Date): Promise<{ nova: boolean; registro: ChaveRegistro }> {
    const ex = this.d.chaves.find((c) => c.empresaId === ctx.empresaId && c.credencialId === dados.credencialId && c.chave === dados.chave);
    if (ex && ex.expiraEm > agora) return { nova: false, registro: ex };
    if (ex) {
      Object.assign(ex, dados, { statusHttp: null, resposta: null });
      return { nova: true, registro: ex };
    }
    const registro: ChaveRegistro & { empresaId: Id } = { id: this.d.proximoId++, empresaId: ctx.empresaId, ...dados, statusHttp: null, resposta: null };
    this.d.chaves.push(registro);
    return { nova: true, registro };
  }

  async chave(ctx: ContextoTransacao, id: Id): Promise<ChaveRegistro | null> {
    return this.d.chaves.find((c) => c.empresaId === ctx.empresaId && c.id === id) ?? null;
  }

  async concluirChave(ctx: ContextoTransacao, id: Id, dados: { statusHttp: number; resposta: ChaveRegistro['resposta']; expiraEm: Date }): Promise<void> {
    const c = await this.chave(ctx, id);
    if (c) {
      c.statusHttp = dados.statusHttp;
      c.resposta = dados.resposta;
      c.expiraEm = dados.expiraEm;
    }
  }

  async liberarChave(ctx: ContextoTransacao, id: Id): Promise<void> {
    this.d.chaves = this.d.chaves.filter((c) => !(c.empresaId === ctx.empresaId && c.id === id));
  }

  async expurgarVencidos(ctx: ContextoTransacao, limite: Date): Promise<void> {
    this.d.chaves = this.d.chaves.filter((c) => c.empresaId !== ctx.empresaId || c.expiraEm >= limite);
  }

  async registrarChamada(ctx: ContextoTransacao, dados: NovaChamada): Promise<void> {
    this.d.chamadas.unshift({ id: this.d.proximoId++, empresaId: ctx.empresaId, ...dados, criadoEm: new Date() });
  }

  async listarChamadas(ctx: ContextoTransacao, f: ListarChamadasQuery): Promise<PaginaRegistros<ChamadaRegistro>> {
    const itens = this.d.chamadas.filter((c) => c.empresaId === ctx.empresaId && (!f.credencial_id || c.credencialId === f.credencial_id));
    return { itens: itens.slice(deslocamento(f), deslocamento(f) + f.por_pagina), total: itens.length };
  }
}

export class RepositorioWebhooksMemoria implements RepositorioWebhooks {
  constructor(private readonly d: DadosPessoas) {}

  async criarWebhook(ctx: ContextoTransacao, dados: DadosWebhook & { segredoCifrado: string; criadoPorId: Id }): Promise<Id> {
    const id = this.d.proximoId++;
    this.d.webhooks.push({ id, empresaId: ctx.empresaId, ...dados, eventos: [...dados.eventos], excluidoEm: null, criadoEm: new Date() });
    return id;
  }

  async atualizarWebhook(ctx: ContextoTransacao, id: Id, dados: DadosWebhook): Promise<void> {
    const w = this.d.webhooks.find((x) => x.empresaId === ctx.empresaId && x.id === id && !x.excluidoEm);
    if (w) Object.assign(w, { ...dados, eventos: [...dados.eventos] });
  }

  async excluirWebhook(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    const w = this.d.webhooks.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (w) w.excluidoEm = em;
  }

  async webhook(ctx: ContextoTransacao, id: Id): Promise<WebhookRegistro | null> {
    return this.d.webhooks.find((x) => x.empresaId === ctx.empresaId && x.id === id) ?? null;
  }

  async listarWebhooks(ctx: ContextoTransacao, f: PaginacaoEntrada): Promise<PaginaRegistros<WebhookRegistro>> {
    const itens = this.d.webhooks.filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm);
    return { itens: itens.slice(deslocamento(f), deslocamento(f) + f.por_pagina), total: itens.length };
  }

  async ativosPorEvento(ctx: ContextoTransacao, evento: EventoWebhook): Promise<WebhookRegistro[]> {
    return this.d.webhooks.filter((x) => x.empresaId === ctx.empresaId && !x.excluidoEm && x.ativo && x.eventos.includes(evento));
  }

  async criarEntrega(ctx: ContextoTransacao, dados: Pick<EntregaRegistro, 'webhookId' | 'evento' | 'eventoUuid' | 'carga' | 'proximaTentativaEm'>): Promise<Id> {
    const id = this.d.proximoId++;
    this.d.entregas.unshift({
      id,
      empresaId: ctx.empresaId,
      webhookId: dados.webhookId,
      evento: dados.evento,
      eventoUuid: dados.eventoUuid,
      carga: dados.carga as CargaWebhook,
      status: StatusEntregaWebhook.PENDENTE,
      tentativas: 0,
      proximaTentativaEm: dados.proximaTentativaEm,
      ultimoStatusHttp: null,
      ultimoErro: null,
      entregueEm: null,
      criadoEm: new Date(),
    });
    return id;
  }

  async entrega(ctx: ContextoTransacao, id: Id): Promise<EntregaRegistro | null> {
    return this.d.entregas.find((x) => x.empresaId === ctx.empresaId && x.id === id) ?? null;
  }

  async registrarResultado(ctx: ContextoTransacao, id: Id, r: ResultadoEntrega): Promise<void> {
    const e = await this.entrega(ctx, id);
    if (e) Object.assign(e, r);
  }

  async listarEntregas(ctx: ContextoTransacao, f: ListarEntregasQuery): Promise<PaginaRegistros<EntregaRegistro>> {
    const itens = this.d.entregas.filter((x) => x.empresaId === ctx.empresaId && (!f.webhook_id || x.webhookId === f.webhook_id) && (!f.status || x.status === f.status));
    return { itens: itens.slice(deslocamento(f), deslocamento(f) + f.por_pagina), total: itens.length };
  }
}

export class RepositorioAvatarMemoria implements RepositorioAvatar {
  private readonly avatares = new Map<Id, string>();
  constructor(private readonly b: BancoMemoria) {}

  async definir(ctx: ContextoTransacao, usuarioId: Id, chave: string): Promise<{ anterior: string | null } | null> {
    const u = this.b.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId && !x.desligado_em);
    if (!u) return null;
    const anterior = this.avatares.get(usuarioId) ?? null;
    this.avatares.set(usuarioId, chave);
    return { anterior };
  }
}

export class TransporteWebhookMemoria implements TransporteWebhook {
  constructor(private readonly d: DadosPessoas) {}

  destinoPermitido(url: string): boolean {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname);
    } catch {
      return false;
    }
  }

  async enviar(pedido: { url: string; corpo: string; cabecalhos: Readonly<Record<string, string>> }): Promise<{ statusHttp: number } | { erro: string }> {
    this.d.webhookSaidas.push(pedido);
    return { statusHttp: 200 };
  }
}
