/**
 * Erros de domínio puros (sem dependência do Fastify). O mapeamento para HTTP
 * acontece exclusivamente em `compartilhado/http/tratadorErros.ts`.
 */

export type DetalhesErro = Record<string, string[]>;

export abstract class ErroDominio extends Error {
  abstract readonly codigo: string;
  readonly detalhes: DetalhesErro | undefined;

  constructor(mensagem: string, detalhes?: DetalhesErro) {
    super(mensagem);
    this.name = new.target.name;
    this.detalhes = detalhes;
  }
}

export class ErroValidacao extends ErroDominio {
  readonly codigo = 'VALIDACAO';
  constructor(mensagem = 'Alguns dados informados não são válidos.', detalhes?: DetalhesErro) {
    super(mensagem, detalhes);
  }
}

export class ErroNaoAutenticado extends ErroDominio {
  readonly codigo = 'NAO_AUTENTICADO';
  constructor(mensagem = 'Sua sessão expirou ou você não está conectado. Entre novamente.') {
    super(mensagem);
  }
}

export class ErroProibido extends ErroDominio {
  readonly codigo = 'PROIBIDO';
  constructor(mensagem = 'Você não tem permissão para realizar esta ação.') {
    super(mensagem);
  }
}

export class ErroNaoEncontrado extends ErroDominio {
  readonly codigo = 'NAO_ENCONTRADO';
  constructor(mensagem = 'O item procurado não foi encontrado.') {
    super(mensagem);
  }
}

export class ErroConflito extends ErroDominio {
  readonly codigo = 'CONFLITO';
  constructor(mensagem = 'Esta operação conflita com dados já existentes.', detalhes?: DetalhesErro) {
    super(mensagem, detalhes);
  }
}

export class ErroLimiteTaxa extends ErroDominio {
  readonly codigo = 'LIMITE_TAXA';
  constructor(mensagem = 'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.') {
    super(mensagem);
  }
}

export class ErroServicoIndisponivel extends ErroDominio {
  readonly codigo = 'SERVICO_INDISPONIVEL';
  constructor(mensagem = 'O serviço está temporariamente indisponível. Tente novamente em instantes.') {
    super(mensagem);
  }
}
