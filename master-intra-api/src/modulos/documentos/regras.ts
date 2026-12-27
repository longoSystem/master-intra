import { createHash } from 'node:crypto';
import { CriterioSignatario, SituacaoAssinatura, type Id } from '@master-intra/contratos';
import type { PessoaAtiva } from '../../compartilhado/pessoas/diretorio.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import type { AssinaturaRegistro, DocumentoRegistro, Signatario } from './ports.js';

export const sha256 = (conteudo: string | Buffer): string => createHash('sha256').update(conteudo).digest('hex');

/** RF-DOC-02: basta atender a um dos critérios. */
export function noPublico(signatarios: readonly Signatario[], pessoa: Pick<PessoaAtiva, 'departamento' | 'cargo'>): boolean {
  return signatarios.some((s) => {
    if (s.criterio === CriterioSignatario.TODOS) return true;
    if (s.criterio === CriterioSignatario.DEPARTAMENTO) return s.departamentoId !== null && s.departamentoId === pessoa.departamento?.id;
    return s.cargoId !== null && s.cargoId === pessoa.cargo?.id;
  });
}

/**
 * Situação na versão vigente; `null` = o documento não diz respeito à pessoa.
 * `ultima` é a assinatura mais recente dela no documento.
 */
export function situacaoDe(doc: DocumentoRegistro, publico: boolean, ultima: Pick<AssinaturaRegistro, 'versaoId'> | undefined): SituacaoAssinatura | null {
  if (!publico) return ultima ? SituacaoAssinatura.DISPENSADO : null;
  if (!ultima) return SituacaoAssinatura.NAO_ASSINADO;
  return ultima.versaoId === doc.versao.id ? SituacaoAssinatura.ASSINADO : SituacaoAssinatura.DESATUALIZADO;
}

export const pendente = (s: SituacaoAssinatura | null): boolean => s === SituacaoAssinatura.NAO_ASSINADO || s === SituacaoAssinatura.DESATUALIZADO;

/** Prazo contado da publicação da versão vigente. */
export function prazoDe(doc: DocumentoRegistro): Date | null {
  return doc.prazoDias === null || doc.versao.publicadaEm === null ? null : new Date(doc.versao.publicadaEm.getTime() + doc.prazoDias * DIA_MS);
}

/** A primeira de cada pessoa é a mais recente (o repositório já ordena). */
export function ultimasPorPessoa(assinaturas: readonly AssinaturaRegistro[]): Map<Id, AssinaturaRegistro> {
  const mapa = new Map<Id, AssinaturaRegistro>();
  for (const a of assinaturas) if (!mapa.has(a.signatario.id)) mapa.set(a.signatario.id, a);
  return mapa;
}
