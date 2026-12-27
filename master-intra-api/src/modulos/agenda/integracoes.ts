import { ProvedorAgendaExterna, idSchema, dataHoraIsoSchema, type Id } from '@master-intra/contratos';
import { z } from 'zod';
import type { CargaTarefa, ContextoTransacao, Relogio } from '../../compartilhado/ports/index.js';
import type { AgendaParticipante, ContadorConvites, DadosCompromisso, EventoNaAgenda, RepositorioCompromissos, SincronizadorAgendaExterna } from './ports.js';
import { proximaNaoTerminada } from './recorrencia.js';

/** Adaptador nulo: nenhum provedor configurado nesta fase. */
export class SincronizadorAgendaNulo implements SincronizadorAgendaExterna {
  situacao() {
    return Object.values(ProvedorAgendaExterna).map((provedor) => ({ provedor, disponivel: false }));
  }
  propagar(): Promise<void> {
    return Promise.resolve();
  }
}

export class ContadorConvitesAgenda implements ContadorConvites {
  constructor(private readonly repo: RepositorioCompromissos) {}

  async contar(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<number> {
    return (await this.repo.convitesPendentes(ctx, usuarioId, agora)).filter((c) => proximaNaoTerminada(c, agora) !== null).length;
  }
}

const simples = (d: Pick<DadosCompromisso, 'titulo' | 'local' | 'inicioEm' | 'terminoEm'>): DadosCompromisso => ({
  titulo: d.titulo,
  local: d.local,
  inicioEm: d.inicioEm,
  terminoEm: d.terminoEm,
  descricaoHtml: null,
  diaInteiro: false,
  recorrencia: null,
  lembreteMinutos: null,
});

/** RF-EVE-07: evento confirmado entra na agenda do participante. */
export class AgendaDeEventos implements AgendaParticipante {
  constructor(
    private readonly repo: RepositorioCompromissos,
    private readonly relogio: Relogio,
  ) {}

  incluir(ctx: ContextoTransacao, e: EventoNaAgenda, usuarioId: Id): Promise<void> {
    return this.repo.salvarVinculado(ctx, { eventoId: e.eventoId }, usuarioId, simples(e));
  }
  atualizar(ctx: ContextoTransacao, e: EventoNaAgenda): Promise<void> {
    return this.repo.atualizarVinculados(ctx, { eventoId: e.eventoId }, simples(e));
  }
  remover(ctx: ContextoTransacao, eventoId: Id, usuarioId: Id): Promise<void> {
    return this.repo.excluirVinculados(ctx, { eventoId }, this.relogio.agora(), { usuarioId });
  }
  removerTodos(ctx: ContextoTransacao, eventoId: Id): Promise<void> {
    return this.repo.excluirVinculados(ctx, { eventoId }, this.relogio.agora());
  }
}

export const TAREFA_RESERVA_CONFIRMADA = 'agenda.reserva_confirmada';
export const TAREFA_RESERVA_CANCELADA = 'agenda.reserva_cancelada';

/** Carga que o módulo de reservas (wave 05) deve enfileirar na transação da confirmação. */
export const reservaConfirmadaSchema = z
  .object({
    reserva_id: idSchema,
    titulo: z.string().min(1).max(200),
    local: z.string().max(300).nullable(),
    inicio_em: dataHoraIsoSchema,
    termino_em: dataHoraIsoSchema,
    participantes_ids: z.array(idSchema).min(1),
  })
  .strict();
const reservaCanceladaSchema = z.object({ reserva_id: idSchema }).strict();

/** RN-AGE-03: reserva confirmada aparece na agenda dos envolvidos. Idempotente: reprocessar não duplica. */
export class ConsumidorReservas {
  constructor(
    private readonly repo: RepositorioCompromissos,
    private readonly relogio: Relogio,
  ) {}

  async confirmada(ctx: ContextoTransacao, carga: CargaTarefa): Promise<void> {
    const r = reservaConfirmadaSchema.parse(carga);
    const vinculo = { reservaId: r.reserva_id };
    const dados = simples({ titulo: r.titulo, local: r.local, inicioEm: new Date(r.inicio_em), terminoEm: new Date(r.termino_em) });
    await this.repo.excluirVinculados(ctx, vinculo, this.relogio.agora(), { exceto: r.participantes_ids });
    for (const usuarioId of new Set(r.participantes_ids)) await this.repo.salvarVinculado(ctx, vinculo, usuarioId, dados);
  }

  async cancelada(ctx: ContextoTransacao, carga: CargaTarefa): Promise<void> {
    await this.repo.excluirVinculados(ctx, { reservaId: reservaCanceladaSchema.parse(carga).reserva_id }, this.relogio.agora());
  }
}
