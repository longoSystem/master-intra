import type {
  AnotacaoDto,
  FeriadoDto,
  Id,
  ListarAnotacoesQuery,
  OrigemAgendaEvento,
  Recorrencia,
  ReferenciaDto,
  SituacaoConvite,
  SituacaoSincronizacaoDto,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface DadosCompromisso {
  titulo: string;
  descricaoHtml: string | null;
  local: string | null;
  inicioEm: Date;
  terminoEm: Date;
  diaInteiro: boolean;
  recorrencia: Recorrencia | null;
  lembreteMinutos: number | null;
}

export interface ConvidadoRegistro {
  usuario: ReferenciaDto;
  situacao: SituacaoConvite;
  respondidoEm: Date | null;
}

export interface CompromissoRegistro extends DadosCompromisso {
  id: Id;
  organizador: ReferenciaDto;
  origem: OrigemAgendaEvento;
  convidados: ConvidadoRegistro[];
}

/** Compromisso gerado por outro módulo; um por participante. Ids internos (`eventos.id`, `reservas.id`). */
export type VinculoAgenda = { eventoId: Id } | { reservaId: Id };

export interface DadosAnotacao {
  titulo: string;
  corpoHtml: string | null;
  etiquetas: string[];
}

export interface DadosFeriado {
  nome: string;
  data: Date;
  recorrenteAnual: boolean;
  unidadeId: Id | null;
}

export interface RepositorioCompromissos {
  criar(ctx: ContextoTransacao, organizadorId: Id, dados: DadosCompromisso, convidadosIds: readonly Id[]): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosCompromisso): Promise<void>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<CompromissoRegistro | null>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  convidar(ctx: ContextoTransacao, id: Id, usuariosIds: readonly Id[]): Promise<void>;
  removerConvidados(ctx: ContextoTransacao, id: Id, usuariosIds: readonly Id[]): Promise<void>;
  /** Mudança de horário: todos voltam a PENDENTE. */
  reiniciarConvites(ctx: ContextoTransacao, id: Id): Promise<void>;
  responder(ctx: ContextoTransacao, id: Id, usuarioId: Id, situacao: SituacaoConvite, quando: Date): Promise<void>;
  /** Séries do usuário (organizador ou convidado que não recusou) que podem tocar [de, ate). */
  doUsuario(ctx: ContextoTransacao, usuarioId: Id, de: Date, ate: Date): Promise<CompromissoRegistro[]>;
  /** Convites PENDENTES ainda não terminados; séries recorrentes vêm todas e são avaliadas pelo serviço. */
  convitesPendentes(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<CompromissoRegistro[]>;

  /** Cria ou reativa o compromisso do participante. */
  salvarVinculado(ctx: ContextoTransacao, vinculo: VinculoAgenda, usuarioId: Id, dados: DadosCompromisso): Promise<void>;
  atualizarVinculados(ctx: ContextoTransacao, vinculo: VinculoAgenda, dados: DadosCompromisso): Promise<void>;
  /** Sem `usuarioId`, exclui o de todos; `exceto` preserva os informados. */
  excluirVinculados(ctx: ContextoTransacao, vinculo: VinculoAgenda, quando: Date, filtro?: { usuarioId?: Id; exceto?: readonly Id[] }): Promise<void>;

  /** Anotações: sempre do autor informado (RN-AGE-02, também garantido por RLS). */
  listarAnotacoes(ctx: ContextoTransacao, autorId: Id, filtro: ListarAnotacoesQuery): Promise<PaginaRegistros<AnotacaoDto>>;
  buscarAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id): Promise<AnotacaoDto | null>;
  criarAnotacao(ctx: ContextoTransacao, autorId: Id, dados: DadosAnotacao): Promise<Id>;
  atualizarAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id, dados: DadosAnotacao): Promise<void>;
  excluirAnotacao(ctx: ContextoTransacao, autorId: Id, id: Id, quando: Date): Promise<void>;

  /** `unidadeId` definido: gerais + da unidade; `undefined`: todos. */
  listarFeriados(ctx: ContextoTransacao, unidadeId: Id | null | undefined): Promise<FeriadoDto[]>;
  buscarFeriado(ctx: ContextoTransacao, id: Id): Promise<FeriadoDto | null>;
  unidadeExiste(ctx: ContextoTransacao, id: Id): Promise<boolean>;
  criarFeriado(ctx: ContextoTransacao, dados: DadosFeriado): Promise<Id>;
  atualizarFeriado(ctx: ContextoTransacao, id: Id, dados: DadosFeriado): Promise<void>;
  excluirFeriado(ctx: ContextoTransacao, id: Id): Promise<void>;
}

/**
 * Port da sincronização com Google/Microsoft (RF-AGE-11). Um adaptador real exige consentimento
 * OAuth por usuário e tokens cifrados; deve apenas enfileirar o envio em `propagar`, nunca chamar
 * o provedor dentro da transação.
 */
export interface SincronizadorAgendaExterna {
  situacao(): SituacaoSincronizacaoDto;
  propagar(ctx: ContextoTransacao, mudanca: { compromissoId: Id; operacao: 'SALVAR' | 'EXCLUIR' }): Promise<void>;
}

export interface EventoNaAgenda {
  /** Id interno (`eventos.id`). */
  eventoId: Id;
  titulo: string;
  local: string;
  inicioEm: Date;
  terminoEm: Date;
}

/** Port oferecido ao módulo de eventos (RF-EVE-07). */
export interface AgendaParticipante {
  incluir(ctx: ContextoTransacao, evento: EventoNaAgenda, usuarioId: Id): Promise<void>;
  atualizar(ctx: ContextoTransacao, evento: EventoNaAgenda): Promise<void>;
  remover(ctx: ContextoTransacao, eventoId: Id, usuarioId: Id): Promise<void>;
  removerTodos(ctx: ContextoTransacao, eventoId: Id): Promise<void>;
}

/** Port consumido pelos contadores do cabeçalho (RF-INI-04). */
export interface ContadorConvites {
  contar(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<number>;
}
