import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  editarArquivoEntradaSchema,
  ModuloCodigo,
  NivelPermissaoArquivo,
  StatusAntivirus,
  TipoConteudo,
  TipoItemLixeira,
  type ArquivoDto,
  type BuscarArquivosQuery,
  type ConteudoPastaDto,
  type CriarLinkDownloadEntrada,
  type CriarPastaEntrada,
  type DefinirPermissoesEntrada,
  type DownloadArquivoDto,
  type EditarArquivoEntrada,
  type EditarPastaEntrada,
  type EnvioArquivoDto,
  type Id,
  type ItemLixeiraDto,
  type LinkDownloadDto,
  type PaginacaoEntrada,
  type PastaDto,
  type PermissoesItemDto,
  type VersaoArquivoDto,
} from '@master-intra/contratos';
import { extensaoDe } from '../../compartilhado/arquivos/validarArquivo.js';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroDominio, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ArmazenamentoArquivos, ContextoTransacao, FilaTarefas, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { empresaDoTokenOpaco, gerarTokenOpaco, hashTokenOpaco } from '../../compartilhado/seguranca/tokenOpaco.js';
import { DIA_MS, inicioDoDiaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { paraData, resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { RepositorioConteudos } from '../comum/conteudos.js';
import { TAREFA_REMOVER_ARQUIVO } from '../comum/fotos.js';
import type { AnexoInterno, RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload, ServicoAnexos } from '../comum/servicoAnexos.js';
import type { ArquivoRegistro, ColunaArquivo, FiltroArquivos, ItemLixeiraRegistro, PastaRegistro, RepositorioArquivos, VersaoRegistro } from './ports.js';
import { AcessoArquivos, atende, extrairTexto, preVisualizavel } from './regras.js';

const COLUNAS: readonly ColunaArquivo[] = ['nome', 'criado_em', 'atualizado_em', 'tamanho_bytes'];
/** RF-ARQ-08. */
const DIAS_LIXEIRA = 30;
const LOTE_EXPURGO = 50;

export interface DependenciasServicoArquivos {
  uow: UnidadeTrabalho;
  repo: RepositorioArquivos;
  /** Validação, antivírus e armazenamento do envio (RN-ARQ-02). */
  envio: Pick<ServicoAnexos, 'enviar'>;
  anexos: RepositorioComum;
  conteudos: RepositorioConteudos;
  armazenamento: ArmazenamentoArquivos;
  perfis: FontePerfilVisibilidade;
  verificador: VerificadorModulo;
  fila: FilaTarefas;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  /** Segredo do HMAC dos links de download. */
  pepper: string;
}

/** `conteudo` nulo = passou do tamanho máximo. */
export interface ArquivoRecebido {
  nome: string;
  conteudo: Buffer | null;
}

type Resumo = Record<string, string | number | boolean | null>;

export class ServicoArquivos {
  constructor(private readonly d: DependenciasServicoArquivos) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private gerencia(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.ARQ, AcaoPermissao.GERENCIAR);
  }

  private async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<AcessoArquivos> {
    const perfil = this.gerencia(ator) ? null : await this.d.perfis.perfil(ctx, ator.usuarioId);
    if (perfil === null && !this.gerencia(ator)) throw new ErroNaoEncontrado();
    return new AcessoArquivos(await this.d.repo.pastas(ctx), perfil);
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: 'pastas' | 'arquivos', entidadeId: Id, antesDepois?: Resumo): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId, ...(antesDepois ? { antesDepois } : {}), idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  /** Sem acesso → 404; com acesso menor que o exigido → 403. */
  private exigirNivel(nivel: NivelPermissaoArquivo | null, minimo: NivelPermissaoArquivo, naoEncontrado: string): NivelPermissaoArquivo {
    if (nivel === null) throw new ErroNaoEncontrado(naoEncontrado);
    if (!atende(nivel, minimo)) throw new ErroProibido();
    return nivel;
  }

  private exigirPasta(acesso: AcessoArquivos, id: Id, minimo: NivelPermissaoArquivo): PastaRegistro {
    const pasta = acesso.obter(id);
    this.exigirNivel(pasta && acesso.nivelPasta(id), minimo, 'Pasta não encontrada.');
    if (!pasta) throw new ErroNaoEncontrado('Pasta não encontrada.');
    return pasta;
  }

  private async exigirArquivo(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, minimo: NivelPermissaoArquivo): Promise<{ arquivo: ArquivoRegistro; acesso: AcessoArquivos }> {
    const arquivo = await this.d.repo.buscar(ctx, id);
    if (!arquivo) throw new ErroNaoEncontrado('Arquivo não encontrado.');
    const acesso = await this.acesso(ctx, ator);
    this.exigirNivel(acesso.nivelArquivo(arquivo), minimo, 'Arquivo não encontrado.');
    return { arquivo, acesso };
  }

  private async exigirVersao(ctx: ContextoTransacao, arquivo: ArquivoRegistro, numero: number | undefined): Promise<VersaoRegistro> {
    if (numero === undefined || numero === arquivo.versao.numero) return arquivo.versao;
    const versao = (await this.d.repo.versoes(ctx, arquivo.id)).find((v) => v.numero === numero);
    if (!versao) throw new ErroNaoEncontrado('Versão não encontrada.');
    return versao;
  }

  /** RN-ARQ-02: nada é servido antes do antivírus. */
  private exigirLiberado(anexo: AnexoInterno): void {
    if (anexo.status_antivirus === StatusAntivirus.PENDENTE) throw new ErroConflito('O arquivo ainda está em verificação.');
    if (anexo.status_antivirus !== StatusAntivirus.LIMPO && anexo.status_antivirus !== StatusAntivirus.NAO_VERIFICADO) throw new ErroNaoEncontrado('Arquivo não encontrado.');
  }

  private pastaDto(p: PastaRegistro, nivel: NivelPermissaoArquivo): PastaDto {
    return { id: p.id, nome: p.nome, pasta_pai_id: p.pastaPaiId, criado_por: p.criadoPor, herda_permissoes: p.herda, nivel, criado_em: p.criadoEm.toISOString() };
  }

  private arquivoDto(a: ArquivoRegistro, acesso: AcessoArquivos): ArquivoDto {
    const { anexo } = a.versao;
    return {
      id: a.id,
      nome: a.nome,
      pasta_id: a.pastaId,
      criado_por: a.criadoPor,
      herda_permissoes: a.herda,
      versao_atual: a.versao.numero,
      mime: anexo.mime_real,
      tamanho_bytes: anexo.tamanho_bytes,
      status_antivirus: anexo.status_antivirus,
      pre_visualizavel: preVisualizavel(anexo.mime_real),
      nivel: this.exigirNivel(acesso.nivelArquivo(a), NivelPermissaoArquivo.VER, 'Arquivo não encontrado.'),
      criado_em: a.criadoEm.toISOString(),
      atualizado_em: a.atualizadoEm.toISOString(),
    };
  }

  private leitor(acesso: AcessoArquivos): FiltroArquivos['leitor'] {
    return acesso.perfil === null ? null : { perfil: acesso.perfil, pastasVisiveis: acesso.visiveis() };
  }

  private async pastaSalva(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<PastaDto> {
    const acesso = await this.acesso(ctx, ator);
    const pasta = this.exigirPasta(acesso, id, NivelPermissaoArquivo.VER);
    return this.pastaDto(pasta, acesso.nivelPasta(id) ?? NivelPermissaoArquivo.VER);
  }

  private async arquivoSalvo(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ArquivoDto> {
    const { arquivo, acesso } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.VER);
    return this.arquivoDto(arquivo, acesso);
  }

  // ---------------------------------------------------------------- navegação e busca

  conteudo(ator: UsuarioAutenticado, pastaId: Id | null): Promise<ConteudoPastaDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const pasta = pastaId === null ? null : this.exigirPasta(acesso, pastaId, NivelPermissaoArquivo.VER);
      const visiveis = new Set(acesso.visiveis());
      const pastas = acesso.pastas
        .filter((p) => visiveis.has(p.id) && (pasta ? p.pastaPaiId === pasta.id : p.pastaPaiId === null || !visiveis.has(p.pastaPaiId)))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const { itens } = await this.d.repo.listar(
        ctx,
        { leitor: this.leitor(acesso), ...(pasta ? { pastaId: pasta.id } : { foraDasPastas: [...visiveis] }) },
        { coluna: 'nome', direcao: 'asc' },
        null,
      );
      return {
        pasta: pasta && this.pastaDto(pasta, acesso.nivelPasta(pasta.id) ?? NivelPermissaoArquivo.VER),
        caminho: pasta ? acesso.caminho(pasta.id).map((p) => ({ id: p.id, nome: p.nome })) : [],
        pastas: pastas.map((p) => this.pastaDto(p, acesso.nivelPasta(p.id) ?? NivelPermissaoArquivo.VER)),
        arquivos: itens.map((a) => this.arquivoDto(a, acesso)),
      };
    });
  }

  buscar(ator: UsuarioAutenticado, q: BuscarArquivosQuery): Promise<ResultadoPaginado<ArquivoDto>> {
    const coluna = resolverOrdenacao(q.ordenar_por, COLUNAS, 'nome');
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      // Meio-dia UTC cai sempre no mesmo dia do fuso local.
      const inicio = (dia: string): Date => inicioDoDiaLocal(new Date(paraData(dia).getTime() + DIA_MS / 2));
      const { itens, total } = await this.d.repo.listar(
        ctx,
        {
          leitor: this.leitor(acesso),
          busca: q.busca,
          tipo: q.tipo,
          autorId: q.autor_id,
          criadoDe: q.de === undefined ? undefined : inicio(q.de),
          criadoAntesDe: q.ate === undefined ? undefined : new Date(inicio(q.ate).getTime() + DIA_MS),
        },
        { coluna, direcao: q.direcao },
        q,
      );
      return { itens: itens.map((a) => this.arquivoDto(a, acesso)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<ArquivoDto> {
    return this.executar(ator, (ctx) => this.arquivoSalvo(ctx, ator, id));
  }

  // ---------------------------------------------------------------- pastas

  private exigirNomePastaLivre(acesso: AcessoArquivos, nome: string, pastaPaiId: Id | null, ignorar: Id | null): void {
    const chave = nome.toLowerCase();
    if (acesso.pastas.some((p) => p.id !== ignorar && p.pastaPaiId === pastaPaiId && p.nome.toLowerCase() === chave)) throw new ErroConflito('Já existe uma pasta com este nome neste local.');
  }

  criarPasta(ator: UsuarioAutenticado, e: CriarPastaEntrada, meta: MetadadosRequisicao): Promise<PastaDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      if (e.pasta_pai_id !== null) this.exigirPasta(acesso, e.pasta_pai_id, NivelPermissaoArquivo.EDITAR);
      this.exigirNomePastaLivre(acesso, e.nome, e.pasta_pai_id, null);
      const id = await this.d.repo.criarPasta(ctx, { nome: e.nome, pastaPaiId: e.pasta_pai_id, criadoPorId: ator.usuarioId });
      await this.auditar(ctx, meta, 'arquivo.pasta.criar', 'pastas', id, { nome: e.nome, pasta_pai_id: e.pasta_pai_id });
      return this.pastaSalva(ctx, ator, id);
    });
  }

  /** Renomear exige EDITAR; mover muda quem herda acesso e exige GERENCIAR. */
  editarPasta(ator: UsuarioAutenticado, id: Id, e: EditarPastaEntrada, meta: MetadadosRequisicao): Promise<PastaDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const pasta = this.exigirPasta(acesso, id, NivelPermissaoArquivo.EDITAR);
      const nome = e.nome ?? pasta.nome;
      const paiId = e.pasta_pai_id === undefined ? pasta.pastaPaiId : e.pasta_pai_id;
      if (paiId !== pasta.pastaPaiId) {
        this.exigirPasta(acesso, id, NivelPermissaoArquivo.GERENCIAR);
        if (paiId !== null) {
          this.exigirPasta(acesso, paiId, NivelPermissaoArquivo.EDITAR);
          if (acesso.subarvore(id).includes(paiId)) throw new ErroValidacao(undefined, { pasta_pai_id: ['A pasta não pode ser movida para dentro dela mesma'] });
        }
      }
      this.exigirNomePastaLivre(acesso, nome, paiId, id);
      await this.d.repo.atualizarPasta(ctx, id, { nome, pastaPaiId: paiId });
      await this.auditar(ctx, meta, 'arquivo.pasta.editar', 'pastas', id, { nome_antes: pasta.nome, nome_depois: nome, pasta_pai_antes: pasta.pastaPaiId, pasta_pai_depois: paiId });
      return this.pastaSalva(ctx, ator, id);
    });
  }

  excluirPasta(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const pasta = this.exigirPasta(acesso, id, NivelPermissaoArquivo.GERENCIAR);
      const agora = this.d.relogio.agora();
      await this.d.repo.excluirPastas(ctx, acesso.subarvore(id), agora);
      await this.paraLixeira(ctx, ator, TipoItemLixeira.PASTA, id, agora);
      await this.auditar(ctx, meta, 'arquivo.pasta.excluir', 'pastas', id, { nome: pasta.nome });
    });
  }

  permissoesPasta(ator: UsuarioAutenticado, id: Id): Promise<PermissoesItemDto> {
    return this.executar(ator, async (ctx) => {
      const p = this.exigirPasta(await this.acesso(ctx, ator), id, NivelPermissaoArquivo.GERENCIAR);
      return { herda: p.herda, permissoes: p.permissoes };
    });
  }

  definirPermissoesPasta(ator: UsuarioAutenticado, id: Id, e: DefinirPermissoesEntrada, meta: MetadadosRequisicao): Promise<PermissoesItemDto> {
    return this.executar(ator, async (ctx) => {
      const antes = this.exigirPasta(await this.acesso(ctx, ator), id, NivelPermissaoArquivo.GERENCIAR);
      await this.exigirPermissoesValidas(ctx, e);
      await this.d.repo.permissoesPasta(ctx, id, e.herda, e.permissoes);
      await this.auditarPermissoes(ctx, meta, 'pastas', id, antes, e);
      return { herda: e.herda, permissoes: e.permissoes };
    });
  }

  private async exigirPermissoesValidas(ctx: ContextoTransacao, e: DefinirPermissoesEntrada): Promise<void> {
    if (e.herda && e.permissoes.length > 0) throw new ErroValidacao(undefined, { permissoes: ['Deixe a lista vazia para herdar da pasta acima'] });
    if (!(await this.d.repo.beneficiariosExistem(ctx, e.permissoes))) throw new ErroValidacao(undefined, { permissoes: ['Beneficiário não encontrado'] });
  }

  private auditarPermissoes(ctx: ContextoTransacao, meta: MetadadosRequisicao, entidade: 'pastas' | 'arquivos', id: Id, antes: PastaRegistro | ArquivoRegistro, e: DefinirPermissoesEntrada): Promise<void> {
    const texto = (l: DefinirPermissoesEntrada['permissoes']): string => l.map((p) => `${p.beneficiario}${p.beneficiario_id === null ? '' : `#${p.beneficiario_id}`}:${p.nivel}`).join(', ');
    return this.auditar(ctx, meta, 'arquivo.permissoes', entidade, id, {
      herda_antes: antes.herda,
      herda_depois: e.herda,
      permissoes_antes: texto(antes.permissoes),
      permissoes_depois: texto(e.permissoes),
    });
  }

  // ---------------------------------------------------------------- envio e versões

  /** RF-ARQ-03: um arquivo recusado não impede os demais. */
  async enviar(ator: UsuarioAutenticado, pastaId: Id, arquivos: AsyncIterable<ArquivoRecebido>, meta: MetadadosRequisicao): Promise<EnvioArquivoDto[]> {
    await this.executar(ator, async (ctx) => this.exigirPasta(await this.acesso(ctx, ator), pastaId, NivelPermissaoArquivo.EDITAR));
    const resultados: EnvioArquivoDto[] = [];
    for await (const recebido of arquivos) {
      try {
        resultados.push({ nome: recebido.nome, arquivo: await this.enviarUm(ator, pastaId, recebido, meta), erro: null });
      } catch (erro) {
        if (!(erro instanceof ErroDominio)) throw erro;
        resultados.push({ nome: recebido.nome, arquivo: null, erro: erro.message });
      }
    }
    if (resultados.length === 0) throw new ErroValidacao('Envie ao menos um arquivo.');
    return resultados;
  }

  private async enviarUm(ator: UsuarioAutenticado, pastaId: Id, { nome, conteudo }: ArquivoRecebido, meta: MetadadosRequisicao): Promise<ArquivoDto> {
    if (conteudo === null) throw new ErroValidacao('O arquivo excede o tamanho máximo permitido.');
    if (!editarArquivoEntradaSchema.safeParse({ nome }).success) throw new ErroValidacao('O nome do arquivo não é válido.');
    const { id: anexoId } = await this.d.envio.enviar(ator, { nome, conteudo }, {}, meta);
    try {
      return await this.executar(ator, async (ctx) => {
        const acesso = await this.acesso(ctx, ator);
        this.exigirPasta(acesso, pastaId, NivelPermissaoArquivo.EDITAR);
        const anexo = await this.d.anexos.buscarAnexo(ctx, anexoId);
        if (!anexo) throw new ErroConflito('O arquivo enviado não está mais disponível.');
        const texto = extrairTexto(anexo.mime_real, conteudo);
        const existente = await this.d.repo.buscarPorNome(ctx, pastaId, nome);
        let id: Id;
        if (existente) {
          const nivel = acesso.nivelArquivo(existente);
          if (nivel === null || !atende(nivel, NivelPermissaoArquivo.EDITAR)) throw new ErroConflito('Já existe um arquivo com este nome nesta pasta e você não pode alterá-lo.');
          id = existente.id;
          await this.gravarVersao(ctx, id, { numero: existente.versao.numero + 1, anexoId, enviadoPorId: ator.usuarioId, restauradaDe: null, texto });
        } else {
          id = await this.d.repo.criar(ctx, { nome, pastaId, criadoPorId: ator.usuarioId, anexoId, texto });
        }
        if (!(await this.d.conteudos.vincularAnexo(ctx, anexoId, TipoConteudo.ARQUIVO, id, ator.usuarioId))) throw new ErroConflito('O arquivo enviado não está mais disponível.');
        await this.auditar(ctx, meta, existente ? 'arquivo.nova_versao' : 'arquivo.enviar', 'arquivos', id, { nome, pasta_id: pastaId, versao: existente ? existente.versao.numero + 1 : 1 });
        return this.arquivoSalvo(ctx, ator, id);
      });
    } catch (erro) {
      await this.executar(ator, (ctx) => this.descartarEnvio(ctx, anexoId));
      throw erro;
    }
  }

  private async descartarEnvio(ctx: ContextoTransacao, anexoId: Id): Promise<void> {
    const anexo = await this.d.anexos.buscarAnexo(ctx, anexoId);
    if (anexo) await this.removerBinario(ctx, anexo);
  }

  private async removerBinario(ctx: ContextoTransacao, anexo: { id: Id; chave: string }): Promise<void> {
    await this.d.anexos.excluirAnexo(ctx, anexo.id, this.d.relogio.agora());
    await this.d.fila.enfileirar(ctx, { tipo: TAREFA_REMOVER_ARQUIVO, carga: { chave: anexo.chave } });
  }

  private async gravarVersao(ctx: ContextoTransacao, id: Id, v: Parameters<RepositorioArquivos['novaVersao']>[2]): Promise<void> {
    if (!(await this.d.repo.novaVersao(ctx, id, v))) throw new ErroConflito('Outra pessoa acabou de enviar uma nova versão deste arquivo. Tente novamente.');
  }

  versoes(ator: UsuarioAutenticado, id: Id): Promise<VersaoArquivoDto[]> {
    return this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.VER);
      return (await this.d.repo.versoes(ctx, id)).map((v) => ({
        numero: v.numero,
        atual: v.numero === arquivo.versao.numero,
        enviado_por: v.enviadoPor,
        tamanho_bytes: v.anexo.tamanho_bytes,
        mime: v.anexo.mime_real,
        status_antivirus: v.anexo.status_antivirus,
        restaurada_de_numero: v.restauradaDe,
        criado_em: v.criadoEm.toISOString(),
      }));
    });
  }

  /** RF-ARQ-05: restaurar cria uma versão nova com o conteúdo da antiga; o histórico não muda. */
  restaurarVersao(ator: UsuarioAutenticado, id: Id, numero: number, meta: MetadadosRequisicao): Promise<ArquivoDto> {
    return this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.EDITAR);
      if (numero === arquivo.versao.numero) throw new ErroConflito('Esta já é a versão atual.');
      const { anexo } = await this.exigirVersao(ctx, arquivo, numero);
      this.exigirLiberado(anexo);
      const texto = extrairTexto(anexo.mime_real, await this.d.armazenamento.ler(anexo.chave));
      const nova = arquivo.versao.numero + 1;
      await this.gravarVersao(ctx, id, { numero: nova, anexoId: anexo.id, enviadoPorId: ator.usuarioId, restauradaDe: numero, texto });
      await this.auditar(ctx, meta, 'arquivo.restaurar_versao', 'arquivos', id, { restaurada_de: numero, versao: nova });
      return this.arquivoSalvo(ctx, ator, id);
    });
  }

  // ---------------------------------------------------------------- arquivo

  editar(ator: UsuarioAutenticado, id: Id, e: EditarArquivoEntrada, meta: MetadadosRequisicao): Promise<ArquivoDto> {
    return this.executar(ator, async (ctx) => {
      const { arquivo, acesso } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.EDITAR);
      const nome = e.nome ?? arquivo.nome;
      const pastaId = e.pasta_id ?? arquivo.pastaId;
      if (extensaoDe(nome) !== extensaoDe(arquivo.nome)) throw new ErroValidacao(undefined, { nome: ['A extensão do arquivo não pode mudar'] });
      if (pastaId !== arquivo.pastaId) {
        this.exigirNivel(acesso.nivelArquivo(arquivo), NivelPermissaoArquivo.GERENCIAR, 'Arquivo não encontrado.');
        this.exigirPasta(acesso, pastaId, NivelPermissaoArquivo.EDITAR);
      }
      const homonimo = await this.d.repo.buscarPorNome(ctx, pastaId, nome);
      if (homonimo && homonimo.id !== id) throw new ErroConflito('Já existe um arquivo com este nome nesta pasta.');
      await this.d.repo.atualizar(ctx, id, { nome, pastaId });
      await this.auditar(ctx, meta, 'arquivo.editar', 'arquivos', id, { nome_antes: arquivo.nome, nome_depois: nome, pasta_antes: arquivo.pastaId, pasta_depois: pastaId });
      return this.arquivoSalvo(ctx, ator, id);
    });
  }

  permissoesArquivo(ator: UsuarioAutenticado, id: Id): Promise<PermissoesItemDto> {
    return this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.GERENCIAR);
      return { herda: arquivo.herda, permissoes: arquivo.permissoes };
    });
  }

  definirPermissoesArquivo(ator: UsuarioAutenticado, id: Id, e: DefinirPermissoesEntrada, meta: MetadadosRequisicao): Promise<PermissoesItemDto> {
    return this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.GERENCIAR);
      await this.exigirPermissoesValidas(ctx, e);
      await this.d.repo.permissoesArquivo(ctx, id, e.herda, e.permissoes);
      await this.auditarPermissoes(ctx, meta, 'arquivos', id, arquivo, e);
      return { herda: e.herda, permissoes: e.permissoes };
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.GERENCIAR);
      const agora = this.d.relogio.agora();
      await this.d.repo.excluirArquivo(ctx, id, agora);
      await this.paraLixeira(ctx, ator, TipoItemLixeira.ARQUIVO, id, agora);
      await this.auditar(ctx, meta, 'arquivo.excluir', 'arquivos', id, { nome: arquivo.nome });
    });
  }

  // ---------------------------------------------------------------- leitura do binário

  /** RF-ARQ-04: exibição no navegador; exige só VER. */
  async preVisualizar(ator: UsuarioAutenticado, id: Id, numero: number | undefined): Promise<ArquivoParaDownload> {
    const { nome, anexo } = await this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.VER);
      const versao = await this.exigirVersao(ctx, arquivo, numero);
      this.exigirLiberado(versao.anexo);
      return { nome: arquivo.nome, anexo: versao.anexo };
    });
    if (!preVisualizavel(anexo.mime_real)) throw new ErroValidacao('Este tipo de arquivo não tem pré-visualização.');
    return { nome, tipoMime: anexo.mime_real, conteudo: await this.d.armazenamento.ler(anexo.chave) };
  }

  private async registrarSaida(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, numero: number | undefined): Promise<{ nome: string; anexo: AnexoInterno }> {
    const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.BAIXAR);
    const versao = await this.exigirVersao(ctx, arquivo, numero);
    this.exigirLiberado(versao.anexo);
    await this.d.repo.registrarDownload(ctx, id, versao.id, ator.usuarioId);
    return { nome: arquivo.nome, anexo: versao.anexo };
  }

  async baixar(ator: UsuarioAutenticado, id: Id, numero: number | undefined): Promise<ArquivoParaDownload> {
    const { nome, anexo } = await this.executar(ator, (ctx) => this.registrarSaida(ctx, ator, id, numero));
    return { nome, tipoMime: anexo.mime_real, conteudo: await this.d.armazenamento.ler(anexo.chave) };
  }

  downloads(ator: UsuarioAutenticado, id: Id, p: PaginacaoEntrada): Promise<ResultadoPaginado<DownloadArquivoDto>> {
    return this.executar(ator, async (ctx) => {
      await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.GERENCIAR);
      const { itens, total } = await this.d.repo.downloads(ctx, id, p);
      return { itens, paginacao: calcularPaginacaoMeta(p, total) };
    });
  }

  criarLink(ator: UsuarioAutenticado, id: Id, e: CriarLinkDownloadEntrada, meta: MetadadosRequisicao): Promise<LinkDownloadDto> {
    return this.executar(ator, async (ctx) => {
      const { arquivo } = await this.exigirArquivo(ctx, ator, id, NivelPermissaoArquivo.BAIXAR);
      const versao = await this.exigirVersao(ctx, arquivo, e.versao);
      this.exigirLiberado(versao.anexo);
      const token = gerarTokenOpaco(ator.empresaId);
      const expiraEm = new Date(this.d.relogio.agora().getTime() + e.validade_minutos * 60_000);
      await this.d.repo.criarLink(ctx, { arquivoId: id, versaoId: versao.id, usuarioId: ator.usuarioId, tokenHash: hashTokenOpaco(token, this.d.pepper), expiraEm });
      await this.auditar(ctx, meta, 'arquivo.criar_link', 'arquivos', id, { versao: versao.numero, expira_em: expiraEm.toISOString() });
      return { token, expira_em: expiraEm.toISOString() };
    });
  }

  /** RN-ARQ-03: vencido, de outra pessoa ou sem acesso atual ao arquivo → 404. */
  async baixarPorLink(ator: UsuarioAutenticado, token: string): Promise<ArquivoParaDownload> {
    const invalido = (): ErroNaoEncontrado => new ErroNaoEncontrado('Link inválido ou expirado.');
    if (empresaDoTokenOpaco(token) !== ator.empresaId) throw invalido();
    const { nome, anexo } = await this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const link = await this.d.repo.buscarLink(ctx, hashTokenOpaco(token, this.d.pepper));
      if (!link || link.usuarioId !== ator.usuarioId || link.revogadoEm !== null || link.expiraEm <= agora) throw invalido();
      const saida = await this.registrarSaida(ctx, ator, link.arquivoId, link.versaoNumero).catch((erro: unknown) => {
        throw erro instanceof ErroProibido ? invalido() : erro;
      });
      await this.d.repo.marcarLinkUsado(ctx, link.id, agora);
      return saida;
    });
    return { nome, tipoMime: anexo.mime_real, conteudo: await this.d.armazenamento.ler(anexo.chave) };
  }

  // ---------------------------------------------------------------- lixeira (RF-ARQ-08)

  private paraLixeira(ctx: ContextoTransacao, ator: UsuarioAutenticado, tipo: TipoItemLixeira, itemId: Id, agora: Date): Promise<void> {
    return this.d.repo.criarItemLixeira(ctx, { tipo, itemId, excluidoPorId: ator.usuarioId, expurgarEm: new Date(agora.getTime() + DIAS_LIXEIRA * DIA_MS) });
  }

  /** Cada pessoa vê o que excluiu; a gestão do módulo vê tudo. */
  lixeira(ator: UsuarioAutenticado, p: PaginacaoEntrada): Promise<ResultadoPaginado<ItemLixeiraDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.lixeira(ctx, this.gerencia(ator) ? null : ator.usuarioId, p);
      return {
        itens: itens.map((i) => ({ id: i.id, tipo: i.tipo, nome: i.nome, excluido_por: i.excluidoPor, excluido_em: i.excluidoEm.toISOString(), expurgar_em: i.expurgarEm.toISOString() })),
        paginacao: calcularPaginacaoMeta(p, total),
      };
    });
  }

  restaurar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const item = await this.d.repo.buscarItemLixeira(ctx, id);
      if (!item || (item.excluidoPor.id !== ator.usuarioId && !this.gerencia(ator))) throw new ErroNaoEncontrado('Item não encontrado na lixeira.');
      const acesso = await this.acesso(ctx, ator);
      if (item.pastaId !== null && !acesso.obter(item.pastaId)) throw new ErroConflito('A pasta de origem também foi excluída. Restaure-a primeiro.');
      await this.exigirNomeLivreNaRestauracao(ctx, acesso, item);
      await this.d.repo.restaurar(ctx, item, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'arquivo.restaurar', item.tipo === TipoItemLixeira.PASTA ? 'pastas' : 'arquivos', item.itemId, { nome: item.nome });
    });
  }

  private async exigirNomeLivreNaRestauracao(ctx: ContextoTransacao, acesso: AcessoArquivos, item: ItemLixeiraRegistro): Promise<void> {
    if (item.tipo === TipoItemLixeira.PASTA) this.exigirNomePastaLivre(acesso, item.nome, item.pastaId, null);
    else if (item.pastaId !== null && (await this.d.repo.buscarPorNome(ctx, item.pastaId, item.nome))) throw new ErroConflito('Já existe um arquivo com este nome na pasta de origem.');
  }

  /** Job: apaga os binários do que passou do prazo na lixeira. */
  async expurgar(ctx: ContextoTransacao, agora: Date): Promise<void> {
    for (const item of await this.d.repo.aExpurgar(ctx, agora, LOTE_EXPURGO)) {
      for (const anexo of await this.d.repo.expurgar(ctx, item)) await this.removerBinario(ctx, anexo);
      await this.d.auditoria.registrar(ctx, { acao: 'arquivo.expurgar', entidade: item.tipo === TipoItemLixeira.PASTA ? 'pastas' : 'arquivos', entidadeId: item.itemId });
    }
  }
}
