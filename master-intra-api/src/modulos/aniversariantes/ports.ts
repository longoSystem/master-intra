import type { Id, TipoMensagemAniversario } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { NovaPublicacao } from '../social/ports.js';

/** Colaborador interno ATIVO com datas (nunca serializadas com ano — RN-ANI-01). */
export interface PessoaDatasRegistro {
  id: Id;
  nome: string;
  unidade: string | null;
  cargo: string | null;
  departamento: string | null;
  superiorId: Id | null;
  nascimento: Date | null;
  admissao: Date | null;
  /** RN-ANI-02: preferências de privacidade do titular (RF-PER-15). */
  exibirAniversario: boolean;
  exibirTempoCasa: boolean;
}

export interface NovaMensagemAniversario {
  remetenteId: Id;
  destinatarioId: Id;
  tipo: TipoMensagemAniversario;
  ano: number;
  texto: string;
}

export interface RepositorioAniversariantes {
  /** Somente internos ativos (situação ≠ INATIVO, sem desligamento/anonimização). */
  pessoas(ctx: ContextoTransacao): Promise<PessoaDatasRegistro[]>;
  pessoa(ctx: ContextoTransacao, id: Id): Promise<PessoaDatasRegistro | null>;
  registrarMensagem(ctx: ContextoTransacao, dados: NovaMensagemAniversario): Promise<Id>;
}

export interface ContatoExternoRegistro {
  id: Id;
  nome: string;
  organizacao: string | null;
  dia: number;
  mes: number;
}

/** RF-ANI-05: contatos externos chegam na Wave 07 (Contatos). */
export interface FonteContatosExternos {
  aniversarios(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<ContatoExternoRegistro[]>;
}

/** Subconjunto da Linha do Tempo usado aqui (implementado por `ServicoSocial`). */
export interface PublicadorLinhaDoTempo {
  publicarNoContexto(ctx: ContextoTransacao, dados: NovaPublicacao): Promise<Id>;
  publicarAutomatica(ctx: ContextoTransacao, dados: NovaPublicacao & { chaveAutomatica: string }): Promise<Id | null>;
}
