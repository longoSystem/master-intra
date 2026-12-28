import { ModuloCodigo, type AcaoPermissao } from '@master-intra/contratos';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ErroNaoAutenticado, ErroNaoEncontrado, ErroProibido } from '../erros/index.js';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../autorizacao/tipos.js';
import { ehUsuarioExterno } from '../../modulos/acessos/verificadorPermissao.js';
import { hmacComPepper } from '../utilitarios/hash.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Preenchido por `exigirAutenticacao` a partir do token validado. */
    usuarioAutenticado: UsuarioAutenticado | null;
  }
}

/** Port: valida o access token e reconstrói o ator (sessão ativa, usuário ativo, perfis). */
export interface AutenticadorRequisicao {
  autenticar(tokenAcesso: string): Promise<UsuarioAutenticado>;
}

/** Port mínimo do verificador usado pelos guards (acesso ao módulo, sem objeto). */
export interface VerificadorModulo {
  podeNoModulo(sujeito: UsuarioAutenticado, modulo: ModuloCodigo, acao: AcaoPermissao, recurso?: string): boolean;
}

export type GuardaRota = (requisicao: FastifyRequest, resposta: FastifyReply) => Promise<void>;

export interface Guardas {
  exigirAutenticacao: GuardaRota;
  exigirPermissao(modulo: ModuloCodigo, acao: AcaoPermissao, recurso?: string): GuardaRota;
}

function extrairBearer(requisicao: FastifyRequest): string {
  const cabecalho = requisicao.headers.authorization;
  const correspondencia = typeof cabecalho === 'string' ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(cabecalho) : null;
  if (!correspondencia?.[1]) throw new ErroNaoAutenticado();
  return correspondencia[1];
}

export function criarGuardas(autenticador: AutenticadorRequisicao, verificador: VerificadorModulo): Guardas {
  const exigirAutenticacao: GuardaRota = async (requisicao) => {
    if (requisicao.usuarioAutenticado) return;
    requisicao.usuarioAutenticado = await autenticador.autenticar(extrairBearer(requisicao));
  };

  return {
    exigirAutenticacao,
    exigirPermissao(modulo, acao, recurso) {
      return async (requisicao, resposta) => {
        await exigirAutenticacao(requisicao, resposta);
        const ator = atorDa(requisicao);
        if (ator.exigeTrocaSenha) throw new ErroProibido('Altere sua senha para continuar.');
        if (ehUsuarioExterno(ator) && modulo !== ModuloCodigo.EXT) throw new ErroNaoEncontrado();
        if (!verificador.podeNoModulo(ator, modulo, acao, recurso)) throw new ErroProibido();
      };
    },
  };
}

/** Ator autenticado da requisição (lança 401 se o guard não rodou). */
export function atorDa(requisicao: FastifyRequest): UsuarioAutenticado {
  if (!requisicao.usuarioAutenticado) throw new ErroNaoAutenticado();
  return requisicao.usuarioAutenticado;
}

export function metadadosDa(requisicao: FastifyRequest, pepper: string): MetadadosRequisicao {
  return { idRequisicao: requisicao.id, ipHash: requisicao.ip ? hmacComPepper(requisicao.ip, pepper) : null };
}
