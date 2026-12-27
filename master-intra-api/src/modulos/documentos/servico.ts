import { randomBytes } from 'node:crypto';
import {
  calcularPaginacaoMeta,
  EventoWebhook,
  FormatoDocumento,
  ModuloCodigo,
  SituacaoAssinatura,
  StatusPublicacao,
  TipoConteudo,
  TipoPendencia,
  type AssinarDocumentoEntrada,
  type AssinaturaDto,
  type AtualizarDocumentoEntrada,
  type ConteudoDocumentoDto,
  type CriarDocumentoEntrada,
  type DocumentoDetalheDto,
  type DocumentoDto,
  type ExportarAssinaturasQuery,
  type Id,
  type LinhaAssinaturaDto,
  type ListarDocumentosQuery,
  type ListarMeusDocumentosQuery,
  type MeuDocumentoDto,
  type PendenciaDto,
  type RelatorioAssinaturasQuery,
  type VersaoDocumentoDto,
  type VersaoDocumentoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import { alcancaEmpresa, equipeDe, type DiretorioPessoas, type PessoaAtiva } from '../../compartilhado/pessoas/diretorio.js';
import type {
  ArmazenamentoArquivos,
  ContextoTransacao,
  Notificador,
  PublicadorEventosIntegracao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { deslocamento, resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import { exigirAnexos, vincularAnexos } from '../comum/anexosConteudo.js';
import type { RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import { gerarComprovante } from './comprovantePdf.js';
import type { AssinaturaRegistro, DadosDocumento, DocumentoRegistro, NovaVersao, OrdemDocumentos, RepositorioDocumentos, VersaoRegistro } from './ports.js';
import { noPublico, pendente, prazoDe, sha256, situacaoDe, ultimasPorPessoa } from './regras.js';

const ORDENS: readonly OrdemDocumentos[] = ['titulo', 'publicado_em', 'criado_em'];
const LIMITE_EXPORTACAO = 5000;
/** Documento sem prazo é cobrado a cada sete dias; com prazo, dos três dias anteriores em diante. */
const DIAS_COBRANCA_SEM_PRAZO = 7;
export const ANTECEDENCIA_COBRANCA_MS = 3 * DIA_MS;

export interface DependenciasServicoDocumentos {
  uow: UnidadeTrabalho;
  repo: RepositorioDocumentos;
  pessoas: DiretorioPessoas;
  anexos: RepositorioComum;
  conteudos: RepositorioConteudos;
  armazenamento: ArmazenamentoArquivos;
  notificador: Notificador;
  eventos: PublicadorEventosIntegracao;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

interface MeuDocumento {
  doc: DocumentoRegistro;
  situacao: SituacaoAssinatura;
  ultima: AssinaturaRegistro | undefined;
}

const versaoDto = (v: VersaoRegistro): VersaoDocumentoDto => ({
  id: v.id,
  numero: v.numero,
  formato: v.formato,
  hash_sha256: v.hash,
  publicada_em: v.publicadaEm?.toISOString() ?? null,
});

const documentoDto = (d: DocumentoRegistro): DocumentoDto => ({
  id: d.id,
  titulo: d.titulo,
  descricao: d.descricao,
  categoria: d.categoria,
  responsavel: d.responsavel,
  status: d.status,
  aviso_obrigatorio: d.avisoObrigatorio,
  prazo_dias: d.prazoDias,
  versao: versaoDto(d.versao),
  publicado_em: d.publicadoEm?.toISOString() ?? null,
});

const assinaturaDto = (a: AssinaturaRegistro): AssinaturaDto => ({
  documento: a.documento,
  versao: a.versaoNumero,
  signatario: a.signatario,
  assinada_em: a.assinadaEm.toISOString(),
  hash_documento: a.hashDocumento,
  codigo_verificacao: a.codigoVerificacao,
  desatualizada: a.desatualizada,
});

/** Documentos para assinatura (RF-DOC-01..08, RN-DOC-01..04). */
export class ServicoDocumentos {
  constructor(private readonly d: DependenciasServicoDocumentos) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id, depois?: Record<string, string | number | boolean | null>): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: 'documentos', entidadeId: id, ...(depois ? { antesDepois: { depois } } : {}), ...meta });
  }

  private async exigir(ctx: ContextoTransacao, id: Id): Promise<DocumentoRegistro> {
    const doc = await this.d.repo.buscar(ctx, id);
    if (!doc) throw new ErroNaoEncontrado('Documento não encontrado.');
    return doc;
  }

  private async publico(ctx: ContextoTransacao, doc: DocumentoRegistro): Promise<PessoaAtiva[]> {
    return (await this.d.pessoas.ativas(ctx)).filter((p) => noPublico(doc.signatarios, p));
  }

  // ---------------------------------------------------------------- gestão
  private async dados(ctx: ContextoTransacao, ator: UsuarioAutenticado, e: AtualizarDocumentoEntrada): Promise<DadosDocumento> {
    if (e.categoria_id !== null && !(await this.d.anexos.buscarCategoria(ctx, e.categoria_id))) {
      throw new ErroValidacao(undefined, { categoria_id: ['Categoria inexistente'] });
    }
    const responsavelId = e.responsavel_id ?? ator.usuarioId;
    if (responsavelId !== ator.usuarioId && (await this.d.pessoas.ativas(ctx, [responsavelId])).length === 0) {
      throw new ErroValidacao(undefined, { responsavel_id: ['Responsável inexistente ou inativo'] });
    }
    const unicos = new Map(
      e.signatarios.map((s) => {
        const departamentoId = 'departamento_id' in s ? s.departamento_id : null;
        const cargoId = 'cargo_id' in s ? s.cargo_id : null;
        return [`${s.criterio}:${departamentoId}:${cargoId}`, { criterio: s.criterio, departamentoId, cargoId }] as const;
      }),
    );
    return {
      titulo: e.titulo,
      descricao: e.descricao,
      categoriaId: e.categoria_id,
      responsavelId,
      avisoObrigatorio: e.aviso_obrigatorio,
      prazoDias: e.prazo_dias,
      signatarios: [...unicos.values()],
    };
  }

  /** RN-DOC-03: o hash cobre exatamente o conteúdo que será exibido (HTML já sanitizado ou bytes do PDF). */
  private async versao(ctx: ContextoTransacao, ator: UsuarioAutenticado, documentoId: Id | null, numero: number, e: VersaoDocumentoEntrada, publicadaEm: Date | null) {
    const base = { numero, formato: e.formato, criadoPorId: ator.usuarioId, publicadaEm };
    if (e.formato === FormatoDocumento.TEXTO) {
      const corpoHtml = sanitizarHtml(e.corpo_html);
      if (corpoHtml.trim() === '') throw new ErroValidacao(undefined, { corpo_html: ['Informe o texto do documento'] });
      return { versao: { ...base, corpoHtml, anexoId: null, hash: sha256(corpoHtml) } satisfies NovaVersao, anexos: [] };
    }
    const anexos = await exigirAnexos(this.d.anexos, ctx, ator, [e.anexo_id], { tipo: TipoConteudo.DOCUMENTO, conteudoId: documentoId, campo: 'anexo_id' });
    const [pdf] = anexos;
    if (!pdf || pdf.mime_real !== 'application/pdf') throw new ErroValidacao(undefined, { anexo_id: ['Envie um arquivo PDF'] });
    return { versao: { ...base, corpoHtml: null, anexoId: pdf.id, hash: pdf.sha256 } satisfies NovaVersao, anexos };
  }

  listar(ator: UsuarioAutenticado, q: ListarDocumentosQuery): Promise<ResultadoPaginado<DocumentoDto>> {
    const { ordenar_por: ordem, ...filtro } = q;
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listar(ctx, { ...filtro, ordenarPor: resolverOrdenacao(ordem, ORDENS, 'criado_em') });
      return { itens: itens.map(documentoDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  private async detalhe(ctx: ContextoTransacao, id: Id): Promise<DocumentoDetalheDto> {
    const doc = await this.exigir(ctx, id);
    return {
      ...documentoDto(doc),
      corpo_html: doc.versao.corpoHtml,
      signatarios: doc.signatarios.map((s) => ({ criterio: s.criterio, departamento_id: s.departamentoId, cargo_id: s.cargoId })),
      versoes: (await this.d.repo.versoes(ctx, id)).map(versaoDto),
    };
  }

  obter(ator: UsuarioAutenticado, id: Id): Promise<DocumentoDetalheDto> {
    return this.executar(ator, (ctx) => this.detalhe(ctx, id));
  }

  criar(ator: UsuarioAutenticado, e: CriarDocumentoEntrada, meta: MetadadosRequisicao): Promise<DocumentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { versao: conteudo, ...campos } = e;
      const { versao, anexos } = await this.versao(ctx, ator, null, 1, conteudo, null);
      const id = await this.d.repo.criar(ctx, await this.dados(ctx, ator, campos), versao);
      await vincularAnexos(this.d.conteudos, ctx, ator, anexos, TipoConteudo.DOCUMENTO, id);
      await this.auditar(ctx, meta, 'DOCUMENTO_CRIADO', id, { titulo: e.titulo, hash: versao.hash });
      return this.detalhe(ctx, id);
    });
  }

  atualizar(ator: UsuarioAutenticado, id: Id, e: AtualizarDocumentoEntrada, meta: MetadadosRequisicao): Promise<DocumentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const antes = await this.exigir(ctx, id);
      if (antes.status === StatusPublicacao.ARQUIVADO) throw new ErroConflito('Documento arquivado não pode ser alterado.');
      await this.d.repo.atualizar(ctx, id, await this.dados(ctx, ator, { ...e, responsavel_id: e.responsavel_id ?? antes.responsavel.id }));
      const depois = await this.exigir(ctx, id);
      if (depois.status === StatusPublicacao.PUBLICADO) {
        const jaEstavam = new Set((await this.publico(ctx, antes)).map((p) => p.id));
        await this.avisar(ctx, ator, depois, (await this.publico(ctx, depois)).map((p) => p.id).filter((p) => !jaEstavam.has(p)), 'documento_publicado', 'Documento para assinar');
      }
      await this.auditar(ctx, meta, 'DOCUMENTO_ATUALIZADO', id, { titulo: e.titulo });
      return this.detalhe(ctx, id);
    });
  }

  private async avisar(ctx: ContextoTransacao, ator: UsuarioAutenticado, doc: DocumentoRegistro, destinatarios: readonly Id[], tipo: string, titulo: string): Promise<void> {
    if (destinatarios.length === 0) return;
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.DOC,
      tipo,
      titulo: `${titulo}: ${doc.titulo}`,
      link: `/documentos/${doc.id}`,
      autorId: ator.usuarioId,
      destinatarios,
      ...(doc.avisoObrigatorio ? { obrigatorio: true } : {}),
    });
  }

  publicar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<DocumentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.d.repo.bloquear(ctx, id);
      const doc = await this.exigir(ctx, id);
      if (doc.status !== StatusPublicacao.RASCUNHO) throw new ErroConflito('Só um rascunho pode ser publicado.');
      await this.d.repo.publicar(ctx, id, doc.versao.id, this.d.relogio.agora());
      await this.avisar(ctx, ator, doc, (await this.publico(ctx, doc)).map((p) => p.id), 'documento_publicado', 'Documento para assinar');
      await this.auditar(ctx, meta, 'DOCUMENTO_PUBLICADO', id, { versao: doc.versao.numero, hash: doc.versao.hash });
      return this.detalhe(ctx, id);
    });
  }

  /**
   * RF-DOC-03 / RN-DOC-01 / CA-06: em documento publicado a versão nova já entra em vigor, as assinaturas
   * anteriores ficam desatualizadas e a pendência reabre. Em rascunho, apenas substitui a vigente.
   */
  novaVersao(ator: UsuarioAutenticado, id: Id, e: VersaoDocumentoEntrada, meta: MetadadosRequisicao): Promise<DocumentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.d.repo.bloquear(ctx, id);
      const atual = await this.exigir(ctx, id);
      if (atual.status === StatusPublicacao.ARQUIVADO) throw new ErroConflito('Documento arquivado não recebe novas versões.');
      const publicado = atual.status === StatusPublicacao.PUBLICADO;
      const agora = this.d.relogio.agora();
      const { versao, anexos } = await this.versao(ctx, ator, id, atual.versao.numero + 1, e, publicado ? agora : null);
      if (versao.hash === atual.versao.hash) throw new ErroConflito('O conteúdo é igual ao da versão vigente.');
      await this.d.repo.novaVersao(ctx, id, versao);
      await vincularAnexos(this.d.conteudos, ctx, ator, anexos, TipoConteudo.DOCUMENTO, id);
      let desatualizadas = 0;
      if (publicado) {
        const doc = await this.exigir(ctx, id);
        const assinaram = ultimasPorPessoa(await this.d.repo.assinaturas(ctx, { documentosIds: [id] }));
        desatualizadas = await this.d.repo.desatualizarAssinaturas(ctx, id, doc.versao.id, agora);
        const publico = (await this.publico(ctx, doc)).map((p) => p.id);
        await this.avisar(ctx, ator, doc, publico.filter((p) => assinaram.has(p)), 'assinatura_desatualizada', 'Assinatura desatualizada');
        await this.avisar(ctx, ator, doc, publico.filter((p) => !assinaram.has(p)), 'documento_publicado', 'Nova versão para assinar');
      }
      await this.auditar(ctx, meta, 'DOCUMENTO_NOVA_VERSAO', id, { versao: versao.numero, hash: versao.hash, assinaturas_desatualizadas: desatualizadas });
      return this.detalhe(ctx, id);
    });
  }

  arquivar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<DocumentoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      if ((await this.exigir(ctx, id)).status !== StatusPublicacao.PUBLICADO) throw new ErroConflito('Só um documento publicado pode ser arquivado.');
      await this.d.repo.arquivar(ctx, id);
      await this.auditar(ctx, meta, 'DOCUMENTO_ARQUIVADO', id);
      return this.detalhe(ctx, id);
    });
  }

  /** Documento já publicado é arquivado, nunca excluído: as assinaturas são evidência. */
  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      if ((await this.exigir(ctx, id)).status !== StatusPublicacao.RASCUNHO) throw new ErroConflito('Só rascunhos podem ser excluídos. Arquive o documento.');
      await this.d.repo.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'DOCUMENTO_EXCLUIDO', id);
    });
  }

  // ---------------------------------------------------------------- colaborador
  private async meusNoContexto(ctx: ContextoTransacao, usuarioId: Id): Promise<MeuDocumento[]> {
    const [pessoa] = await this.d.pessoas.ativas(ctx, [usuarioId]);
    if (!pessoa) return [];
    const docs = await this.d.repo.publicados(ctx);
    const ultimas = new Map<Id, AssinaturaRegistro>();
    for (const a of await this.d.repo.assinaturas(ctx, { usuarioId })) if (!ultimas.has(a.documento.id)) ultimas.set(a.documento.id, a);
    return docs.flatMap((doc) => {
      const ultima = ultimas.get(doc.id);
      const situacao = situacaoDe(doc, noPublico(doc.signatarios, pessoa), ultima);
      return situacao === null ? [] : [{ doc, situacao, ultima }];
    });
  }

  private meuDto({ doc, situacao, ultima }: MeuDocumento, aberto: boolean): MeuDocumentoDto {
    return {
      ...documentoDto(doc),
      situacao,
      prazo: prazoDe(doc)?.toISOString() ?? null,
      aberto,
      assinada_em: ultima?.assinadaEm.toISOString() ?? null,
      versao_assinada: ultima?.versaoNumero ?? null,
      codigo_verificacao: ultima?.codigoVerificacao ?? null,
    };
  }

  meus(ator: UsuarioAutenticado, q: ListarMeusDocumentosQuery): Promise<ResultadoPaginado<MeuDocumentoDto>> {
    return this.executar(ator, async (ctx) => {
      const busca = q.busca?.toLocaleLowerCase('pt-BR');
      const todos = (await this.meusNoContexto(ctx, ator.usuarioId)).filter(
        (m) =>
          (q.situacao === undefined || m.situacao === q.situacao) &&
          (q.categoria_id === undefined || m.doc.categoria?.id === q.categoria_id) &&
          (busca === undefined || m.doc.titulo.toLocaleLowerCase('pt-BR').includes(busca)),
      );
      const pagina = todos.slice(deslocamento(q), deslocamento(q) + q.por_pagina);
      const abertas = await this.d.repo.abertas(ctx, ator.usuarioId, pagina.map((m) => m.doc.versao.id));
      return { itens: pagina.map((m) => this.meuDto(m, abertas.has(m.doc.versao.id))), paginacao: calcularPaginacaoMeta(q, todos.length) };
    });
  }

  /** Fora do público (e sem assinatura própria) → 404. */
  private async exigirMeu(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<MeuDocumento> {
    const meu = (await this.meusNoContexto(ctx, ator.usuarioId)).find((m) => m.doc.id === id);
    if (!meu) throw new ErroNaoEncontrado('Documento não encontrado.');
    return meu;
  }

  /** Entrega o texto e registra a abertura (RN-DOC-02). Em PDF a abertura só conta ao baixar o arquivo. */
  abrir(ator: UsuarioAutenticado, id: Id): Promise<ConteudoDocumentoDto> {
    return this.executar(ator, async (ctx) => {
      const meu = await this.exigirMeu(ctx, ator, id);
      const { versao } = meu.doc;
      if (versao.formato === FormatoDocumento.TEXTO) await this.d.repo.registrarAbertura(ctx, versao.id, ator.usuarioId);
      const aberto = (await this.d.repo.abertas(ctx, ator.usuarioId, [versao.id])).has(versao.id);
      return { ...this.meuDto(meu, aberto), corpo_html: versao.corpoHtml };
    });
  }

  arquivo(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { doc } = await this.exigirMeu(ctx, ator, id);
      const arquivo = await this.lerPdf(ctx, doc);
      await this.d.repo.registrarAbertura(ctx, doc.versao.id, ator.usuarioId);
      return arquivo;
    });
  }

  /** Conferência pela gestão: não conta como abertura. */
  arquivoGestao(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => this.lerPdf(ctx, await this.exigir(ctx, id)));
  }

  private async lerPdf(ctx: ContextoTransacao, doc: DocumentoRegistro): Promise<ArquivoParaDownload> {
    const anexo = doc.versao.anexoId === null ? null : await this.d.anexos.buscarAnexo(ctx, doc.versao.anexoId);
    if (!anexo) throw new ErroNaoEncontrado('Este documento não tem arquivo.');
    const conteudo = await this.d.armazenamento.ler(anexo.chave);
    if (sha256(conteudo) !== doc.versao.hash) throw new ErroConflito('O arquivo armazenado difere da versão publicada. Avise o responsável.');
    return { nome: anexo.nome_original, tipoMime: anexo.mime_real, conteudo };
  }

  assinar(ator: UsuarioAutenticado, id: Id, e: AssinarDocumentoEntrada, meta: MetadadosRequisicao): Promise<AssinaturaDto> {
    return this.executar(ator, async (ctx) => {
      await this.d.repo.bloquear(ctx, id);
      const { doc, situacao } = await this.exigirMeu(ctx, ator, id);
      if (!pendente(situacao)) throw new ErroConflito('Não há assinatura pendente neste documento.');
      if (doc.versao.id !== e.versao_id) throw new ErroConflito('Há uma versão mais nova deste documento. Abra-a antes de assinar.');
      if (!(await this.d.repo.abertas(ctx, ator.usuarioId, [doc.versao.id])).has(doc.versao.id)) throw new ErroConflito('Abra o documento antes de assinar.');
      if (meta.ipHash === null) throw new ErroValidacao('Não foi possível identificar a origem da assinatura.');
      const codigoVerificacao = randomBytes(16).toString('hex').toUpperCase();
      const assinou = await this.d.repo.assinar(ctx, {
        documentoId: id,
        versaoId: doc.versao.id,
        usuarioId: ator.usuarioId,
        assinadaEm: this.d.relogio.agora(),
        ipHash: meta.ipHash,
        hashDocumento: doc.versao.hash,
        codigoVerificacao,
      });
      const registro = assinou ? await this.d.repo.assinaturaPorCodigo(ctx, codigoVerificacao) : null;
      if (!registro) throw new ErroConflito('Você já assinou esta versão.');
      await this.auditar(ctx, meta, 'DOCUMENTO_ASSINADO', id, { versao: doc.versao.numero, hash: doc.versao.hash });
      await this.d.eventos.publicar(ctx, EventoWebhook.DOCUMENTO_ASSINADO, {
        documento_id: id,
        versao: doc.versao.numero,
        usuario_id: ator.usuarioId,
        assinada_em: registro.assinadaEm.toISOString(),
      });
      return assinaturaDto(registro);
    });
  }

  /** Titular, ou quem acompanha as assinaturas da pessoa; os demais recebem 404. */
  private async exigirAssinatura(ctx: ContextoTransacao, ator: UsuarioAutenticado, codigo: string): Promise<AssinaturaRegistro> {
    const a = await this.d.repo.assinaturaPorCodigo(ctx, codigo);
    const permitido =
      a !== null &&
      (a.signatario.id === ator.usuarioId || alcancaEmpresa(ator, ModuloCodigo.DOC) || equipeDe(await this.d.pessoas.ativas(ctx), ator.usuarioId).has(a.signatario.id));
    if (!a || !permitido) throw new ErroNaoEncontrado('Assinatura não encontrada.');
    return a;
  }

  verificar(ator: UsuarioAutenticado, codigo: string): Promise<AssinaturaDto> {
    return this.executar(ator, async (ctx) => assinaturaDto(await this.exigirAssinatura(ctx, ator, codigo)));
  }

  async comprovante(ator: UsuarioAutenticado, codigo: string): Promise<ArquivoParaDownload> {
    const a = await this.executar(ator, (ctx) => this.exigirAssinatura(ctx, ator, codigo));
    return { nome: `comprovante-${codigo}.pdf`, tipoMime: 'application/pdf', conteudo: await gerarComprovante(a) };
  }

  // ---------------------------------------------------------------- relatório (RF-DOC-06)
  /** RH e administração veem todos; o gestor, só a cadeia de subordinados. */
  private async linhas(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, q: Pick<RelatorioAssinaturasQuery, 'situacao' | 'departamento_id'>): Promise<{ doc: DocumentoRegistro; linhas: LinhaAssinaturaDto[] }> {
    const doc = await this.exigir(ctx, id);
    const pessoas = await this.d.pessoas.ativas(ctx);
    const equipe = alcancaEmpresa(ator, ModuloCodigo.DOC) ? null : equipeDe(pessoas, ator.usuarioId);
    if (equipe !== null && doc.status === StatusPublicacao.RASCUNHO) throw new ErroNaoEncontrado('Documento não encontrado.');
    const ultimas = ultimasPorPessoa(await this.d.repo.assinaturas(ctx, { documentosIds: [id] }));
    const linhas = pessoas.flatMap((p): LinhaAssinaturaDto[] => {
      if (equipe !== null && !equipe.has(p.id)) return [];
      if (q.departamento_id !== undefined && p.departamento?.id !== q.departamento_id) return [];
      const ultima = ultimas.get(p.id);
      const situacao = situacaoDe(doc, noPublico(doc.signatarios, p), ultima);
      if (situacao === null || (q.situacao !== undefined && situacao !== q.situacao)) return [];
      return [
        {
          usuario: { id: p.id, nome: p.nome },
          departamento: p.departamento?.nome ?? null,
          cargo: p.cargo?.nome ?? null,
          situacao,
          versao_assinada: ultima?.versaoNumero ?? null,
          assinada_em: ultima?.assinadaEm.toISOString() ?? null,
        },
      ];
    });
    return { doc, linhas };
  }

  relatorio(ator: UsuarioAutenticado, id: Id, q: RelatorioAssinaturasQuery): Promise<ResultadoPaginado<LinhaAssinaturaDto>> {
    return this.executar(ator, async (ctx) => {
      const { linhas } = await this.linhas(ctx, ator, id, q);
      return { itens: linhas.slice(deslocamento(q), deslocamento(q) + q.por_pagina), paginacao: calcularPaginacaoMeta(q, linhas.length) };
    });
  }

  async exportar(ator: UsuarioAutenticado, id: Id, q: ExportarAssinaturasQuery, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    const linhas = await this.executar(ator, async (ctx) => {
      const r = await this.linhas(ctx, ator, id, q);
      if (r.linhas.length > LIMITE_EXPORTACAO) throw new ErroValidacao(`A exportação aceita até ${LIMITE_EXPORTACAO} linhas. Use os filtros.`);
      await this.auditar(ctx, meta, 'ASSINATURAS_EXPORTADAS', id, { linhas: r.linhas.length });
      return r.linhas;
    });
    return exportarPlanilha(
      q.formato,
      'Assinaturas',
      [
        { titulo: 'Colaborador', valor: (l) => l.usuario.nome },
        { titulo: 'Departamento', valor: (l) => l.departamento ?? '' },
        { titulo: 'Cargo', valor: (l) => l.cargo ?? '' },
        { titulo: 'Situação', valor: (l) => ROTULO_SITUACAO[l.situacao] },
        { titulo: 'Versão assinada', valor: (l) => l.versao_assinada ?? '' },
        { titulo: 'Assinado em', valor: (l) => l.assinada_em ?? '' },
      ],
      linhas,
    );
  }

  // ---------------------------------------------------------------- pendências e cobrança
  pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) =>
      (await this.meusNoContexto(ctx, ator.usuarioId))
        .filter((m) => pendente(m.situacao))
        .map(({ doc }) => ({ tipo: TipoPendencia.DOCUMENTO, id: doc.id, titulo: doc.titulo, prazo: prazoDe(doc)?.toISOString() ?? null, link: `/documentos/${doc.id}` })),
    );
  }

  /** RF-DOC-08 / RF-NOT-08: antes e depois do vencimento, só para quem ainda não assinou a versão vigente. */
  async lembretes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]> {
    const docs = (await this.d.repo.publicados(ctx)).filter((doc) => {
      const prazo = prazoDe(doc);
      if (prazo) return prazo <= limite;
      const dias = Math.floor((agora.getTime() - (doc.versao.publicadaEm ?? agora).getTime()) / DIA_MS);
      return dias > 0 && dias % DIAS_COBRANCA_SEM_PRAZO === 0;
    });
    if (docs.length === 0) return [];
    const pessoas = await this.d.pessoas.ativas(ctx);
    const assinaturas = await this.d.repo.assinaturas(ctx, { documentosIds: docs.map((doc) => doc.id) });
    return docs.flatMap((doc) => {
      const ultimas = ultimasPorPessoa(assinaturas.filter((a) => a.documento.id === doc.id));
      const destinatarios = pessoas.filter((p) => pendente(situacaoDe(doc, noPublico(doc.signatarios, p), ultimas.get(p.id)))).map((p) => p.id);
      if (destinatarios.length === 0) return [];
      const prazo = prazoDe(doc);
      return [
        {
          modulo: ModuloCodigo.DOC,
          tipo: 'documento_pendente',
          titulo: `${prazo && prazo < agora ? 'Assinatura em atraso' : 'Assinatura pendente'}: ${doc.titulo}`,
          link: `/documentos/${doc.id}`,
          destinatarios,
          chave: `documento:${doc.versao.id}`,
          ...(doc.avisoObrigatorio ? { obrigatorio: true } : {}),
        },
      ];
    });
  }
}

export function provedorPendenciasDocumentos(servico: ServicoDocumentos): ProvedorPendencias {
  return { modulo: ModuloCodigo.DOC, listar: (ator) => servico.pendencias(ator) };
}

const ROTULO_SITUACAO: Readonly<Record<SituacaoAssinatura, string>> = {
  NAO_ASSINADO: 'Não assinado',
  ASSINADO: 'Assinado',
  DESATUALIZADO: 'Assinatura desatualizada',
  DISPENSADO: 'Dispensado',
};
