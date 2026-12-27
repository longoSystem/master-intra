import { SituacaoAssinatura, codigoVerificacaoSchema, type MeuDocumentoDto } from '@master-intra/contratos';

/** RN-DOC-02: só permite assinar após abertura da versão vigente, com aceite marcado e situação pendente. */
export function podeAssinarDocumento(
  documento: Pick<MeuDocumentoDto, 'aberto' | 'situacao'> | null | undefined,
  aceite: boolean,
): boolean {
  if (!documento) return false;
  if (!documento.aberto) return false;
  if (!aceite) return false;
  return (
    documento.situacao === SituacaoAssinatura.NAO_ASSINADO ||
    documento.situacao === SituacaoAssinatura.DESATUALIZADO
  );
}

export function normalizarCodigoVerificacao(codigo: string): string {
  return codigo.trim().toUpperCase();
}

export function validarCodigoVerificacao(codigo: string): boolean {
  return codigoVerificacaoSchema.safeParse(codigo).success;
}
