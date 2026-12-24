import { isAxiosError } from 'axios';
import { erroRespostaSchema } from '@master-intra/contratos';
import { ptBR } from '@/i18n/pt-BR';

export interface ErroApi {
  readonly status: number | null;
  readonly codigo: string;
  readonly mensagem: string;
  readonly detalhes: Readonly<Record<string, readonly string[]>>;
}

/** Converte qualquer falha em mensagem sem termos técnicos (RNF-USA-05). */
export function extrairErro(erro: unknown): ErroApi {
  if (isAxiosError(erro)) {
    if (!erro.response) {
      return { status: null, codigo: 'SEM_CONEXAO', mensagem: ptBR.erros.semConexao, detalhes: {} };
    }
    const corpo = erroRespostaSchema.safeParse(erro.response.data);
    if (corpo.success) {
      return {
        status: erro.response.status,
        codigo: corpo.data.codigo,
        mensagem: corpo.data.mensagem,
        detalhes: corpo.data.detalhes ?? {},
      };
    }
    return { status: erro.response.status, codigo: 'DESCONHECIDO', mensagem: ptBR.erros.generico, detalhes: {} };
  }
  return { status: null, codigo: 'DESCONHECIDO', mensagem: ptBR.erros.generico, detalhes: {} };
}

export function ehNaoEncontrado(erro: unknown): boolean {
  return extrairErro(erro).status === 404;
}
