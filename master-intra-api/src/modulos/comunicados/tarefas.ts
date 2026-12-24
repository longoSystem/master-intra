import type { Id } from '@master-intra/contratos';
import type { Agendamento, ManipuladorTarefa } from '../../compartilhado/fila/worker.js';
import type { CargaTarefa } from '../../compartilhado/ports/index.js';
import { TAREFA_NOTIFICAR_LOTE_COMUNICADO, TAREFA_PUBLICAR_COMUNICADO, type ServicoComunicados } from './servico.js';

const MINUTO_MS = 60_000;

function idDa(carga: CargaTarefa, chave: string): Id {
  const valor = carga[chave];
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor <= 0) throw new Error(`carga inválida: ${chave}`);
  return valor;
}

function idsDa(carga: CargaTarefa, chave: string): Id[] {
  const valor = carga[chave];
  if (!Array.isArray(valor)) throw new Error(`carga inválida: ${chave}`);
  return valor.filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0);
}

/** Manipuladores de fila do módulo COM (envio em massa e notificação em lotes). */
export function manipuladoresComunicados(servico: ServicoComunicados): [string, ManipuladorTarefa][] {
  return [
    [TAREFA_PUBLICAR_COMUNICADO, (ctx, carga) => servico.publicar(ctx, idDa(carga, 'comunicado_id'))],
    [TAREFA_NOTIFICAR_LOTE_COMUNICADO, (ctx, carga) => servico.notificarLote(ctx, idDa(carga, 'comunicado_id'), idsDa(carga, 'usuario_ids'))],
  ];
}

/** Rotinas periódicas: conclusão por prazo, dispensa de inativos e lembretes 3d/1d (13.6, RF-COM-09). */
export function agendamentosComunicados(servico: ServicoComunicados): Agendamento[] {
  return [
    { nome: 'comunicados.prazo_expirado', intervaloMs: 5 * MINUTO_MS, executar: async (ctx) => void (await servico.concluirExpirados(ctx)) },
    { nome: 'comunicados.dispensar_inativos', intervaloMs: 15 * MINUTO_MS, executar: async (ctx) => void (await servico.dispensarInativos(ctx)) },
    { nome: 'comunicados.lembretes', intervaloMs: 60 * MINUTO_MS, executar: async (ctx) => void (await servico.enviarLembretes(ctx)) },
  ];
}
