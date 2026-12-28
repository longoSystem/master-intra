/**
 * Constantes centralizadas (`as const`) e tipos derivados.
 * Fonte: MasterIntra-Requisitos.md — seções 2.2, 3.1, 3.3 e módulos 5.x.
 */

type ValorDe<T> = T[keyof T];

/** Perfis de acesso (seção 3.1). */
export const PerfilAcessoCodigo = {
  COLABORADOR: 'COLABORADOR',
  GESTOR: 'GESTOR',
  COMUNICACAO: 'COMUNICACAO',
  RH: 'RH',
  ADMIN_MODULO: 'ADMIN_MODULO',
  ADMIN_GERAL: 'ADMIN_GERAL',
  DPO: 'DPO',
  DIRETORIA: 'DIRETORIA',
  EXTERNO: 'EXTERNO',
} as const;
export type PerfilAcessoCodigo = ValorDe<typeof PerfilAcessoCodigo>;

/** Ações da matriz de permissões (legenda V/C/G/A/P — seção 3.3). */
export const AcaoPermissao = {
  VISUALIZAR: 'VISUALIZAR',
  CRIAR: 'CRIAR',
  GERENCIAR: 'GERENCIAR',
  APROVAR: 'APROVAR',
  PROPRIOS: 'PROPRIOS',
} as const;
export type AcaoPermissao = ValorDe<typeof AcaoPermissao>;

/** Áreas funcionais dos módulos (seção 2.1/2.2). */
export const AreaModulo = {
  PLATAFORMA: 'PLATAFORMA',
  COMUNICACAO: 'COMUNICACAO',
  PRODUTIVIDADE: 'PRODUTIVIDADE',
  COLABORACAO: 'COLABORACAO',
  RECURSOS_HUMANOS: 'RECURSOS_HUMANOS',
  EXTRANET: 'EXTRANET',
  ADMINISTRACAO: 'ADMINISTRACAO',
} as const;
export type AreaModulo = ValorDe<typeof AreaModulo>;

/** Fases de entrega (seção 2.2). */
export type FaseModulo = 1 | 2 | 3;

/** Siglas dos 40 módulos (seção 2.2). */
export const ModuloCodigo = {
  GER: 'GER', AUT: 'AUT', INI: 'INI', NOT: 'NOT', PER: 'PER',
  AVI: 'AVI', COM: 'COM', CTT: 'CTT', ENQ: 'ENQ', EVE: 'EVE',
  GAL: 'GAL', INS: 'INS', NTC: 'NTC', CHT: 'CHT', CAN: 'CAN',
  AGE: 'AGE', BAS: 'BAS', CAP: 'CAP', REQ: 'REQ', RES: 'RES',
  SOF: 'SOF', TAR: 'TAR', ARQ: 'ARQ', HLP: 'HLP', BIB: 'BIB',
  AUD: 'AUD', SOC: 'SOC', ANI: 'ANI', IDE: 'IDE', ENG: 'ENG',
  HOL: 'HOL', DOC: 'DOC', REC: 'REC', EST: 'EST', CPA: 'CPA',
  EXT: 'EXT', ADM: 'ADM', LGP: 'LGP', IND: 'IND', API: 'API',
} as const;
export type ModuloCodigo = ValorDe<typeof ModuloCodigo>;

export interface DefinicaoModulo {
  readonly codigo: ModuloCodigo;
  readonly nome: string;
  readonly area: AreaModulo;
  readonly fase: FaseModulo;
}

const P = AreaModulo.PLATAFORMA;
const C = AreaModulo.COMUNICACAO;
const PR = AreaModulo.PRODUTIVIDADE;
const CO = AreaModulo.COLABORACAO;
const RH = AreaModulo.RECURSOS_HUMANOS;
const EX = AreaModulo.EXTRANET;
const AD = AreaModulo.ADMINISTRACAO;

/** Catálogo de módulos com área e fase (seção 2.2). */
export const MODULOS: Readonly<Record<ModuloCodigo, DefinicaoModulo>> = {
  GER: { codigo: 'GER', nome: 'Padrões comuns a todos os módulos', area: P, fase: 1 },
  AUT: { codigo: 'AUT', nome: 'Autenticação e acesso', area: P, fase: 1 },
  INI: { codigo: 'INI', nome: 'Página inicial e navegação', area: P, fase: 1 },
  NOT: { codigo: 'NOT', nome: 'Notificações', area: P, fase: 1 },
  PER: { codigo: 'PER', nome: 'Meu Perfil', area: P, fase: 1 },
  AVI: { codigo: 'AVI', nome: 'Avisos', area: C, fase: 1 },
  COM: { codigo: 'COM', nome: 'Comunicado Interno', area: C, fase: 1 },
  CTT: { codigo: 'CTT', nome: 'Contatos e Ramais', area: C, fase: 1 },
  ENQ: { codigo: 'ENQ', nome: 'Enquetes e Quiz', area: C, fase: 1 },
  EVE: { codigo: 'EVE', nome: 'Eventos e Sorteios', area: C, fase: 2 },
  GAL: { codigo: 'GAL', nome: 'Galerias', area: C, fase: 2 },
  INS: { codigo: 'INS', nome: 'Institucional', area: C, fase: 1 },
  NTC: { codigo: 'NTC', nome: 'Notícias', area: C, fase: 1 },
  CHT: { codigo: 'CHT', nome: 'Chat e reuniões online', area: C, fase: 3 },
  CAN: { codigo: 'CAN', nome: 'Canais editoriais', area: C, fase: 3 },
  AGE: { codigo: 'AGE', nome: 'Agenda', area: PR, fase: 2 },
  BAS: { codigo: 'BAS', nome: 'Base de Conhecimento', area: PR, fase: 2 },
  CAP: { codigo: 'CAP', nome: 'Capacitação e Universidade Corporativa', area: PR, fase: 2 },
  REQ: { codigo: 'REQ', nome: 'Requisições (fluxos de trabalho)', area: PR, fase: 2 },
  RES: { codigo: 'RES', nome: 'Reserva de Recursos', area: PR, fase: 2 },
  SOF: { codigo: 'SOF', nome: 'Softwares e links úteis', area: PR, fase: 1 },
  TAR: { codigo: 'TAR', nome: 'Tarefas', area: PR, fase: 2 },
  ARQ: { codigo: 'ARQ', nome: 'Diretório de arquivos', area: PR, fase: 2 },
  HLP: { codigo: 'HLP', nome: 'Help Desk', area: PR, fase: 3 },
  BIB: { codigo: 'BIB', nome: 'Biblioteca', area: PR, fase: 3 },
  AUD: { codigo: 'AUD', nome: 'Auditoria de processos', area: PR, fase: 3 },
  SOC: { codigo: 'SOC', nome: 'Social (Linha do Tempo)', area: CO, fase: 1 },
  ANI: { codigo: 'ANI', nome: 'Aniversariantes e tempo de casa', area: CO, fase: 1 },
  IDE: { codigo: 'IDE', nome: 'Caixa de Ideias', area: CO, fase: 2 },
  ENG: { codigo: 'ENG', nome: 'Stories, reconhecimento, classificados e comunidades', area: CO, fase: 3 },
  HOL: { codigo: 'HOL', nome: 'Holerite Online', area: RH, fase: 3 },
  DOC: { codigo: 'DOC', nome: 'Documentos eletrônicos', area: RH, fase: 2 },
  REC: { codigo: 'REC', nome: 'Recrutamento e Seleção', area: RH, fase: 3 },
  EST: { codigo: 'EST', nome: 'Estrutura organizacional', area: RH, fase: 1 },
  CPA: { codigo: 'CPA', nome: 'Campanhas e publicações automáticas', area: RH, fase: 2 },
  EXT: { codigo: 'EXT', nome: 'Extranet', area: EX, fase: 3 },
  ADM: { codigo: 'ADM', nome: 'Painel administrativo', area: AD, fase: 1 },
  LGP: { codigo: 'LGP', nome: 'LGPD e privacidade', area: AD, fase: 1 },
  IND: { codigo: 'IND', nome: 'Indicadores e relatórios', area: AD, fase: 2 },
  API: { codigo: 'API', nome: 'Integrações e API', area: AD, fase: 2 },
};

export const SituacaoUsuario = {
  ATIVO: 'ATIVO',
  INATIVO: 'INATIVO',
  BLOQUEADO: 'BLOQUEADO',
  PRIMEIRO_ACESSO: 'PRIMEIRO_ACESSO',
} as const;
export type SituacaoUsuario = ValorDe<typeof SituacaoUsuario>;

export const Visibilidade = {
  PUBLICO: 'PUBLICO',
  PRIVADO: 'PRIVADO',
} as const;
export type Visibilidade = ValorDe<typeof Visibilidade>;

export const CriterioVisibilidade = {
  UNIDADE: 'UNIDADE',
  DEPARTAMENTO: 'DEPARTAMENTO',
  CARGO: 'CARGO',
  SEGMENTO: 'SEGMENTO',
} as const;
export type CriterioVisibilidade = ValorDe<typeof CriterioVisibilidade>;

/** Tipos de conteúdo que aceitam reações/comentários (RF-GER-10). */
export const TipoConteudo = {
  NOTICIA: 'NOTICIA',
  AVISO: 'AVISO',
  COMUNICADO: 'COMUNICADO',
  ENQUETE: 'ENQUETE',
  PUBLICACAO_SOCIAL: 'PUBLICACAO_SOCIAL',
  PAGINA_INSTITUCIONAL: 'PAGINA_INSTITUCIONAL',
  BANNER: 'BANNER',
  COMENTARIO: 'COMENTARIO',
  EVENTO: 'EVENTO',
  SORTEIO: 'SORTEIO',
  ALBUM: 'ALBUM',
  VIDEO: 'VIDEO',
  CAMPANHA_IDEIA: 'CAMPANHA_IDEIA',
  IDEIA: 'IDEIA',
  ITEM_CONHECIMENTO: 'ITEM_CONHECIMENTO',
  RESPOSTA_CONHECIMENTO: 'RESPOSTA_CONHECIMENTO',
  CURSO: 'CURSO',
  FLUXO: 'FLUXO',
  REQUISICAO: 'REQUISICAO',
  RECURSO: 'RECURSO',
  RESERVA: 'RESERVA',
  TAREFA: 'TAREFA',
  ARQUIVO: 'ARQUIVO',
  DOCUMENTO: 'DOCUMENTO',
  AUTOMACAO_PUBLICACAO: 'AUTOMACAO_PUBLICACAO',
  BLOG_POST: 'BLOG_POST',
  HOTSITE: 'HOTSITE',
  STORY: 'STORY',
  RECONHECIMENTO: 'RECONHECIMENTO',
  CLASSIFICADO: 'CLASSIFICADO',
  COMUNIDADE: 'COMUNIDADE',
  VAGA: 'VAGA',
  CHAMADO: 'CHAMADO',
  OBRA: 'OBRA',
  AUDITORIA_INTERNA: 'AUDITORIA_INTERNA',
  CONVERSA: 'CONVERSA',
  FORMULARIO_PUBLICO: 'FORMULARIO_PUBLICO',
} as const;
export type TipoConteudo = ValorDe<typeof TipoConteudo>;

/** Conjunto de reações (RF-GER-10) — nomes próprios do MasterIntra. */
export const TipoReacao = {
  CURTIR: 'CURTIR',
  AMEI: 'AMEI',
  APOIO: 'APOIO',
  PARABENS: 'PARABENS',
  ENGRACADO: 'ENGRACADO',
} as const;
export type TipoReacao = ValorDe<typeof TipoReacao>;

export const StatusPublicacao = {
  RASCUNHO: 'RASCUNHO',
  AGENDADO: 'AGENDADO',
  PUBLICADO: 'PUBLICADO',
  ARQUIVADO: 'ARQUIVADO',
} as const;
export type StatusPublicacao = ValorDe<typeof StatusPublicacao>;

export const CanalNotificacao = {
  IN_APP: 'IN_APP',
  EMAIL: 'EMAIL',
  PUSH: 'PUSH',
  /** Resumo diário por e-mail das notificações não lidas (RF-NOT-09). */
  RESUMO_DIARIO: 'RESUMO_DIARIO',
} as const;
export type CanalNotificacao = ValorDe<typeof CanalNotificacao>;

/** Chaves de `parametros_empresa` (configurações administrativas validadas por Zod — Wave 04). */
export const ChaveParametro = {
  SEGURANCA: 'SEGURANCA',
  SERVIDOR_EMAIL: 'SERVIDOR_EMAIL',
  MODELOS_MENSAGEM: 'MODELOS_MENSAGEM',
  FERIADOS: 'FERIADOS',
  AVISOS_OBRIGATORIOS: 'AVISOS_OBRIGATORIOS',
  PRAZOS_GUARDA: 'PRAZOS_GUARDA',
  IMAGENS_IDENTIDADE: 'IMAGENS_IDENTIDADE',
  PAINEIS_INICIO: 'PAINEIS_INICIO',
  LINKS_APLICATIVO: 'LINKS_APLICATIVO',
  MODERACAO_SOCIAL: 'MODERACAO_SOCIAL',
  BASE_CONHECIMENTO: 'BASE_CONHECIMENTO',
} as const;
export type ChaveParametro = ValorDe<typeof ChaveParametro>;

/** Status do comunicado (RN-COM-01/02). */
export const StatusComunicado = {
  RASCUNHO: 'RASCUNHO',
  AGENDADO: 'AGENDADO',
  EM_ANDAMENTO: 'EM_ANDAMENTO',
  CONCLUIDO: 'CONCLUIDO',
  CANCELADO: 'CANCELADO',
} as const;
export type StatusComunicado = ValorDe<typeof StatusComunicado>;

export const PapelDestinatario = {
  RESPONSAVEL: 'RESPONSAVEL',
  COPIA: 'COPIA',
  COPIA_OCULTA: 'COPIA_OCULTA',
} as const;
export type PapelDestinatario = ValorDe<typeof PapelDestinatario>;

/** Situação de cada destinatário (RN-COM-01/03; DISPENSADO — LAC-14/13.6). */
export const SituacaoDestinatario = {
  PENDENTE: 'PENDENTE',
  RESPONDIDO: 'RESPONDIDO',
  RESPONDIDO_FORA_PRAZO: 'RESPONDIDO_FORA_PRAZO',
  DISPENSADO: 'DISPENSADO',
} as const;
export type SituacaoDestinatario = ValorDe<typeof SituacaoDestinatario>;

export const MotivoConclusaoComunicado = {
  TODOS_RESPONDERAM: 'TODOS_RESPONDERAM',
  PRAZO_EXPIRADO: 'PRAZO_EXPIRADO',
  MANUAL: 'MANUAL',
} as const;
export type MotivoConclusaoComunicado = ValorDe<typeof MotivoConclusaoComunicado>;

/** Tipo de unidade do tenant (LAC-03). */
export const TipoUnidade = {
  MATRIZ: 'MATRIZ',
  FILIAL: 'FILIAL',
} as const;
export type TipoUnidade = ValorDe<typeof TipoUnidade>;

export const EscopoConcessaoFicha = {
  FICHA: 'FICHA',
  CONTATOS: 'CONTATOS',
  AMBOS: 'AMBOS',
} as const;
export type EscopoConcessaoFicha = ValorDe<typeof EscopoConcessaoFicha>;

/** Pedidos do titular (RF-LGP-04, RN-LGP-02). */
export const TipoSolicitacaoLgpd = {
  CONFIRMACAO_TRATAMENTO: 'CONFIRMACAO_TRATAMENTO',
  ACESSO: 'ACESSO',
  CORRECAO: 'CORRECAO',
  PORTABILIDADE: 'PORTABILIDADE',
  REVOGACAO_CONSENTIMENTO: 'REVOGACAO_CONSENTIMENTO',
  ELIMINACAO: 'ELIMINACAO',
} as const;
export type TipoSolicitacaoLgpd = ValorDe<typeof TipoSolicitacaoLgpd>;

export const StatusSolicitacaoLgpd = {
  ABERTA: 'ABERTA',
  EM_ANALISE: 'EM_ANALISE',
  ATENDIDA: 'ATENDIDA',
  NEGADA: 'NEGADA',
  CANCELADA: 'CANCELADA',
} as const;
export type StatusSolicitacaoLgpd = ValorDe<typeof StatusSolicitacaoLgpd>;

// ---------------------------------------------------------------------------
// Enums persistidos no banco (Wave 02). Espelham os tipos enum do PostgreSQL.
// ---------------------------------------------------------------------------

export const SituacaoEmpresa = {
  ATIVA: 'ATIVA',
  SUSPENSA: 'SUSPENSA',
  CANCELADA: 'CANCELADA',
} as const;
export type SituacaoEmpresa = ValorDe<typeof SituacaoEmpresa>;

export const TipoSegmento = {
  MANUAL: 'MANUAL',
  REGRA: 'REGRA',
} as const;
export type TipoSegmento = ValorDe<typeof TipoSegmento>;

/** Alcance de uma permissão (matriz 3.3: "equipe", "área", "próprios"). */
export const EscopoPermissao = {
  TODOS: 'TODOS',
  EQUIPE: 'EQUIPE',
  AREA: 'AREA',
  PROPRIOS: 'PROPRIOS',
} as const;
export type EscopoPermissao = ValorDe<typeof EscopoPermissao>;

export const TipoTermo = {
  TERMOS_USO: 'TERMOS_USO',
  POLITICA_PRIVACIDADE: 'POLITICA_PRIVACIDADE',
} as const;
export type TipoTermo = ValorDe<typeof TipoTermo>;

export const TipoEtiqueta = {
  HABILIDADE: 'HABILIDADE',
  INTERESSE: 'INTERESSE',
} as const;
export type TipoEtiqueta = ValorDe<typeof TipoEtiqueta>;

export const TipoItemCurriculo = {
  FORMACAO: 'FORMACAO',
  EXPERIENCIA: 'EXPERIENCIA',
  CURSO_PALESTRA: 'CURSO_PALESTRA',
  PROJETO: 'PROJETO',
  INFO_ADICIONAL: 'INFO_ADICIONAL',
} as const;
export type TipoItemCurriculo = ValorDe<typeof TipoItemCurriculo>;

export const SecaoInstitucional = {
  SOBRE: 'SOBRE',
  MISSAO: 'MISSAO',
  VISAO: 'VISAO',
  VALORES: 'VALORES',
  FOTOS: 'FOTOS',
  POLITICAS: 'POLITICAS',
  DOCUMENTOS: 'DOCUMENTOS',
} as const;
export type SecaoInstitucional = ValorDe<typeof SecaoInstitucional>;

export const TipoEnquete = {
  ENQUETE: 'ENQUETE',
  QUIZ: 'QUIZ',
} as const;
export type TipoEnquete = ValorDe<typeof TipoEnquete>;

export const OrigemDestinatario = {
  INDIVIDUAL: 'INDIVIDUAL',
  SEGMENTO: 'SEGMENTO',
  DEPARTAMENTO: 'DEPARTAMENTO',
  UNIDADE: 'UNIDADE',
  CARGO: 'CARGO',
} as const;
export type OrigemDestinatario = ValorDe<typeof OrigemDestinatario>;

export const TipoEventoComunicado = {
  CRIADO: 'CRIADO',
  EDITADO: 'EDITADO',
  PUBLICADO: 'PUBLICADO',
  LIDO: 'LIDO',
  RESPONDIDO: 'RESPONDIDO',
  DISPENSADO: 'DISPENSADO',
  CONCLUIDO: 'CONCLUIDO',
  CANCELADO: 'CANCELADO',
} as const;
export type TipoEventoComunicado = ValorDe<typeof TipoEventoComunicado>;

export const TipoMensagemAniversario = {
  ANIVERSARIO: 'ANIVERSARIO',
  TEMPO_CASA: 'TEMPO_CASA',
} as const;
export type TipoMensagemAniversario = ValorDe<typeof TipoMensagemAniversario>;

// ---------------------------------------------------------------- Wave 06

/** Escolaridade da formação acadêmica (RF-PER-10). */
export const Escolaridade = {
  FUNDAMENTAL: 'FUNDAMENTAL',
  MEDIO: 'MEDIO',
  TECNICO: 'TECNICO',
  SUPERIOR: 'SUPERIOR',
  POS_GRADUACAO: 'POS_GRADUACAO',
  MESTRADO: 'MESTRADO',
  DOUTORADO: 'DOUTORADO',
} as const;
export type Escolaridade = ValorDe<typeof Escolaridade>;

export const GrupoSanguineo = {
  A_POS: 'A+', A_NEG: 'A-', B_POS: 'B+', B_NEG: 'B-', AB_POS: 'AB+', AB_NEG: 'AB-', O_POS: 'O+', O_NEG: 'O-',
} as const;
export type GrupoSanguineo = ValorDe<typeof GrupoSanguineo>;

/** Estado de moderação de uma publicação social (RN-SOC-01/02). */
export const ModeracaoPublicacao = {
  VISIVEL: 'VISIVEL',
  OCULTA: 'OCULTA',
  REMOVIDA: 'REMOVIDA',
} as const;
export type ModeracaoPublicacao = ValorDe<typeof ModeracaoPublicacao>;

/** Cards automáticos da linha do tempo (RF-SOC-06/07, RF-ANI-06). */
export const OrigemPublicacaoAutomatica = {
  ANIVERSARIO: 'ANIVERSARIO',
  TEMPO_CASA: 'TEMPO_CASA',
  NOVO_COLABORADOR: 'NOVO_COLABORADOR',
} as const;
export type OrigemPublicacaoAutomatica = ValorDe<typeof OrigemPublicacaoAutomatica>;

/** Decisão da moderação sobre uma publicação denunciada (RF-SOC-11). */
export const DecisaoModeracao = {
  MANTER: 'MANTER',
  REMOVER: 'REMOVER',
} as const;
export type DecisaoModeracao = ValorDe<typeof DecisaoModeracao>;

/** Filtros da lista de aniversariantes (RF-ANI-01/02). */
export const FiltroAniversariantes = {
  HOJE: 'HOJE',
  SEMANA: 'SEMANA',
  ULTIMOS_7_DIAS: 'ULTIMOS_7_DIAS',
  ESTE_MES: 'ESTE_MES',
  PROXIMOS_15_DIAS: 'PROXIMOS_15_DIAS',
  PROXIMOS_30_DIAS: 'PROXIMOS_30_DIAS',
  POR_MES: 'POR_MES',
} as const;
export type FiltroAniversariantes = ValorDe<typeof FiltroAniversariantes>;

/** Origem das pendências da página inicial (RF-INI-11) — extensível nas Fases 2/3. */
export const TipoPendencia = {
  COMUNICADO: 'COMUNICADO',
  AVISO: 'AVISO',
  EVENTO: 'EVENTO',
  CONVITE_AGENDA: 'CONVITE_AGENDA',
  IDEIA: 'IDEIA',
  CONHECIMENTO: 'CONHECIMENTO',
  CURSO: 'CURSO',
  REQUISICAO: 'REQUISICAO',
  RESERVA: 'RESERVA',
  TAREFA: 'TAREFA',
  DOCUMENTO: 'DOCUMENTO',
  COMUNIDADE: 'COMUNIDADE',
  HOLERITE: 'HOLERITE',
  RECRUTAMENTO: 'RECRUTAMENTO',
  HELP_DESK: 'HELP_DESK',
  BIBLIOTECA: 'BIBLIOTECA',
  AUDITORIA_INTERNA: 'AUDITORIA_INTERNA',
} as const;
export type TipoPendencia = ValorDe<typeof TipoPendencia>;

/** Grupos do menu da página inicial (RF-INI-01). */
export const GrupoMenuInicio = {
  COMUNICACAO: 'COMUNICACAO',
  PRODUTIVIDADE: 'PRODUTIVIDADE',
  COLABORACAO: 'COLABORACAO',
} as const;
export type GrupoMenuInicio = ValorDe<typeof GrupoMenuInicio>;

/** Tipos de painel configuráveis da página inicial (RF-INI-07). */
export const TipoPainelInicio = {
  CONTADORES: 'CONTADORES',
  BANNERS: 'BANNERS',
  PENDENCIAS: 'PENDENCIAS',
  ATIVIDADES: 'ATIVIDADES',
  ANIVERSARIANTES: 'ANIVERSARIANTES',
  LINHA_DO_TEMPO: 'LINHA_DO_TEMPO',
  NOTICIAS: 'NOTICIAS',
  AVISOS: 'AVISOS',
} as const;
export type TipoPainelInicio = ValorDe<typeof TipoPainelInicio>;

export const PlataformaAplicativo = {
  ANDROID: 'ANDROID',
  IOS: 'IOS',
} as const;
export type PlataformaAplicativo = ValorDe<typeof PlataformaAplicativo>;

export const TipoSoftware = {
  SOFTWARE: 'SOFTWARE',
  LINK: 'LINK',
} as const;
export type TipoSoftware = ValorDe<typeof TipoSoftware>;

/** Hipóteses legais da LGPD (art. 7º e 11). */
export const BaseLegalLgpd = {
  CONSENTIMENTO: 'CONSENTIMENTO',
  OBRIGACAO_LEGAL: 'OBRIGACAO_LEGAL',
  EXECUCAO_CONTRATO: 'EXECUCAO_CONTRATO',
  EXERCICIO_DIREITOS: 'EXERCICIO_DIREITOS',
  PROTECAO_VIDA: 'PROTECAO_VIDA',
  TUTELA_SAUDE: 'TUTELA_SAUDE',
  LEGITIMO_INTERESSE: 'LEGITIMO_INTERESSE',
} as const;
export type BaseLegalLgpd = ValorDe<typeof BaseLegalLgpd>;

export const GravidadeIncidente = {
  BAIXA: 'BAIXA',
  MEDIA: 'MEDIA',
  ALTA: 'ALTA',
  CRITICA: 'CRITICA',
} as const;
export type GravidadeIncidente = ValorDe<typeof GravidadeIncidente>;

export const StatusIncidenteLgpd = {
  ABERTO: 'ABERTO',
  EM_ANALISE: 'EM_ANALISE',
  COMUNICADO: 'COMUNICADO',
  ENCERRADO: 'ENCERRADO',
} as const;
export type StatusIncidenteLgpd = ValorDe<typeof StatusIncidenteLgpd>;

export const StatusAntivirus = {
  PENDENTE: 'PENDENTE',
  LIMPO: 'LIMPO',
  INFECTADO: 'INFECTADO',
  ERRO: 'ERRO',
  NAO_VERIFICADO: 'NAO_VERIFICADO',
} as const;
export type StatusAntivirus = ValorDe<typeof StatusAntivirus>;

export const StatusTarefa = {
  PENDENTE: 'PENDENTE',
  EM_EXECUCAO: 'EM_EXECUCAO',
  CONCLUIDA: 'CONCLUIDA',
  FALHOU: 'FALHOU',
} as const;
export type StatusTarefa = ValorDe<typeof StatusTarefa>;

/** Converte um objeto de constantes em tupla não vazia para `z.enum`. */
export function valoresEnum<T extends Record<string, string>>(obj: T): [ValorDe<T>, ...ValorDe<T>[]] {
  const valores = Object.values(obj) as ValorDe<T>[];
  const [primeiro, ...resto] = valores;
  if (primeiro === undefined) throw new Error('Enum vazio');
  return [primeiro, ...resto];
}
