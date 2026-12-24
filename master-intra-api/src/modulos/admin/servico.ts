import { randomUUID } from 'node:crypto';
import {
  avisosObrigatoriosSchema,
  calcularPaginacaoMeta,
  ChaveParametro,
  configuracaoSegurancaSchema,
  feriadosSchema,
  imagensIdentidadeSchema,
  modelosMensagemSchema,
  SENHA_TAMANHO_MINIMO,
  SlotImagemIdentidade,
  StatusAntivirus,
  type ArmazenamentoModuloDto,
  type AvisosObrigatoriosDto,
  type ConfiguracaoSegurancaDto,
  type ExportarAuditoriaQuery,
  type FeriadosDto,
  type IdentidadeVisualDto,
  type ListarAuditoriaQuery,
  type ModelosMensagemDto,
  type ModuloMenuAdminDto,
  type SalvarIdentidadeEntrada,
  type SalvarMenuEntrada,
  type SalvarServidorEmailEntrada,
  type ServidorEmailDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import { validarArquivo, type RegrasUpload } from '../../compartilhado/arquivos/validarArquivo.js';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import { lerParametro, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type {
  ArmazenamentoArquivos,
  Antivirus,
  CifraCampos,
  ContextoTransacao,
  RegistradorAuditoria,
  UnidadeTrabalho,
  ValorJson,
} from '../../compartilhado/ports/index.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import { COLUNAS_ORDENACAO_AUDITORIA, type FiltroAuditoria, type RepositorioAdmin } from './ports.js';

export const LIMITE_EXPORTACAO_AUDITORIA = 50_000;
const EXTENSOES_IMAGEM = ['png', 'jpg', 'jpeg', 'webp'] as const;

export const SEGURANCA_PADRAO: ConfiguracaoSegurancaDto = {
  sessao_inatividade_minutos: 30,
  senha_tamanho_minimo: SENHA_TAMANHO_MINIMO,
  senha_expira_dias: null,
  tentativas_bloqueio: 5,
  mfa_obrigatorio_administradores: false,
};

/** Forma gravada do servidor de e-mail: senha apenas cifrada, nunca devolvida. */
const servidorEmailGravadoSchema = z.object({
  host: z.string(),
  porta: z.number().int(),
  seguro: z.boolean(),
  usuario: z.string().nullable(),
  remetente: z.string(),
  senha_cifrada: z.string().nullable(),
});
type ServidorEmailGravado = z.infer<typeof servidorEmailGravadoSchema>;

export interface ImagemIdentidade {
  conteudo: Buffer;
  tipoMime: string;
}

function filtroAuditoria(q: Pick<ListarAuditoriaQuery, 'ator_id' | 'acao' | 'entidade' | 'de' | 'ate'>): FiltroAuditoria {
  const de = q.de ? new Date(q.de) : undefined;
  const ate = q.ate ? new Date(q.ate) : undefined;
  if (de && ate && de > ate) throw new ErroValidacao('Período inválido: "de" posterior a "ate"');
  return {
    ...(q.ator_id ? { atorId: q.ator_id } : {}),
    ...(q.acao ? { acao: q.acao } : {}),
    ...(q.entidade ? { entidade: q.entidade } : {}),
    ...(de ? { de } : {}),
    ...(ate ? { ate } : {}),
  };
}

/** Administração da empresa (RF-ADM-01..08) + consulta/exportação da auditoria. */
export class ServicoAdmin {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: RepositorioAdmin,
    private readonly parametros: RepositorioParametros,
    private readonly cifra: CifraCampos,
    private readonly armazenamento: ArmazenamentoArquivos,
    private readonly antivirus: Antivirus,
    private readonly auditoria: RegistradorAuditoria,
    private readonly regras: RegrasUpload,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, antesDepois?: ValorJson): Promise<void> {
    return this.auditoria.registrar(ctx, {
      acao,
      entidade,
      ...(antesDepois === undefined ? {} : { antesDepois }),
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }

  /** Lê/grava um parâmetro validado e audita a alteração (sem valores sensíveis). */
  private parametro<S extends z.ZodType<object>>(chave: ChaveParametro, schema: S, padrao: z.output<S>) {
    return {
      ler: (ator: UsuarioAutenticado): Promise<z.output<S>> =>
        this.executar(ator, (ctx) => lerParametro(this.parametros, ctx, chave, schema, padrao)),
      salvar: (ator: UsuarioAutenticado, valor: z.output<S>, meta: MetadadosRequisicao): Promise<z.output<S>> =>
        this.executar(ator, async (ctx) => {
          const json = paraJson(valor);
          if (typeof json !== 'object' || json === null || Array.isArray(json)) throw new ErroValidacao();
          await this.parametros.salvar(ctx, chave, json);
          await this.auditar(ctx, meta, 'admin.parametro.salvar', 'parametros_empresa', { chave });
          return lerParametro(this.parametros, ctx, chave, schema, padrao);
        }),
    };
  }

  readonly seguranca = this.parametro(ChaveParametro.SEGURANCA, configuracaoSegurancaSchema, SEGURANCA_PADRAO);
  readonly modelosMensagem = this.parametro(ChaveParametro.MODELOS_MENSAGEM, modelosMensagemSchema, { modelos: [] } satisfies ModelosMensagemDto);
  readonly feriados = this.parametro(ChaveParametro.FERIADOS, feriadosSchema, { feriados: [] } satisfies FeriadosDto);
  readonly avisosObrigatorios = this.parametro(ChaveParametro.AVISOS_OBRIGATORIOS, avisosObrigatoriosSchema, { modulos: [] } satisfies AvisosObrigatoriosDto);

  // ---------------- Menu ----------------
  menu(ator: UsuarioAutenticado): Promise<ModuloMenuAdminDto[]> {
    return this.executar(ator, (ctx) => this.repo.listarMenu(ctx));
  }

  salvarMenu(ator: UsuarioAutenticado, entrada: SalvarMenuEntrada, meta: MetadadosRequisicao): Promise<ModuloMenuAdminDto[]> {
    const codigos = entrada.modulos.map((m) => m.codigo);
    if (new Set(codigos).size !== codigos.length) throw new ErroValidacao('Módulo repetido');
    return this.executar(ator, async (ctx) => {
      const antes = await this.repo.listarMenu(ctx);
      await this.repo.salvarMenu(ctx, entrada.modulos);
      const depois = await this.repo.listarMenu(ctx);
      await this.auditar(ctx, meta, 'admin.menu.salvar', 'modulos_configuracao', paraJson({ antes, depois }));
      return depois;
    });
  }

  // ---------------- Identidade visual ----------------
  identidade(ator: UsuarioAutenticado): Promise<IdentidadeVisualDto> {
    return this.executar(ator, (ctx) => this.identidadeNoContexto(ctx));
  }

  private async identidadeNoContexto(ctx: ContextoTransacao): Promise<IdentidadeVisualDto> {
    const atual = await this.repo.identidade(ctx);
    if (!atual) throw new ErroNaoEncontrado();
    const imagens = await lerParametro(this.parametros, ctx, ChaveParametro.IMAGENS_IDENTIDADE, imagensIdentidadeSchema, { FUNDO_LOGIN: null, ICONE: null });
    return {
      nome_exibicao: atual.nome_exibicao,
      cor_primaria: atual.cor_primaria,
      cor_destaque: atual.cor_destaque,
      imagens: { LOGO: atual.logoChave !== null, FUNDO_LOGIN: imagens.FUNDO_LOGIN !== null, ICONE: imagens.ICONE !== null },
    };
  }

  salvarIdentidade(ator: UsuarioAutenticado, entrada: SalvarIdentidadeEntrada, meta: MetadadosRequisicao): Promise<IdentidadeVisualDto> {
    return this.executar(ator, async (ctx) => {
      await this.repo.salvarIdentidade(ctx, entrada);
      await this.auditar(ctx, meta, 'admin.identidade.salvar', 'configuracoes_sistema', paraJson({ depois: entrada }));
      return this.identidadeNoContexto(ctx);
    });
  }

  private async chaveImagem(ctx: ContextoTransacao, slot: SlotImagemIdentidade): Promise<string | null> {
    if (slot === SlotImagemIdentidade.LOGO) return (await this.repo.identidade(ctx))?.logoChave ?? null;
    const imagens = await lerParametro(this.parametros, ctx, ChaveParametro.IMAGENS_IDENTIDADE, imagensIdentidadeSchema, { FUNDO_LOGIN: null, ICONE: null });
    return imagens[slot];
  }

  private async definirImagem(ctx: ContextoTransacao, slot: SlotImagemIdentidade, chave: string | null): Promise<string | null> {
    if (slot === SlotImagemIdentidade.LOGO) return this.repo.definirLogo(ctx, chave);
    const imagens = await lerParametro(this.parametros, ctx, ChaveParametro.IMAGENS_IDENTIDADE, imagensIdentidadeSchema, { FUNDO_LOGIN: null, ICONE: null });
    await this.parametros.salvar(ctx, ChaveParametro.IMAGENS_IDENTIDADE, { ...imagens, [slot]: chave });
    return imagens[slot];
  }

  /** Upload de imagem da identidade: só raster (sem SVG), MIME real conferido e antivírus. */
  async enviarImagem(
    ator: UsuarioAutenticado,
    slot: SlotImagemIdentidade,
    arquivo: { nome: string; conteudo: Buffer },
    meta: MetadadosRequisicao,
  ): Promise<IdentidadeVisualDto> {
    const validado = await validarArquivo(arquivo.nome, arquivo.conteudo, {
      extensoesPermitidas: EXTENSOES_IMAGEM,
      tamanhoMaximoBytes: this.regras.tamanhoMaximoBytes,
    });
    const varredura = await this.antivirus.verificar(arquivo.conteudo);
    if (varredura.status !== StatusAntivirus.LIMPO && varredura.status !== StatusAntivirus.NAO_VERIFICADO) {
      throw new ErroValidacao('A imagem não pôde ser verificada com segurança.');
    }
    const chave = `identidade/${ator.empresaId}/${slot.toLowerCase()}-${randomUUID()}.${validado.extensao}`;
    await this.armazenamento.salvar(chave, arquivo.conteudo, validado.mimeReal);
    try {
      const { anterior, dto } = await this.executar(ator, async (ctx) => {
        const anterior = await this.definirImagem(ctx, slot, chave);
        await this.auditar(ctx, meta, 'admin.identidade.imagem', 'configuracoes_sistema', { slot, sha256: validado.sha256 });
        return { anterior, dto: await this.identidadeNoContexto(ctx) };
      });
      if (anterior) await this.armazenamento.remover(anterior).catch(() => undefined);
      return dto;
    } catch (erro) {
      await this.armazenamento.remover(chave).catch(() => undefined);
      throw erro;
    }
  }

  async removerImagem(ator: UsuarioAutenticado, slot: SlotImagemIdentidade, meta: MetadadosRequisicao): Promise<IdentidadeVisualDto> {
    const { anterior, dto } = await this.executar(ator, async (ctx) => {
      const anterior = await this.definirImagem(ctx, slot, null);
      if (!anterior) throw new ErroNaoEncontrado();
      await this.auditar(ctx, meta, 'admin.identidade.imagem_remover', 'configuracoes_sistema', { slot });
      return { anterior, dto: await this.identidadeNoContexto(ctx) };
    });
    await this.armazenamento.remover(anterior).catch(() => undefined);
    return dto;
  }

  async lerImagem(ator: UsuarioAutenticado, slot: SlotImagemIdentidade): Promise<ImagemIdentidade> {
    const chave = await this.executar(ator, (ctx) => this.chaveImagem(ctx, slot));
    if (!chave) throw new ErroNaoEncontrado();
    const extensao = chave.slice(chave.lastIndexOf('.') + 1);
    const tipoMime = extensao === 'png' ? 'image/png' : extensao === 'webp' ? 'image/webp' : 'image/jpeg';
    return { conteudo: await this.armazenamento.ler(chave), tipoMime };
  }

  // ---------------- Servidor de e-mail ----------------
  private async servidorGravado(ctx: ContextoTransacao): Promise<ServidorEmailGravado | null> {
    const valor = await this.parametros.obter(ctx, ChaveParametro.SERVIDOR_EMAIL);
    const r = valor === null ? null : servidorEmailGravadoSchema.safeParse(valor);
    return r?.success ? r.data : null;
  }

  private dtoServidor(g: ServidorEmailGravado | null): ServidorEmailDto | null {
    return g ? { host: g.host, porta: g.porta, seguro: g.seguro, usuario: g.usuario, remetente: g.remetente, senha_definida: g.senha_cifrada !== null } : null;
  }

  servidorEmail(ator: UsuarioAutenticado): Promise<ServidorEmailDto | null> {
    return this.executar(ator, async (ctx) => this.dtoServidor(await this.servidorGravado(ctx)));
  }

  salvarServidorEmail(ator: UsuarioAutenticado, entrada: SalvarServidorEmailEntrada, meta: MetadadosRequisicao): Promise<ServidorEmailDto | null> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.servidorGravado(ctx);
      const senhaCifrada =
        entrada.senha === undefined ? (atual?.senha_cifrada ?? null) : entrada.senha === null ? null : this.cifra.cifrar(entrada.senha);
      const gravado: ServidorEmailGravado = {
        host: entrada.host,
        porta: entrada.porta,
        seguro: entrada.seguro,
        usuario: entrada.usuario ?? null,
        remetente: entrada.remetente,
        senha_cifrada: senhaCifrada,
      };
      await this.parametros.salvar(ctx, ChaveParametro.SERVIDOR_EMAIL, gravado);
      // Auditoria apenas com metadados: nunca a senha (nem cifrada).
      await this.auditar(ctx, meta, 'admin.servidor_email.salvar', 'parametros_empresa', {
        host: gravado.host,
        porta: gravado.porta,
        senha_alterada: entrada.senha !== undefined,
      });
      return this.dtoServidor(gravado);
    });
  }

  // ---------------- Armazenamento ----------------
  armazenamentoPorModulo(ator: UsuarioAutenticado): Promise<ArmazenamentoModuloDto[]> {
    return this.executar(ator, (ctx) => this.repo.armazenamentoPorModulo(ctx));
  }

  // ---------------- Auditoria ----------------
  listarAuditoria(ator: UsuarioAutenticado, query: ListarAuditoriaQuery) {
    return this.executar(ator, async (ctx) => {
      const pagina = await this.repo.listarAuditoria(ctx, {
        ...filtroAuditoria(query),
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor: resolverOrdenacao(query.ordenar_por, COLUNAS_ORDENACAO_AUDITORIA, 'ocorrido_em'),
        direcao: query.ordenar_por ? query.direcao : 'desc',
      });
      return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
    });
  }

  exportarAuditoria(ator: UsuarioAutenticado, query: ExportarAuditoriaQuery, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    return this.executar(ator, async (ctx) => {
      const filtro = filtroAuditoria(query);
      const linhas = await this.repo.auditoriaParaExportar(ctx, filtro, LIMITE_EXPORTACAO_AUDITORIA);
      await this.auditar(ctx, meta, 'admin.auditoria.exportar', 'logs_auditoria', { formato: query.formato, linhas: linhas.length });
      return exportarPlanilha(
        query.formato,
        'Auditoria',
        [
          { titulo: 'ID', valor: (l) => l.id },
          { titulo: 'Ocorrido em', valor: (l) => l.ocorrido_em, largura: 26 },
          { titulo: 'Ator', valor: (l) => l.ator_id },
          { titulo: 'Ação', valor: (l) => l.acao, largura: 32 },
          { titulo: 'Entidade', valor: (l) => l.entidade, largura: 24 },
          { titulo: 'ID da entidade', valor: (l) => l.entidade_id },
          { titulo: 'Detalhes', valor: (l) => (l.antes_depois === null ? null : JSON.stringify(l.antes_depois)), largura: 60 },
          { titulo: 'Requisição', valor: (l) => l.id_requisicao },
        ],
        linhas,
      );
    });
  }
}
