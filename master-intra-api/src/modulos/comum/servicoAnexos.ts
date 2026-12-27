import { randomUUID } from 'node:crypto';
import { StatusAntivirus, TipoConteudo, type AnexoDto, type CamposEnvioAnexo, type Id } from '@master-intra/contratos';
import { validarArquivo, type RegrasUpload } from '../../compartilhado/arquivos/validarArquivo.js';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ManipuladorTarefa } from '../../compartilhado/fila/worker.js';
import type {
  Antivirus,
  ArmazenamentoArquivos,
  ContextoTransacao,
  FilaTarefas,
  RegistradorAuditoria,
  Relogio,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import type { ControleAcessoConteudo } from './acessoConteudo.js';
import type { AnexoInterno, RepositorioComum } from './ports.js';

export const TAREFA_REVERIFICAR_ANEXO = 'anexo.reverificar';

const TIPOS_SO_NO_MODULO: ReadonlySet<TipoConteudo> = new Set([
  TipoConteudo.ALBUM,
  TipoConteudo.VIDEO,
  TipoConteudo.EVENTO,
  TipoConteudo.SORTEIO,
  TipoConteudo.IDEIA,
  TipoConteudo.ITEM_CONHECIMENTO,
  TipoConteudo.CURSO,
  TipoConteudo.REQUISICAO,
  TipoConteudo.DOCUMENTO,
  TipoConteudo.RECURSO,
  TipoConteudo.RESERVA,
  TipoConteudo.TAREFA,
  TipoConteudo.ARQUIVO,
]);

export interface ArquivoEnviado {
  nome: string;
  conteudo: Buffer;
}

export interface ArquivoParaDownload {
  nome: string;
  tipoMime: string;
  conteudo: Buffer;
}

function dto(anexo: AnexoInterno): AnexoDto {
  const { enviadoPorId: _enviadoPorId, chave: _chave, ...publico } = anexo;
  return publico;
}

/** Upload seguro (RNF-SEG): MIME real + extensão + SHA-256 + antivírus; download só com visibilidade do pai. */
export class ServicoAnexos {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: RepositorioComum,
    private readonly acesso: ControleAcessoConteudo,
    private readonly armazenamento: ArmazenamentoArquivos,
    private readonly antivirus: Antivirus,
    private readonly fila: FilaTarefas,
    private readonly auditoria: RegistradorAuditoria,
    private readonly relogio: Relogio,
    private readonly regras: RegrasUpload,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  /** Anexo acessível ao ator ou 404 (CA-04). */
  private async exigirAcessivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<{ anexo: AnexoInterno; gerencia: boolean }> {
    const anexo = await this.repo.buscarAnexo(ctx, id);
    if (!anexo) throw new ErroNaoEncontrado('Anexo não encontrado.');
    if (anexo.recurso_id === null || anexo.recurso_tipo === null) {
      if (anexo.enviadoPorId !== ator.usuarioId) throw new ErroNaoEncontrado('Anexo não encontrado.');
      return { anexo, gerencia: false };
    }
    // Servidos só pelas rotas do módulo, que aplicam ocultação e remoção de metadados (RN-GAL-01/02).
    if (TIPOS_SO_NO_MODULO.has(anexo.recurso_tipo)) throw new ErroNaoEncontrado('Anexo não encontrado.');
    const conteudo = await this.acesso.exigirVisivel(ctx, ator, anexo.recurso_id);
    if (conteudo.tipo !== anexo.recurso_tipo) throw new ErroNaoEncontrado('Anexo não encontrado.');
    return { anexo, gerencia: conteudo.gerencia };
  }

  async enviar(ator: UsuarioAutenticado, arquivo: ArquivoEnviado, campos: CamposEnvioAnexo, meta: MetadadosRequisicao): Promise<AnexoDto> {
    if (campos.recurso_id !== undefined) {
      const recursoId = campos.recurso_id;
      await this.executar(ator, async (ctx) => {
        const conteudo = await this.acesso.exigirAutorOuGestor(ctx, ator, recursoId);
        if (conteudo.tipo !== campos.recurso_tipo) throw new ErroNaoEncontrado('Conteúdo não encontrado.');
      });
    }

    const validado = await validarArquivo(arquivo.nome, arquivo.conteudo, this.regras);
    const varredura = await this.antivirus.verificar(arquivo.conteudo);
    if (varredura.status === StatusAntivirus.INFECTADO) {
      await this.executar(ator, (ctx) =>
        this.auditoria.registrar(ctx, {
          acao: 'anexo.rejeitar_infectado',
          entidade: 'anexos',
          antesDepois: { sha256: validado.sha256, ameaca: varredura.ameaca },
          idRequisicao: meta.idRequisicao,
          ipHash: meta.ipHash,
        }),
      );
      throw new ErroValidacao('O arquivo foi bloqueado pela verificação de segurança.');
    }

    const chave = `anexos/${ator.empresaId}/${randomUUID()}.${validado.extensao}`;
    await this.armazenamento.salvar(chave, arquivo.conteudo, validado.mimeReal);
    try {
      const anexo = await this.executar(ator, async (ctx) => {
        const criado = await this.repo.criarAnexo(ctx, {
          recursoTipo: campos.recurso_tipo ?? null,
          recursoId: campos.recurso_id ?? null,
          enviadoPorId: ator.usuarioId,
          nomeOriginal: arquivo.nome.slice(0, 255),
          mimeReal: validado.mimeReal,
          tamanhoBytes: validado.tamanhoBytes,
          sha256: validado.sha256,
          chave,
          statusAntivirus: varredura.status,
        });
        if (varredura.status === StatusAntivirus.PENDENTE) {
          await this.fila.enfileirar(ctx, { tipo: TAREFA_REVERIFICAR_ANEXO, carga: { anexo_id: criado.id } });
        }
        await this.auditoria.registrar(ctx, {
          acao: 'anexo.enviar',
          entidade: 'anexos',
          entidadeId: criado.id,
          antesDepois: { mime: validado.mimeReal, tamanho_bytes: validado.tamanhoBytes, sha256: validado.sha256 },
          idRequisicao: meta.idRequisicao,
          ipHash: meta.ipHash,
        });
        return criado;
      });
      return dto(anexo);
    } catch (erro) {
      await this.armazenamento.remover(chave).catch(() => undefined);
      throw erro;
    }
  }

  obter(ator: UsuarioAutenticado, id: Id): Promise<AnexoDto> {
    return this.executar(ator, async (ctx) => dto((await this.exigirAcessivel(ctx, ator, id)).anexo));
  }

  /** Download: visibilidade do pai (404) e antivírus concluído (PENDENTE → 409). */
  async baixar(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => (await this.exigirAcessivel(ctx, ator, id)).anexo);
    if (anexo.status_antivirus === StatusAntivirus.PENDENTE) throw new ErroConflito('O arquivo ainda está em verificação.');
    if (anexo.status_antivirus !== StatusAntivirus.LIMPO && anexo.status_antivirus !== StatusAntivirus.NAO_VERIFICADO) {
      throw new ErroNaoEncontrado('Anexo não encontrado.');
    }
    return { nome: anexo.nome_original, tipoMime: anexo.mime_real, conteudo: await this.armazenamento.ler(anexo.chave) };
  }

  /** Exclusão lógica (remoção física no expurgo de guarda): quem enviou ou gestor do módulo. */
  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const { anexo, gerencia } = await this.exigirAcessivel(ctx, ator, id);
      if (anexo.enviadoPorId !== ator.usuarioId && !gerencia) throw new ErroProibido();
      await this.repo.excluirAnexo(ctx, id, this.relogio.agora());
      await this.auditoria.registrar(ctx, {
        acao: 'anexo.excluir',
        entidade: 'anexos',
        entidadeId: id,
        antesDepois: { sha256: anexo.sha256 },
        idRequisicao: meta.idRequisicao,
        ipHash: meta.ipHash,
      });
    });
  }

  /** Tarefa de fila: reverifica anexos PENDENTE; continuar PENDENTE gera nova tentativa com backoff. */
  manipuladorReverificacao(): ManipuladorTarefa {
    return async (ctx, carga) => {
      const id = carga['anexo_id'];
      if (typeof id !== 'number') return;
      const anexo = await this.repo.buscarAnexo(ctx, id);
      if (!anexo || anexo.status_antivirus !== StatusAntivirus.PENDENTE) return;
      const resultado = await this.antivirus.verificar(await this.armazenamento.ler(anexo.chave));
      if (resultado.status === StatusAntivirus.PENDENTE) throw new Error('Antivírus indisponível');
      await this.repo.definirStatusAntivirus(ctx, id, resultado.status);
    };
  }
}
