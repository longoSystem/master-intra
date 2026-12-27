type ValorDe<T> = T[keyof T];

/** Enums da Fase 2, espelhados em `schema.prisma` (LAC-15). */

export const SituacaoParticipacaoEvento = {
  CONFIRMADO: 'CONFIRMADO',
  RECUSADO: 'RECUSADO',
  LISTA_ESPERA: 'LISTA_ESPERA',
} as const;
export type SituacaoParticipacaoEvento = ValorDe<typeof SituacaoParticipacaoEvento>;

export const StatusSorteio = {
  ABERTO: 'ABERTO',
  ENCERRADO: 'ENCERRADO',
  REALIZADO: 'REALIZADO',
  CANCELADO: 'CANCELADO',
} as const;
export type StatusSorteio = ValorDe<typeof StatusSorteio>;

export const TipoMidiaGaleria = {
  FOTO: 'FOTO',
  VIDEO: 'VIDEO',
} as const;
export type TipoMidiaGaleria = ValorDe<typeof TipoMidiaGaleria>;

export const OrigemVideo = {
  ARQUIVO: 'ARQUIVO',
  LINK: 'LINK',
} as const;
export type OrigemVideo = ValorDe<typeof OrigemVideo>;

export const StatusProcessamentoMidia = {
  PENDENTE: 'PENDENTE',
  PROCESSADA: 'PROCESSADA',
  FALHOU: 'FALHOU',
} as const;
export type StatusProcessamentoMidia = ValorDe<typeof StatusProcessamentoMidia>;

export const StatusPedidoRemocao = {
  PENDENTE: 'PENDENTE',
  EM_ANALISE: 'EM_ANALISE',
  ACEITO: 'ACEITO',
  RECUSADO: 'RECUSADO',
} as const;
export type StatusPedidoRemocao = ValorDe<typeof StatusPedidoRemocao>;

export const OrigemAgendaEvento = {
  MANUAL: 'MANUAL',
  RESERVA: 'RESERVA',
  EVENTO: 'EVENTO',
} as const;
export type OrigemAgendaEvento = ValorDe<typeof OrigemAgendaEvento>;

export const SituacaoConvite = {
  PENDENTE: 'PENDENTE',
  ACEITO: 'ACEITO',
  RECUSADO: 'RECUSADO',
} as const;
export type SituacaoConvite = ValorDe<typeof SituacaoConvite>;

export const SituacaoIdeia = {
  ENVIADA: 'ENVIADA',
  EM_AVALIACAO: 'EM_AVALIACAO',
  APROVADA: 'APROVADA',
  RECUSADA: 'RECUSADA',
  PREMIADA: 'PREMIADA',
  IMPLANTADA: 'IMPLANTADA',
} as const;
export type SituacaoIdeia = ValorDe<typeof SituacaoIdeia>;

export const TipoItemConhecimento = {
  PERGUNTA: 'PERGUNTA',
  ARTIGO: 'ARTIGO',
  MANUAL: 'MANUAL',
  VIDEO: 'VIDEO',
  FLUXO: 'FLUXO',
} as const;
export type TipoItemConhecimento = ValorDe<typeof TipoItemConhecimento>;

/** Ciclo de aprovação do item (RF-BAS-18); "a vencer" e "vencido" derivam de vence_em. */
export const StatusAprovacaoConhecimento = {
  NAO_REQUERIDA: 'NAO_REQUERIDA',
  RASCUNHO: 'RASCUNHO',
  EM_APROVACAO: 'EM_APROVACAO',
  DEVOLVIDO: 'DEVOLVIDO',
  APROVADO: 'APROVADO',
} as const;
export type StatusAprovacaoConhecimento = ValorDe<typeof StatusAprovacaoConhecimento>;

export const MotivoPontuacaoConhecimento = {
  PERGUNTA: 'PERGUNTA',
  RESPOSTA: 'RESPOSTA',
  MELHOR_RESPOSTA: 'MELHOR_RESPOSTA',
  ARTIGO: 'ARTIGO',
  MANUAL: 'MANUAL',
} as const;
export type MotivoPontuacaoConhecimento = ValorDe<typeof MotivoPontuacaoConhecimento>;

export const FormatoCurso = {
  RAPIDO: 'RAPIDO',
  COMPLETO: 'COMPLETO',
} as const;
export type FormatoCurso = ValorDe<typeof FormatoCurso>;

export const VisibilidadeCurso = {
  PUBLICA: 'PUBLICA',
  PRIVADA: 'PRIVADA',
  CONVIDADOS: 'CONVIDADOS',
} as const;
export type VisibilidadeCurso = ValorDe<typeof VisibilidadeCurso>;

export const LocalCurso = {
  ONLINE: 'ONLINE',
  PRESENCIAL: 'PRESENCIAL',
} as const;
export type LocalCurso = ValorDe<typeof LocalCurso>;

export const TipoAulaCurso = {
  VIDEO: 'VIDEO',
  DOCUMENTO: 'DOCUMENTO',
  LINK: 'LINK',
  TEXTO: 'TEXTO',
} as const;
export type TipoAulaCurso = ValorDe<typeof TipoAulaCurso>;

export const TipoQuestao = {
  UNICA_ESCOLHA: 'UNICA_ESCOLHA',
  MULTIPLA_ESCOLHA: 'MULTIPLA_ESCOLHA',
  VERDADEIRO_FALSO: 'VERDADEIRO_FALSO',
} as const;
export type TipoQuestao = ValorDe<typeof TipoQuestao>;

export const SituacaoMatricula = {
  INSCRITO: 'INSCRITO',
  EM_ANDAMENTO: 'EM_ANDAMENTO',
  CONCLUIDO: 'CONCLUIDO',
  REPROVADO: 'REPROVADO',
  CANCELADO: 'CANCELADO',
} as const;
export type SituacaoMatricula = ValorDe<typeof SituacaoMatricula>;

/** Fluxos sensíveis têm respostas cifradas e acesso só dos participantes (RN-REQ-04). */
export const SensibilidadeFluxo = {
  NENHUMA: 'NENHUMA',
  SAUDE: 'SAUDE',
  DESLIGAMENTO: 'DESLIGAMENTO',
} as const;
export type SensibilidadeFluxo = ValorDe<typeof SensibilidadeFluxo>;

export const StatusVersaoFluxo = {
  RASCUNHO: 'RASCUNHO',
  PUBLICADA: 'PUBLICADA',
  SUBSTITUIDA: 'SUBSTITUIDA',
} as const;
export type StatusVersaoFluxo = ValorDe<typeof StatusVersaoFluxo>;

/** GRUPO corresponde a um segmento da estrutura organizacional. */
export const TipoResponsavelEtapa = {
  PESSOA: 'PESSOA',
  GRUPO: 'GRUPO',
  CARGO: 'CARGO',
  SUPERIOR: 'SUPERIOR',
} as const;
export type TipoResponsavelEtapa = ValorDe<typeof TipoResponsavelEtapa>;

export const TipoCampoFormulario = {
  TEXTO: 'TEXTO',
  TEXTO_LONGO: 'TEXTO_LONGO',
  NUMERO: 'NUMERO',
  MOEDA: 'MOEDA',
  DATA: 'DATA',
  LISTA: 'LISTA',
  MULTIPLA_ESCOLHA: 'MULTIPLA_ESCOLHA',
  USUARIO: 'USUARIO',
  ARQUIVO: 'ARQUIVO',
} as const;
export type TipoCampoFormulario = ValorDe<typeof TipoCampoFormulario>;

export const StatusRequisicao = {
  RASCUNHO: 'RASCUNHO',
  EM_ANDAMENTO: 'EM_ANDAMENTO',
  DEVOLVIDA: 'DEVOLVIDA',
  CONCLUIDA: 'CONCLUIDA',
  REPROVADA: 'REPROVADA',
  CANCELADA: 'CANCELADA',
  ARQUIVADA: 'ARQUIVADA',
} as const;
export type StatusRequisicao = ValorDe<typeof StatusRequisicao>;

export const AcaoTramite = {
  ENVIAR: 'ENVIAR',
  APROVAR: 'APROVAR',
  REPROVAR: 'REPROVAR',
  DEVOLVER: 'DEVOLVER',
  REENVIAR: 'REENVIAR',
  ENCAMINHAR: 'ENCAMINHAR',
  COMENTAR: 'COMENTAR',
  ESCALONAR: 'ESCALONAR',
  CANCELAR: 'CANCELAR',
  ARQUIVAR: 'ARQUIVAR',
} as const;
export type AcaoTramite = ValorDe<typeof AcaoTramite>;

export const StatusReserva = {
  PENDENTE: 'PENDENTE',
  AGUARDANDO: 'AGUARDANDO',
  APROVADA: 'APROVADA',
  REJEITADA: 'REJEITADA',
  EXPIRADA: 'EXPIRADA',
  CANCELADA: 'CANCELADA',
  UTILIZADA: 'UTILIZADA',
} as const;
export type StatusReserva = ValorDe<typeof StatusReserva>;

export const TipoAreaTarefa = {
  AREA: 'AREA',
  PROJETO: 'PROJETO',
} as const;
export type TipoAreaTarefa = ValorDe<typeof TipoAreaTarefa>;

export const StatusAreaTarefa = {
  ATIVA: 'ATIVA',
  PAUSADA: 'PAUSADA',
  CONCLUIDA: 'CONCLUIDA',
  ARQUIVADA: 'ARQUIVADA',
} as const;
export type StatusAreaTarefa = ValorDe<typeof StatusAreaTarefa>;

export const PrioridadeTarefa = {
  BAIXA: 'BAIXA',
  MEDIA: 'MEDIA',
  ALTA: 'ALTA',
  URGENTE: 'URGENTE',
} as const;
export type PrioridadeTarefa = ValorDe<typeof PrioridadeTarefa>;

/** Situação das tarefas do módulo TAR (StatusTarefa é o da fila interna). */
export const SituacaoTarefa = {
  A_FAZER: 'A_FAZER',
  EM_ANDAMENTO: 'EM_ANDAMENTO',
  CONCLUIDA: 'CONCLUIDA',
  ARQUIVADA: 'ARQUIVADA',
} as const;
export type SituacaoTarefa = ValorDe<typeof SituacaoTarefa>;

export const TipoAtividadeArea = {
  TAREFA_CRIADA: 'TAREFA_CRIADA',
  TAREFA_ATRIBUIDA: 'TAREFA_ATRIBUIDA',
  SITUACAO_ALTERADA: 'SITUACAO_ALTERADA',
  COMENTARIO: 'COMENTARIO',
  HORAS_REGISTRADAS: 'HORAS_REGISTRADAS',
  ANEXO: 'ANEXO',
  PARTICIPANTE_ALTERADO: 'PARTICIPANTE_ALTERADO',
} as const;
export type TipoAtividadeArea = ValorDe<typeof TipoAtividadeArea>;

/** Níveis cumulativos: GERENCIAR inclui EDITAR (enviar), que inclui BAIXAR, que inclui VER. */
export const NivelPermissaoArquivo = {
  VER: 'VER',
  BAIXAR: 'BAIXAR',
  EDITAR: 'EDITAR',
  GERENCIAR: 'GERENCIAR',
} as const;
export type NivelPermissaoArquivo = ValorDe<typeof NivelPermissaoArquivo>;

export const FormatoDocumento = {
  TEXTO: 'TEXTO',
  PDF: 'PDF',
} as const;
export type FormatoDocumento = ValorDe<typeof FormatoDocumento>;

export const CriterioSignatario = {
  TODOS: 'TODOS',
  DEPARTAMENTO: 'DEPARTAMENTO',
  CARGO: 'CARGO',
} as const;
export type CriterioSignatario = ValorDe<typeof CriterioSignatario>;

export const TipoAutomacaoPublicacao = {
  BOAS_VINDAS: 'BOAS_VINDAS',
  MUDANCA_FUNCAO: 'MUDANCA_FUNCAO',
  TEMPO_CASA: 'TEMPO_CASA',
  CALENDARIO: 'CALENDARIO',
} as const;
export type TipoAutomacaoPublicacao = ValorDe<typeof TipoAutomacaoPublicacao>;

export const StatusPublicacaoPrevista = {
  PREVISTA: 'PREVISTA',
  ADIADA: 'ADIADA',
  PUBLICADA: 'PUBLICADA',
  CANCELADA: 'CANCELADA',
} as const;
export type StatusPublicacaoPrevista = ValorDe<typeof StatusPublicacaoPrevista>;

export const StatusExecucaoAutomacao = {
  PUBLICADA: 'PUBLICADA',
  IGNORADA: 'IGNORADA',
  FALHOU: 'FALHOU',
} as const;
export type StatusExecucaoAutomacao = ValorDe<typeof StatusExecucaoAutomacao>;

export const TipoIndicador = {
  ACESSOS: 'ACESSOS',
  USUARIOS_ATIVOS_DIA: 'USUARIOS_ATIVOS_DIA',
  USUARIOS_ATIVOS_MES: 'USUARIOS_ATIVOS_MES',
  ADESAO: 'ADESAO',
  ENGAJAMENTO: 'ENGAJAMENTO',
  ALCANCE_COMUNICADOS: 'ALCANCE_COMUNICADOS',
  PRAZOS_REQUISICOES: 'PRAZOS_REQUISICOES',
  PRAZOS_TAREFAS: 'PRAZOS_TAREFAS',
  PREENCHIMENTO_PERFIL: 'PREENCHIMENTO_PERFIL',
} as const;
export type TipoIndicador = ValorDe<typeof TipoIndicador>;

export const FormatoRelatorio = {
  XLSX: 'XLSX',
  PDF: 'PDF',
} as const;
export type FormatoRelatorio = ValorDe<typeof FormatoRelatorio>;

export const FrequenciaRecorrencia = {
  DIARIA: 'DIARIA',
  SEMANAL: 'SEMANAL',
  MENSAL: 'MENSAL',
  ANUAL: 'ANUAL',
} as const;
export type FrequenciaRecorrencia = ValorDe<typeof FrequenciaRecorrencia>;

export const EscopoApi = {
  USUARIOS_LER: 'USUARIOS_LER',
  USUARIOS_ESCREVER: 'USUARIOS_ESCREVER',
  ESTRUTURA_LER: 'ESTRUTURA_LER',
  ESTRUTURA_ESCREVER: 'ESTRUTURA_ESCREVER',
  IMPORTACOES_ESCREVER: 'IMPORTACOES_ESCREVER',
} as const;
export type EscopoApi = ValorDe<typeof EscopoApi>;

export const EventoWebhook = {
  IMPORTACAO_CONCLUIDA: 'IMPORTACAO_CONCLUIDA',
  REQUISICAO_CONCLUIDA: 'REQUISICAO_CONCLUIDA',
  USUARIO_CRIADO: 'USUARIO_CRIADO',
  USUARIO_ATUALIZADO: 'USUARIO_ATUALIZADO',
  USUARIO_DESLIGADO: 'USUARIO_DESLIGADO',
  DOCUMENTO_ASSINADO: 'DOCUMENTO_ASSINADO',
} as const;
export type EventoWebhook = ValorDe<typeof EventoWebhook>;

export const StatusEntregaWebhook = {
  PENDENTE: 'PENDENTE',
  ENTREGUE: 'ENTREGUE',
  FALHOU: 'FALHOU',
} as const;
export type StatusEntregaWebhook = ValorDe<typeof StatusEntregaWebhook>;
