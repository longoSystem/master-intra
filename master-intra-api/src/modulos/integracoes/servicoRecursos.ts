import { createHash, randomUUID } from 'node:crypto';
import {
  calcularPaginacaoMeta,
  EventoWebhook,
  resultadoImportacaoApiSchema,
  SituacaoImportacaoApi,
  type ChamadaApiDto,
  type Id,
  type ImportacaoEntrada,
  type ListarChamadasQuery,
  type ProtocoloImportacaoDto,
  type ResultadoImportacaoApiDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroImagemInvalida, type ProcessadorImagem } from '../../compartilhado/arquivos/processadorImagem.js';
import { ErroConflito, ErroDominio, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type {
  ArmazenamentoArquivos,
  CargaTarefa,
  ContextoTransacao,
  FilaTarefas,
  PublicadorEventosIntegracao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import { TAREFA_REMOVER_ARQUIVO } from '../comum/fotos.js';
import type { ServicoUsuarios } from '../usuarios/servico.js';
import type { AcessoIntegracao, ChaveRegistro, MetadadosIntegracao, NovaChamada, RepositorioAvatar, RepositorioChamadas, RepositorioCredenciais } from './ports.js';
import { atorDaCredencial } from './servicoCredenciais.js';

export const TAREFA_PROCESSAR_IMPORTACAO = 'integracoes.processar_importacao';
const RESERVA_MS = 5 * 60_000;
const VALIDADE_CHAVE_MS = DIA_MS;
/** O resultado da importação fica consultável por 30 dias. */
const VALIDADE_IMPORTACAO_MS = 30 * DIA_MS;
export const TAMANHO_MAXIMO_FOTO = 5 * 1024 * 1024;
const EXTENSOES: Readonly<Record<string, string>> = { 'image/png': 'png', 'image/jpeg': 'jpg' };

export interface DependenciasServicoRecursos {
  uow: UnidadeTrabalho;
  repo: RepositorioChamadas & Pick<RepositorioCredenciais, 'credencial'>;
  avatares: RepositorioAvatar;
  usuarios: Pick<ServicoUsuarios, 'simularImportacao' | 'aplicarImportacao'>;
  armazenamento: ArmazenamentoArquivos;
  imagens: ProcessadorImagem;
  fila: FilaTarefas;
  eventos: PublicadorEventosIntegracao;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

export interface PedidoIdempotente {
  chave: string;
  metodo: string;
  rota: string;
  /** Corpo já validado (ou os bytes do arquivo). */
  corpo: object;
}

const hashCorpo = (corpo: object): string => createHash('sha256').update(Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo)).digest('hex');

/** RF-API-03: o formato é decidido pelos bytes, nunca pelo nome ou pelo tipo declarado. */
export function ehPngOuJpeg(conteudo: Buffer): boolean {
  return conteudo.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) || conteudo.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
}

const VAZIO = { incluidos: 0, alterados: 0, inativados: 0, aprovacao_id: null, linhas: [] } as const;

/** Escritas idempotentes, importação assíncrona, foto e registro de chamadas (RF-API-02/03/08, RN-API-02). */
export class ServicoRecursosIntegracao {
  constructor(private readonly d: DependenciasServicoRecursos) {}

  private executar<T>(acesso: AcessoIntegracao, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(acesso.ator.empresaId, op, { usuarioId: acesso.ator.usuarioId });
  }

  private reservar(acesso: AcessoIntegracao, p: PedidoIdempotente): Promise<{ nova: boolean; registro: ChaveRegistro }> {
    return this.executar(acesso, async (ctx) => {
      const agora = this.d.relogio.agora();
      const corpoHash = hashCorpo(p.corpo);
      const r = await this.d.repo.reservarChave(
        ctx,
        { credencialId: acesso.credencialId, chave: p.chave, metodo: p.metodo, rota: p.rota.slice(0, 300), corpoHash, expiraEm: new Date(agora.getTime() + RESERVA_MS) },
        agora,
      );
      if (!r.nova) {
        const { metodo, rota, corpoHash: anterior, statusHttp } = r.registro;
        if (metodo !== p.metodo || rota !== p.rota.slice(0, 300) || anterior !== corpoHash) throw new ErroConflito('Esta chave de idempotência já foi usada em outra operação.');
        if (statusHttp === null) throw new ErroConflito('A operação com esta chave ainda está em andamento.');
      }
      return r;
    });
  }

  /**
   * Executa a escrita uma única vez por chave. A repetição devolve a resposta gravada; `ler` a
   * reconstrói com o schema do contrato.
   */
  async comIdempotencia<T extends object>(acesso: AcessoIntegracao, p: PedidoIdempotente, ler: (gravada: unknown) => T, op: () => Promise<T>): Promise<T> {
    const { nova, registro } = await this.reservar(acesso, p);
    if (!nova) return ler(registro.resposta);
    let resposta: T;
    try {
      resposta = await op();
    } catch (erro) {
      await this.executar(acesso, (ctx) => this.d.repo.liberarChave(ctx, registro.id, this.d.relogio.agora()));
      throw erro;
    }
    await this.executar(acesso, (ctx) =>
      this.d.repo.concluirChave(ctx, registro.id, { statusHttp: 200, resposta: paraJson(resposta), expiraEm: new Date(this.d.relogio.agora().getTime() + VALIDADE_CHAVE_MS) }),
    );
    return resposta;
  }

  // ---------------------------------------------------------------- importação em lote (RF-API-02)
  /** Aceita o lote e responde o protocolo; o processamento acontece na fila. */
  async importar(acesso: AcessoIntegracao, e: ImportacaoEntrada, p: Omit<PedidoIdempotente, 'corpo'>, meta: MetadadosIntegracao): Promise<ProtocoloImportacaoDto> {
    const { nova, registro } = await this.reservar(acesso, { ...p, corpo: e });
    if (!nova) return resultadoImportacaoApiSchema.parse(registro.resposta);
    const protocolo = { protocolo: registro.id, situacao: SituacaoImportacaoApi.PROCESSANDO };
    const arquivo = `integracoes/importacoes/${acesso.ator.empresaId}/${registro.id}-${randomUUID()}.csv`;
    try {
      await this.d.armazenamento.salvar(arquivo, Buffer.from(e.csv, 'utf8'), 'text/csv');
      await this.executar(acesso, async (ctx) => {
        await this.d.repo.concluirChave(ctx, registro.id, {
          statusHttp: 202,
          resposta: paraJson({ ...protocolo, ...VAZIO }),
          expiraEm: new Date(this.d.relogio.agora().getTime() + VALIDADE_IMPORTACAO_MS),
        });
        await this.d.fila.enfileirar(ctx, {
          tipo: TAREFA_PROCESSAR_IMPORTACAO,
          carga: { protocolo: registro.id, arquivo, chave: e.chave, inativar_ausentes: e.inativar_ausentes, id_requisicao: meta.idRequisicao, ip_hash: meta.ipHash },
        });
      });
    } catch (erro) {
      await this.d.armazenamento.remover(arquivo).catch(() => undefined);
      await this.executar(acesso, (ctx) => this.d.repo.liberarChave(ctx, registro.id, this.d.relogio.agora()));
      throw erro;
    }
    return protocolo;
  }

  importacao(acesso: AcessoIntegracao, protocolo: Id): Promise<ResultadoImportacaoApiDto> {
    return this.executar(acesso, async (ctx) => {
      const r = await this.d.repo.chave(ctx, protocolo);
      const lida = r?.credencialId === acesso.credencialId ? resultadoImportacaoApiSchema.safeParse(r.resposta) : null;
      if (!lida?.success) throw new ErroNaoEncontrado('Importação não encontrada.');
      return lida.data;
    });
  }

  /** Tarefa da fila: simula, recusa o lote se houver erro e aplica pelo mesmo caso de uso da administração. */
  async processarImportacao(ctx: ContextoTransacao, carga: CargaTarefa): Promise<void> {
    const { protocolo, arquivo } = carga;
    if (typeof protocolo !== 'number' || typeof arquivo !== 'string') return;
    const registro = await this.d.repo.chave(ctx, protocolo);
    const credencial = registro ? await this.d.repo.credencial(ctx, registro.credencialId) : null;
    if (!registro || !credencial) return;
    if (resultadoImportacaoApiSchema.parse(registro.resposta).situacao !== SituacaoImportacaoApi.PROCESSANDO) return;

    const entrada: ImportacaoEntrada = {
      csv: (await this.d.armazenamento.ler(arquivo)).toString('utf8'),
      chave: carga['chave'] === 'CPF' || carga['chave'] === 'MATRICULA' ? carga['chave'] : 'EMAIL',
      inativar_ausentes: carga['inativar_ausentes'] === true,
    };
    const meta: MetadadosIntegracao = {
      idRequisicao: typeof carga['id_requisicao'] === 'string' ? carga['id_requisicao'] : '',
      ipHash: typeof carga['ip_hash'] === 'string' ? carga['ip_hash'] : null,
      credencialApiId: credencial.id,
    };
    const resultado: ResultadoImportacaoApiDto = { protocolo, ...(await this.aplicar(atorDaCredencial(ctx.empresaId, credencial), entrada, meta)) };
    await this.d.repo.concluirChave(ctx, protocolo, { statusHttp: 202, resposta: paraJson(resultado), expiraEm: registro.expiraEm });
    await this.d.fila.enfileirar(ctx, { tipo: TAREFA_REMOVER_ARQUIVO, carga: { chave: arquivo } });
    await this.d.eventos.publicar(ctx, EventoWebhook.IMPORTACAO_CONCLUIDA, {
      protocolo,
      situacao: resultado.situacao,
      incluidos: resultado.incluidos,
      alterados: resultado.alterados,
      inativados: resultado.inativados,
      erros: resultado.linhas.filter((l) => l.resultado === 'ERRO').length,
    });
  }

  private async aplicar(ator: UsuarioAutenticado, entrada: ImportacaoEntrada, meta: MetadadosIntegracao): Promise<Omit<ResultadoImportacaoApiDto, 'protocolo'>> {
    try {
      const plano = await this.d.usuarios.simularImportacao(ator, entrada);
      if (plano.erros.length > 0) {
        return { ...VAZIO, situacao: SituacaoImportacaoApi.REJEITADA, linhas: plano.erros.map((x) => ({ ...x, resultado: 'ERRO' as const })) };
      }
      const r = await this.d.usuarios.aplicarImportacao(ator, entrada, meta);
      if (r.status !== 'APLICADA') return { ...VAZIO, situacao: SituacaoImportacaoApi.AGUARDANDO_APROVACAO, aprovacao_id: r.aprovacao_id, linhas: [] };
      const linhas = [
        ...plano.inclusoes.map((l) => ({ linha: l.linha, mensagens: [], resultado: 'INCLUIDA' as const })),
        ...plano.alteracoes.map((l) => ({ linha: l.linha, mensagens: [], resultado: 'ALTERADA' as const })),
      ].sort((a, b) => a.linha - b.linha);
      return { situacao: SituacaoImportacaoApi.CONCLUIDA, incluidos: r.incluidos, alterados: r.alterados, inativados: r.inativados, aprovacao_id: null, linhas };
    } catch (erro) {
      // Recusa de negócio é definitiva; falha técnica volta para a fila tentar de novo.
      if (!(erro instanceof ErroDominio)) throw erro;
      return { ...VAZIO, situacao: SituacaoImportacaoApi.REJEITADA, linhas: [{ linha: 1, mensagens: [erro.message], resultado: 'ERRO' }] };
    }
  }

  // ---------------------------------------------------------------- foto (RF-API-03)
  async definirFoto(acesso: AcessoIntegracao, usuarioId: Id, original: Buffer, meta: MetadadosIntegracao): Promise<{ usuario_id: Id }> {
    if (original.length > TAMANHO_MAXIMO_FOTO) throw new ErroValidacao(undefined, { arquivo: ['A foto pode ter até 5 MB'] });
    if (!ehPngOuJpeg(original)) throw new ErroValidacao(undefined, { arquivo: ['Envie uma imagem PNG ou JPEG'] });
    const imagem = await this.d.imagens.processar(original).catch((erro: unknown) => {
      throw erro instanceof ErroImagemInvalida ? new ErroValidacao(undefined, { arquivo: [erro.message] }) : erro;
    });
    const chave = `avatares/${acesso.ator.empresaId}/${usuarioId}-${randomUUID()}.${EXTENSOES[imagem.tipoMime] ?? 'jpg'}`;
    await this.d.armazenamento.salvar(chave, imagem.conteudo, imagem.tipoMime);
    try {
      return await this.executar(acesso, async (ctx) => {
        const trocado = await this.d.avatares.definir(ctx, usuarioId, chave);
        if (!trocado) throw new ErroNaoEncontrado('Usuário não encontrado.');
        if (trocado.anterior !== null) await this.d.fila.enfileirar(ctx, { tipo: TAREFA_REMOVER_ARQUIVO, carga: { chave: trocado.anterior } });
        await this.d.auditoria.registrar(ctx, { acao: 'USUARIO_FOTO_ATUALIZADA', entidade: 'usuarios', entidadeId: usuarioId, ...meta });
        await this.d.eventos.publicar(ctx, EventoWebhook.USUARIO_ATUALIZADO, { usuario_id: usuarioId });
        return { usuario_id: usuarioId };
      });
    } catch (erro) {
      await this.d.armazenamento.remover(chave).catch(() => undefined);
      throw erro;
    }
  }

  async expurgar(ctx: ContextoTransacao, agora: Date): Promise<void> {
    await this.d.repo.expurgarVencidos(ctx, agora);
  }

  // ---------------------------------------------------------------- registro de chamadas (RF-API-08)
  registrarChamada(empresaId: Id, dados: NovaChamada): Promise<void> {
    return this.d.uow.executar(empresaId, (ctx) => this.d.repo.registrarChamada(ctx, dados));
  }

  listarChamadas(ator: UsuarioAutenticado, q: ListarChamadasQuery): Promise<ResultadoPaginado<ChamadaApiDto>> {
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const { itens, total } = await this.d.repo.listarChamadas(ctx, q);
        return {
          itens: itens.map((c) => ({
            id: c.id,
            credencial_id: c.credencialId,
            metodo: c.metodo,
            rota: c.rota,
            status_http: c.statusHttp,
            duracao_ms: c.duracaoMs,
            erro_codigo: c.erroCodigo,
            id_requisicao: c.idRequisicao,
            criado_em: c.criadoEm.toISOString(),
          })),
          paginacao: calcularPaginacaoMeta(q, total),
        };
      },
      { usuarioId: ator.usuarioId },
    );
  }
}

/** Metadados da requisição com a credencial responsável (auditoria com `credencial_api_id`). */
export const metadadosDaCredencial = (meta: MetadadosRequisicao, acesso: AcessoIntegracao): MetadadosIntegracao => ({ ...meta, credencialApiId: acesso.credencialId });
