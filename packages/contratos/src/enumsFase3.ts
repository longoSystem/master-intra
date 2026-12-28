/** Enums canônicos da Fase 3 (Wave 02: CHT, CAN, ENG). Espelham o PostgreSQL/Prisma. */

type ValorDe<T> = T[keyof T];

export const TipoConversa = {
  INDIVIDUAL: 'INDIVIDUAL',
  GRUPO: 'GRUPO',
} as const;
export type TipoConversa = ValorDe<typeof TipoConversa>;

export const TipoEventoChatWs = {
  MENSAGEM_ENVIADA: 'MENSAGEM_ENVIADA',
  MENSAGEM_REMOVIDA: 'MENSAGEM_REMOVIDA',
  MENSAGEM_ENTREGUE: 'MENSAGEM_ENTREGUE',
  MENSAGEM_LIDA: 'MENSAGEM_LIDA',
  PRESENCA_ATUALIZADA: 'PRESENCA_ATUALIZADA',
  PARTICIPANTE_ALTERADO: 'PARTICIPANTE_ALTERADO',
} as const;
export type TipoEventoChatWs = ValorDe<typeof TipoEventoChatWs>;

export const StatusPresencaChat = {
  ONLINE: 'ONLINE',
  AUSENTE: 'AUSENTE',
  OFFLINE: 'OFFLINE',
} as const;
export type StatusPresencaChat = ValorDe<typeof StatusPresencaChat>;

export const TipoBlocoHotsite = {
  TEXTO: 'TEXTO',
  IMAGEM: 'IMAGEM',
  VIDEO: 'VIDEO',
  BOTAO: 'BOTAO',
  GALERIA: 'GALERIA',
  FORMULARIO: 'FORMULARIO',
} as const;
export type TipoBlocoHotsite = ValorDe<typeof TipoBlocoHotsite>;

export const StatusNewsletter = {
  RASCUNHO: 'RASCUNHO',
  AGENDADA: 'AGENDADA',
  ENVIANDO: 'ENVIANDO',
  ENVIADA: 'ENVIADA',
  CANCELADA: 'CANCELADA',
} as const;
export type StatusNewsletter = ValorDe<typeof StatusNewsletter>;

export const TipoEventoNewsletter = {
  ABERTURA: 'ABERTURA',
  CLIQUE: 'CLIQUE',
} as const;
export type TipoEventoNewsletter = ValorDe<typeof TipoEventoNewsletter>;

export const TipoComunidade = {
  ABERTA: 'ABERTA',
  CONVITE: 'CONVITE',
} as const;
export type TipoComunidade = ValorDe<typeof TipoComunidade>;

export const PapelComunidade = {
  MEMBRO: 'MEMBRO',
  MODERADOR: 'MODERADOR',
  ADMIN: 'ADMIN',
} as const;
export type PapelComunidade = ValorDe<typeof PapelComunidade>;

export const StatusMembroComunidade = {
  ATIVO: 'ATIVO',
  PENDENTE: 'PENDENTE',
  RECUSADO: 'RECUSADO',
} as const;
export type StatusMembroComunidade = ValorDe<typeof StatusMembroComunidade>;

export const FormatoImportacaoHolerite = {
  CSV: 'CSV',
  XML: 'XML',
} as const;
export type FormatoImportacaoHolerite = ValorDe<typeof FormatoImportacaoHolerite>;

export const StatusImportacaoHolerite = {
  RECEBIDA: 'RECEBIDA',
  PROCESSANDO: 'PROCESSANDO',
  CONFERENCIA: 'CONFERENCIA',
  PUBLICADA: 'PUBLICADA',
  ERRO: 'ERRO',
  CANCELADA: 'CANCELADA',
} as const;
export type StatusImportacaoHolerite = ValorDe<typeof StatusImportacaoHolerite>;

export const StatusDivergenciaHolerite = {
  ABERTA: 'ABERTA',
  EM_ANALISE: 'EM_ANALISE',
  RESOLVIDA: 'RESOLVIDA',
  IMPROCEDENTE: 'IMPROCEDENTE',
} as const;
export type StatusDivergenciaHolerite = ValorDe<typeof StatusDivergenciaHolerite>;

export const TipoDivulgacaoVaga = {
  INTERNA: 'INTERNA',
  EXTERNA: 'EXTERNA',
  AMBAS: 'AMBAS',
} as const;
export type TipoDivulgacaoVaga = ValorDe<typeof TipoDivulgacaoVaga>;

export const StatusVaga = {
  RASCUNHO: 'RASCUNHO',
  ABERTA: 'ABERTA',
  PAUSADA: 'PAUSADA',
  ENCERRADA: 'ENCERRADA',
  CANCELADA: 'CANCELADA',
} as const;
export type StatusVaga = ValorDe<typeof StatusVaga>;

export const StatusCandidatura = {
  ATIVA: 'ATIVA',
  APROVADA: 'APROVADA',
  REPROVADA: 'REPROVADA',
  DESISTIU: 'DESISTIU',
} as const;
export type StatusCandidatura = ValorDe<typeof StatusCandidatura>;

export const NivelImpactoUrgencia = {
  BAIXO: 'BAIXO',
  MEDIO: 'MEDIO',
  ALTO: 'ALTO',
  CRITICO: 'CRITICO',
} as const;
export type NivelImpactoUrgencia = ValorDe<typeof NivelImpactoUrgencia>;

export const PrioridadeChamado = {
  BAIXA: 'BAIXA',
  MEDIA: 'MEDIA',
  ALTA: 'ALTA',
  URGENTE: 'URGENTE',
} as const;
export type PrioridadeChamado = ValorDe<typeof PrioridadeChamado>;

export const StatusChamado = {
  ABERTO: 'ABERTO',
  EM_ATENDIMENTO: 'EM_ATENDIMENTO',
  AGUARDANDO_SOLICITANTE: 'AGUARDANDO_SOLICITANTE',
  RESOLVIDO: 'RESOLVIDO',
  ENCERRADO: 'ENCERRADO',
  REABERTO: 'REABERTO',
  CANCELADO: 'CANCELADO',
} as const;
export type StatusChamado = ValorDe<typeof StatusChamado>;

export const TipoObraBiblioteca = {
  FISICA: 'FISICA',
  DIGITAL: 'DIGITAL',
} as const;
export type TipoObraBiblioteca = ValorDe<typeof TipoObraBiblioteca>;

export const StatusEmprestimo = {
  ATIVO: 'ATIVO',
  DEVOLVIDO: 'DEVOLVIDO',
  ATRASADO: 'ATRASADO',
} as const;
export type StatusEmprestimo = ValorDe<typeof StatusEmprestimo>;

export const StatusReservaObra = {
  AGUARDANDO: 'AGUARDANDO',
  DISPONIVEL: 'DISPONIVEL',
  ATENDIDA: 'ATENDIDA',
  CANCELADA: 'CANCELADA',
  EXPIRADA: 'EXPIRADA',
} as const;
export type StatusReservaObra = ValorDe<typeof StatusReservaObra>;

export const StatusPlanoAuditoria = {
  PLANEJADO: 'PLANEJADO',
  EM_ANDAMENTO: 'EM_ANDAMENTO',
  CONCLUIDO: 'CONCLUIDO',
  CANCELADO: 'CANCELADO',
} as const;
export type StatusPlanoAuditoria = ValorDe<typeof StatusPlanoAuditoria>;

export const StatusAuditoriaInterna = {
  AGENDADA: 'AGENDADA',
  EM_EXECUCAO: 'EM_EXECUCAO',
  CONCLUIDA: 'CONCLUIDA',
  CANCELADA: 'CANCELADA',
} as const;
export type StatusAuditoriaInterna = ValorDe<typeof StatusAuditoriaInterna>;

export const StatusNaoConformidade = {
  ABERTA: 'ABERTA',
  EM_TRATAMENTO: 'EM_TRATAMENTO',
  AGUARDANDO_VERIFICACAO: 'AGUARDANDO_VERIFICACAO',
  ENCERRADA: 'ENCERRADA',
} as const;
export type StatusNaoConformidade = ValorDe<typeof StatusNaoConformidade>;

export const StatusDenuncia = {
  RECEBIDA: 'RECEBIDA',
  EM_APURACAO: 'EM_APURACAO',
  CONCLUIDA: 'CONCLUIDA',
  ARQUIVADA: 'ARQUIVADA',
} as const;
export type StatusDenuncia = ValorDe<typeof StatusDenuncia>;
