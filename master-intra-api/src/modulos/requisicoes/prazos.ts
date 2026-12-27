import { AcaoTramite, ModuloCodigo, StatusRequisicao, type Id } from '@master-intra/contratos';
import type { Agendamento } from '../../compartilhado/fila/worker.js';
import type { ContextoTransacao, Notificador } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { criarAgendamentoLembretePrazo, type LembretePrazo } from '../notificacoes/tarefas.js';
import type { RepositorioRequisicoes, RequisicaoRegistro } from './ports.js';
import { linkRequisicao, rotulo, type Tramitador } from './tramitador.js';

const QUINZE_MINUTOS_MS = 900_000;
const LOTE = 200;
/** Requisição em aberto sem movimentação por este tempo gera aviso (RF-REQ-07). */
export const DIAS_SEM_ATUALIZACAO = 5;

/** Alertas e escalonamento automáticos (RF-REQ-20). Executa pelo worker, sem usuário. */
export class ServicoPrazosRequisicoes {
  constructor(private readonly d: { requisicoes: RepositorioRequisicoes; tramitador: Tramitador }) {}

  /** Prazo vencido: registra uma vez por prazo e avisa o gestor do fluxo e os responsáveis. */
  async escalonar(ctx: ContextoTransacao, agora: Date): Promise<void> {
    for (const r of await this.d.requisicoes.vencidasSemEscalonar(ctx, agora, LOTE)) {
      await this.d.requisicoes.registrarTramite(ctx, {
        requisicaoId: r.id,
        etapaId: r.etapaAtual?.id ?? null,
        acao: AcaoTramite.ESCALONAR,
        atorId: null,
        encaminhadoParaId: r.fluxo.gestorId,
        criadoEm: agora,
      });
      const gestor: Id[] = r.fluxo.gestorId === r.solicitante.id ? [] : [r.fluxo.gestorId];
      await this.d.tramitador.avisar(ctx, r, {
        tipo: 'requisicao.escalonada',
        texto: `O prazo da etapa "${r.etapaAtual?.nome ?? ''}" venceu.`,
        autorId: null,
        destinatarios: [...new Set([...gestor, ...(await this.d.tramitador.responsaveis(ctx, r, agora))])],
      });
    }
  }

  async lembretes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]> {
    const lembretes: LembretePrazo[] = [];
    for (const r of await this.d.requisicoes.aLembrar(ctx, agora, limite, new Date(agora.getTime() - DIAS_SEM_ATUALIZACAO * DIA_MS))) {
      const destinatarios = r.status === StatusRequisicao.DEVOLVIDA ? [r.solicitante.id] : await this.d.tramitador.responsaveis(ctx, r, agora);
      if (destinatarios.length === 0) continue;
      const vence = r.status === StatusRequisicao.EM_ANDAMENTO && r.prazoEm !== null && r.prazoEm > agora && r.prazoEm <= limite;
      lembretes.push({
        modulo: ModuloCodigo.REQ,
        tipo: vence ? 'requisicao.prazo_proximo' : 'requisicao.sem_atualizacao',
        titulo: rotulo(r),
        texto: vence ? 'O prazo para a sua decisão está próximo.' : `Sem atualização há ${diasParada(r, agora)} dias.`,
        link: linkRequisicao(r.id),
        destinatarios,
        chave: vence ? `requisicao:${r.id}:prazo:${r.prazoEm?.getTime()}` : `requisicao:${r.id}:parada:${r.ultimaMovimentacaoEm.getTime()}`,
      });
    }
    return lembretes;
  }
}

const diasParada = (r: RequisicaoRegistro, agora: Date): number => Math.floor((agora.getTime() - r.ultimaMovimentacaoEm.getTime()) / DIA_MS);

export function agendamentosRequisicoes(prazos: ServicoPrazosRequisicoes, notificador: Notificador): Agendamento[] {
  return [
    { nome: 'requisicoes.escalonamento', intervaloMs: QUINZE_MINUTOS_MS, executar: (ctx, agora) => prazos.escalonar(ctx, agora) },
    criarAgendamentoLembretePrazo(notificador, {
      nome: 'requisicoes.lembrete_prazo',
      // Uma vez por dia: cada lembrete também sai por e-mail.
      intervaloMs: DIA_MS,
      antecedenciaMs: DIA_MS,
      buscarPendentes: (ctx, agora, limite) => prazos.lembretes(ctx, agora, limite),
    }),
  ];
}
