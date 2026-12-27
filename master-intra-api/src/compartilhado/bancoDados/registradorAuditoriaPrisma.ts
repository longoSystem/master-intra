import type { ContextoTransacao, EntradaAuditoria, RegistradorAuditoria } from '../ports/index.js';
import { obterClienteTransacao } from './unidadeTrabalhoPrisma.js';

/** Grava em `logs_auditoria` usando o cliente da transação corrente (atomicidade com a mutação). */
export class RegistradorAuditoriaPrisma implements RegistradorAuditoria {
  async registrar(contexto: ContextoTransacao, entrada: EntradaAuditoria): Promise<void> {
    await obterClienteTransacao(contexto).logAuditoria.create({
      data: {
        empresa_id: contexto.empresaId,
        ator_id: entrada.atorId === undefined ? contexto.usuarioId : entrada.atorId,
        acao: entrada.acao.slice(0, 60),
        entidade: entrada.entidade.slice(0, 60),
        entidade_id: entrada.entidadeId === undefined || entrada.entidadeId === null ? null : String(entrada.entidadeId),
        ...(entrada.antesDepois === undefined || entrada.antesDepois === null ? {} : { antes_depois: entrada.antesDepois }),
        ip_hash: entrada.ipHash ?? null,
        id_requisicao: entrada.idRequisicao ?? null,
        credencial_api_id: entrada.credencialApiId ?? null,
      },
    });
  }
}
