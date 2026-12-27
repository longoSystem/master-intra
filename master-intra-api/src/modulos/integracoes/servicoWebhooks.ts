import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import {
  calcularPaginacaoMeta,
  EventoWebhook,
  nomeEventoWebhook,
  StatusEntregaWebhook,
  type EntregaWebhookDto,
  type Id,
  type ListarEntregasQuery,
  type PaginacaoEntrada,
  type SalvarWebhookEntrada,
  type WebhookComSegredoDto,
  type WebhookDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type {
  CargaTarefa,
  CifraCampos,
  ContextoTransacao,
  FilaTarefas,
  PublicadorEventosIntegracao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import type { PublicadorEventosRequisicao, RequisicaoConcluida } from '../requisicoes/ports.js';
import type { EntregaRegistro, RepositorioWebhooks, TransporteWebhook, WebhookRegistro } from './ports.js';

export const TAREFA_ENTREGAR_WEBHOOK = 'integracoes.entregar_webhook';
/** Espera antes de cada nova tentativa; esgotada a lista, a entrega falha e só o reenvio manual a retoma. */
const ESPERAS_MIN = [1, 5, 30, 120, 720] as const;

/** RN-API-03: HMAC-SHA256 de `<timestamp>.<corpo>`; o destino recalcula e rejeita horários antigos. */
export function assinarWebhook(segredo: string, timestamp: string, corpo: string): string {
  return `v1=${createHmac('sha256', segredo).update(`${timestamp}.${corpo}`, 'utf8').digest('hex')}`;
}

/** Grava as entregas e as tarefas na transação de quem gerou o evento (RF-API-06). */
export class PublicadorWebhooks implements PublicadorEventosIntegracao {
  constructor(private readonly d: { repo: Pick<RepositorioWebhooks, 'ativosPorEvento' | 'criarEntrega'>; fila: FilaTarefas; relogio: Relogio }) {}

  async publicar(ctx: ContextoTransacao, evento: EventoWebhook, dados: Readonly<Record<string, string | number | boolean | null>>): Promise<void> {
    const destinos = await this.d.repo.ativosPorEvento(ctx, evento);
    if (destinos.length === 0) return;
    const agora = this.d.relogio.agora();
    const eventoUuid = randomUUID();
    const carga = { id: eventoUuid, evento: nomeEventoWebhook(evento), ocorrido_em: agora.toISOString(), dados: { ...dados } };
    for (const w of destinos) {
      const entregaId = await this.d.repo.criarEntrega(ctx, { webhookId: w.id, evento, eventoUuid, carga, proximaTentativaEm: agora });
      await this.d.fila.enfileirar(ctx, { tipo: TAREFA_ENTREGAR_WEBHOOK, carga: { entrega_id: entregaId } });
    }
  }
}

/** Requisição concluída → webhook, sem substituir outro publicador já ligado. */
export class PublicadorRequisicaoWebhook implements PublicadorEventosRequisicao {
  constructor(
    private readonly eventos: PublicadorEventosIntegracao,
    private readonly proximo?: PublicadorEventosRequisicao,
  ) {}

  async concluida(ctx: ContextoTransacao, r: RequisicaoConcluida): Promise<void> {
    await this.eventos.publicar(ctx, EventoWebhook.REQUISICAO_CONCLUIDA, {
      requisicao_id: r.requisicaoId,
      numero: r.numero,
      fluxo_id: r.fluxoId,
      solicitante_id: r.solicitanteId,
      concluida_em: r.concluidaEm.toISOString(),
    });
    await this.proximo?.concluida(ctx, r);
  }
}

export interface DependenciasServicoWebhooks {
  uow: UnidadeTrabalho;
  repo: RepositorioWebhooks;
  fila: FilaTarefas;
  transporte: TransporteWebhook;
  cifra: CifraCampos;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

const webhookDto = (w: WebhookRegistro): WebhookDto => ({ id: w.id, nome: w.nome, url: w.url, eventos: [...w.eventos], ativo: w.ativo, criado_em: w.criadoEm.toISOString() });
const entregaDto = (e: EntregaRegistro): EntregaWebhookDto => ({
  id: e.id,
  webhook_id: e.webhookId,
  evento: e.evento,
  evento_uuid: e.eventoUuid,
  carga: e.carga,
  status: e.status,
  tentativas: e.tentativas,
  proxima_tentativa_em: e.proximaTentativaEm?.toISOString() ?? null,
  ultimo_status_http: e.ultimoStatusHttp,
  ultimo_erro: e.ultimoErro,
  entregue_em: e.entregueEm?.toISOString() ?? null,
  criado_em: e.criadoEm.toISOString(),
});

export class ServicoWebhooks {
  constructor(private readonly d: DependenciasServicoWebhooks) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private async exigir(ctx: ContextoTransacao, id: Id): Promise<WebhookRegistro> {
    const w = await this.d.repo.webhook(ctx, id);
    if (!w || w.excluidoEm !== null) throw new ErroNaoEncontrado('Webhook não encontrado.');
    return w;
  }

  private validarDestino(url: string): void {
    if (!this.d.transporte.destinoPermitido(url)) throw new ErroValidacao(undefined, { url: ['Este endereço não pode receber webhooks'] });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id, e?: SalvarWebhookEntrada): Promise<void> {
    // Só o host: caminho e parâmetros podem carregar segredos do destino.
    const depois = e ? { nome: e.nome, host: new URL(e.url).host, eventos: e.eventos, ativo: e.ativo } : null;
    return this.d.auditoria.registrar(ctx, { acao, entidade: 'webhooks', entidadeId: id, ...(depois ? { antesDepois: { depois } } : {}), ...meta });
  }

  listar(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<WebhookDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarWebhooks(ctx, q);
      return { itens: itens.map(webhookDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  criar(ator: UsuarioAutenticado, e: SalvarWebhookEntrada, meta: MetadadosRequisicao): Promise<WebhookComSegredoDto> {
    this.validarDestino(e.url);
    const segredo = randomBytes(32).toString('base64url');
    return this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarWebhook(ctx, { ...e, segredoCifrado: this.d.cifra.cifrar(segredo), criadoPorId: ator.usuarioId });
      await this.auditar(ctx, meta, 'WEBHOOK_CRIADO', id, e);
      return { ...webhookDto(await this.exigir(ctx, id)), segredo };
    });
  }

  atualizar(ator: UsuarioAutenticado, id: Id, e: SalvarWebhookEntrada, meta: MetadadosRequisicao): Promise<WebhookDto> {
    this.validarDestino(e.url);
    return this.executar(ator, async (ctx) => {
      await this.exigir(ctx, id);
      await this.d.repo.atualizarWebhook(ctx, id, e);
      await this.auditar(ctx, meta, 'WEBHOOK_ATUALIZADO', id, e);
      return webhookDto(await this.exigir(ctx, id));
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigir(ctx, id);
      await this.d.repo.excluirWebhook(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'WEBHOOK_EXCLUIDO', id);
    });
  }

  listarEntregas(ator: UsuarioAutenticado, q: ListarEntregasQuery): Promise<ResultadoPaginado<EntregaWebhookDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarEntregas(ctx, q);
      return { itens: itens.map(entregaDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  reenviar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<EntregaWebhookDto> {
    return this.executar(ator, async (ctx) => {
      const e = await this.d.repo.entrega(ctx, id);
      if (!e) throw new ErroNaoEncontrado('Entrega não encontrada.');
      if (e.status === StatusEntregaWebhook.PENDENTE) throw new ErroConflito('Esta entrega já está na fila.');
      await this.exigir(ctx, e.webhookId);
      const refeita = { ...e, status: StatusEntregaWebhook.PENDENTE, tentativas: 0, proximaTentativaEm: this.d.relogio.agora(), entregueEm: null };
      await this.d.repo.registrarResultado(ctx, id, refeita);
      await this.d.fila.enfileirar(ctx, { tipo: TAREFA_ENTREGAR_WEBHOOK, carga: { entrega_id: id } });
      await this.d.auditoria.registrar(ctx, { acao: 'WEBHOOK_REENVIADO', entidade: 'entregas_webhook', entidadeId: id, ...meta });
      return entregaDto(refeita);
    });
  }

  /** Tarefa da fila: uma tentativa. A espera crescente é controlada aqui, não pela repetição da fila. */
  async entregar(ctx: ContextoTransacao, carga: CargaTarefa): Promise<void> {
    const id = carga['entrega_id'];
    if (typeof id !== 'number') return;
    const e = await this.d.repo.entrega(ctx, id);
    if (!e || e.status !== StatusEntregaWebhook.PENDENTE) return;
    const w = await this.d.repo.webhook(ctx, e.webhookId);
    if (!w || w.excluidoEm !== null || !w.ativo) {
      await this.d.repo.registrarResultado(ctx, id, { ...e, status: StatusEntregaWebhook.FALHOU, proximaTentativaEm: null, ultimoErro: 'Webhook inativo ou excluído.' });
      return;
    }
    const agora = this.d.relogio.agora();
    const corpo = JSON.stringify(e.carga);
    const timestamp = String(Math.floor(agora.getTime() / 1000));
    const r = await this.d.transporte.enviar({
      url: w.url,
      corpo,
      cabecalhos: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-MasterIntra-Evento': nomeEventoWebhook(e.evento),
        'X-MasterIntra-Entrega': e.eventoUuid,
        'X-MasterIntra-Timestamp': timestamp,
        'X-MasterIntra-Assinatura': assinarWebhook(this.d.cifra.decifrar(w.segredoCifrado), timestamp, corpo),
      },
    });
    const tentativas = e.tentativas + 1;
    const statusHttp = 'statusHttp' in r ? r.statusHttp : null;
    if (statusHttp !== null && statusHttp >= 200 && statusHttp < 300) {
      await this.d.repo.registrarResultado(ctx, id, { status: StatusEntregaWebhook.ENTREGUE, tentativas, proximaTentativaEm: null, ultimoStatusHttp: statusHttp, ultimoErro: null, entregueEm: agora });
      return;
    }
    const espera = ESPERAS_MIN[tentativas - 1];
    const proxima = espera === undefined ? null : new Date(agora.getTime() + espera * 60_000);
    await this.d.repo.registrarResultado(ctx, id, {
      status: proxima ? StatusEntregaWebhook.PENDENTE : StatusEntregaWebhook.FALHOU,
      tentativas,
      proximaTentativaEm: proxima,
      ultimoStatusHttp: statusHttp,
      ultimoErro: ('erro' in r ? r.erro : `O destino respondeu ${r.statusHttp}.`).slice(0, 500),
      entregueEm: null,
    });
    if (proxima) await this.d.fila.enfileirar(ctx, { tipo: TAREFA_ENTREGAR_WEBHOOK, carga: { entrega_id: id }, executarEm: proxima });
  }
}
