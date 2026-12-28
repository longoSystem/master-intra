/**
 * Catálogos globais da Fase 1: perfis (seção 3.1), matriz de permissões (seção 3.3),
 * bases legais padrão (RNF-PRI-01) e apresentação padrão dos módulos (RNF-MAN-01).
 * Fonte única para o seed global e para o provisionamento de empresas.
 */
import {
  AcaoPermissao,
  AreaModulo,
  BaseLegalLgpd,
  EscopoPermissao,
  MODULOS,
  ModuloCodigo,
  PerfilAcessoCodigo,
  TipoTermo,
} from '@master-intra/contratos';

// ---------------------------------------------------------------------------
// Perfis padrão (3.1)
// ---------------------------------------------------------------------------
export interface PerfilPadraoCatalogo {
  codigo: PerfilAcessoCodigo;
  nome: string;
  descricao: string;
}

export const PERFIS_PADRAO: readonly PerfilPadraoCatalogo[] = [
  { codigo: PerfilAcessoCodigo.COLABORADOR, nome: 'Colaborador', descricao: 'Acesso básico: consulta conteúdos, interage e gerencia os próprios dados.' },
  { codigo: PerfilAcessoCodigo.GESTOR, nome: 'Gestor', descricao: 'Colaborador com visão da equipe e aprovações da sua área.' },
  { codigo: PerfilAcessoCodigo.COMUNICACAO, nome: 'Comunicação', descricao: 'Publica e gerencia avisos, comunicados, notícias, enquetes e conteúdos institucionais.' },
  { codigo: PerfilAcessoCodigo.RH, nome: 'Recursos Humanos', descricao: 'Gerencia pessoas, estrutura, capacitação, holerites e documentos.' },
  { codigo: PerfilAcessoCodigo.ADMIN_MODULO, nome: 'Administrador de módulo', descricao: 'Gerencia um módulo específico, definido na atribuição do perfil ao usuário.' },
  { codigo: PerfilAcessoCodigo.ADMIN_GERAL, nome: 'Administrador geral', descricao: 'Configura a plataforma, usuários, perfis e módulos. Sem acesso a ficha médica e holerites.' },
  { codigo: PerfilAcessoCodigo.DPO, nome: 'Encarregado de dados (DPO)', descricao: 'Atende titulares, mantém bases legais e registra incidentes de privacidade.' },
  { codigo: PerfilAcessoCodigo.DIRETORIA, nome: 'Diretoria', descricao: 'Consulta indicadores consolidados.' },
  { codigo: PerfilAcessoCodigo.EXTERNO, nome: 'Externo', descricao: 'Acesso restrito à extranet, notícias externas e recrutamento.' },
];

// ---------------------------------------------------------------------------
// Matriz de permissões (3.3)
//
// Célula: letras V (visualizar), C (criar), G (gerenciar), A (aprovar),
// P (próprios); "@ESCOPO" restringe o alcance (EQUIPE, AREA); "#RECURSO" indica
// um recurso específico do módulo; "-" sem acesso.
// Colunas: Colaborador | Gestor | Comunicação | RH | Administrador geral | Externo
// ---------------------------------------------------------------------------
type Celula = string;
type LinhaMatriz = readonly [ModuloCodigo, string, Celula, Celula, Celula, Celula, Celula, Celula];

const COLUNAS_MATRIZ = [
  PerfilAcessoCodigo.COLABORADOR,
  PerfilAcessoCodigo.GESTOR,
  PerfilAcessoCodigo.COMUNICACAO,
  PerfilAcessoCodigo.RH,
  PerfilAcessoCodigo.ADMIN_GERAL,
  PerfilAcessoCodigo.EXTERNO,
] as const;

/** Linhas da matriz 3.3 do documento de requisitos. */
const MATRIZ_3_3: readonly LinhaMatriz[] = [
  [ModuloCodigo.AVI, 'GERAL', 'V', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.COM, 'GERAL', 'V', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.NTC, 'GERAL', 'V', 'V', 'G', 'V', 'G', '-'],
  [ModuloCodigo.NTC, 'EXTERNAS', '-', '-', '-', '-', '-', 'V'],
  [ModuloCodigo.GAL, 'GERAL', 'V', 'V', 'G', 'V', 'G', '-'],
  [ModuloCodigo.CAN, 'GERAL', 'V', 'V', 'G', 'V', 'G', '-'],
  [ModuloCodigo.ENQ, 'GERAL', 'V', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.EVE, 'GERAL', 'V', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.SOC, 'GERAL', 'VC', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.AGE, 'GERAL', 'P', 'P', 'P', 'P', 'P', '-'],
  [ModuloCodigo.BAS, 'GERAL', 'VC', 'VCA', 'VC', 'VCA', 'G', '-'],
  [ModuloCodigo.CAP, 'GERAL', 'V', 'V@EQUIPE', 'V', 'G', 'G', '-'],
  [ModuloCodigo.REQ, 'GERAL', 'CP', 'CA', 'CA', 'CA', 'G', '-'],
  [ModuloCodigo.RES, 'GERAL', 'CP', 'CA', 'CP', 'CP', 'G', '-'],
  [ModuloCodigo.TAR, 'GERAL', 'CP', 'CG@AREA', 'CP', 'CP', 'G', '-'],
  [ModuloCodigo.PER, 'GERAL', 'P', 'V@EQUIPE', 'V', 'G', 'G', '-'],
  [ModuloCodigo.PER, 'FICHA_MEDICA', 'P', '-', '-', '-', '-', '-'],
  [ModuloCodigo.HOL, 'GERAL', 'P', 'P', 'P', 'G', '-', '-'],
  [ModuloCodigo.DOC, 'GERAL', 'P', 'V@EQUIPE', 'P', 'G', 'G', '-'],
  [ModuloCodigo.REC, 'GERAL', 'V', 'VCA', 'V', 'G', '-', 'CP'],
  [ModuloCodigo.IND, 'GERAL', '-', 'V@EQUIPE', 'V', 'V', 'G', '-'],
  [ModuloCodigo.ADM, 'GERAL', '-', '-', '-', '-', 'G', '-'],
  [ModuloCodigo.ADM, 'USUARIOS', '-', '-', '-', 'V', 'G', '-'],
  [ModuloCodigo.LGP, 'GERAL', 'P', 'P', 'P', 'V', 'V', 'P'],
];

/**
 * Linhas COMPLEMENTARES (fora da matriz 3.3) para módulos das Fases 1 e 2 que a matriz
 * não lista. Decisão de projeto revisável pelo administrador de cada empresa.
 */
const MATRIZ_COMPLEMENTAR: readonly LinhaMatriz[] = [
  [ModuloCodigo.INI, 'GERAL', 'V', 'V', 'V', 'V', 'V', 'V'],
  [ModuloCodigo.NOT, 'GERAL', 'P', 'P', 'P', 'P', 'P', 'P'],
  [ModuloCodigo.CTT, 'GERAL', 'V', 'V', 'V', 'V', 'G', '-'],
  [ModuloCodigo.INS, 'GERAL', 'V', 'V', 'G', 'V', 'G', 'V'],
  [ModuloCodigo.SOF, 'GERAL', 'V', 'V', 'V', 'V', 'G', '-'],
  [ModuloCodigo.ANI, 'GERAL', 'VC', 'VC', 'VC', 'VC', 'G', '-'],
  [ModuloCodigo.EST, 'GERAL', 'V', 'V', 'V', 'G', 'G', '-'],
  [ModuloCodigo.IDE, 'GERAL', 'VC', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.ARQ, 'GERAL', 'VC', 'VC', 'VC', 'VC', 'G', '-'],
  [ModuloCodigo.CPA, 'GERAL', '-', '-', 'G', 'V', 'G', '-'],
  [ModuloCodigo.API, 'GERAL', '-', '-', '-', '-', 'G', '-'],
  [ModuloCodigo.CHT, 'GERAL', 'VC', 'VC', 'VC', 'VC', 'G', '-'],
  [ModuloCodigo.ENG, 'GERAL', 'VC', 'VC', 'G', 'VC', 'G', '-'],
  [ModuloCodigo.HLP, 'GERAL', 'CP', 'CA', 'CP', 'CP', 'G', '-'],
  [ModuloCodigo.BIB, 'GERAL', 'VC', 'VC', 'VC', 'VC', 'G', '-'],
  [ModuloCodigo.AUD, 'GERAL', '-', 'V@EQUIPE', '-', 'V', 'G', '-'],
  [ModuloCodigo.EXT, 'GERAL', '-', '-', '-', '-', 'G', 'V'],
];

/** Permissões de perfis que não aparecem como coluna na matriz 3.3. */
const PERMISSOES_EXTRAS: readonly { perfil: PerfilAcessoCodigo; modulo: ModuloCodigo; recurso: string; celula: Celula }[] = [
  { perfil: PerfilAcessoCodigo.DPO, modulo: ModuloCodigo.LGP, recurso: 'GERAL', celula: 'G' },
  { perfil: PerfilAcessoCodigo.DIRETORIA, modulo: ModuloCodigo.IND, recurso: 'GERAL', celula: 'V' },
];

export interface PermissaoCatalogo {
  codigo: string;
  modulo: ModuloCodigo;
  recurso: string;
  acao: AcaoPermissao;
  escopo: EscopoPermissao;
  descricao: string;
}

const ACOES_POR_LETRA: Readonly<Record<string, AcaoPermissao>> = {
  V: AcaoPermissao.VISUALIZAR,
  C: AcaoPermissao.CRIAR,
  G: AcaoPermissao.GERENCIAR,
  A: AcaoPermissao.APROVAR,
  P: AcaoPermissao.PROPRIOS,
};

const ESCOPOS_CELULA: Readonly<Record<string, EscopoPermissao>> = {
  EQUIPE: EscopoPermissao.EQUIPE,
  AREA: EscopoPermissao.AREA,
};

const DESCRICAO_ACAO: Readonly<Record<AcaoPermissao, string>> = {
  VISUALIZAR: 'Visualizar',
  CRIAR: 'Criar',
  GERENCIAR: 'Gerenciar',
  APROVAR: 'Aprovar',
  PROPRIOS: 'Gerenciar os próprios registros',
};

function codigoPermissao(modulo: ModuloCodigo, recurso: string, acao: AcaoPermissao, escopo: EscopoPermissao): string {
  return `${modulo}.${recurso}.${acao}.${escopo}`;
}

function interpretarCelula(modulo: ModuloCodigo, recurso: string, celula: Celula): PermissaoCatalogo[] {
  if (celula === '-') return [];
  const [letras = '', escopoTexto] = celula.split('@');
  const escopoCelula = escopoTexto === undefined ? EscopoPermissao.TODOS : ESCOPOS_CELULA[escopoTexto];
  if (escopoCelula === undefined) throw new Error(`Escopo inválido na matriz: ${celula}`);

  return [...letras].map((letra) => {
    const acao = ACOES_POR_LETRA[letra];
    if (acao === undefined) throw new Error(`Letra inválida na matriz: ${celula}`);
    const escopo = acao === AcaoPermissao.PROPRIOS ? EscopoPermissao.PROPRIOS : escopoCelula;
    const nomeModulo = MODULOS[modulo].nome;
    const sufixoRecurso = recurso === 'GERAL' ? '' : ` (${recurso.toLowerCase().replace('_', ' ')})`;
    const sufixoEscopo = escopo === EscopoPermissao.TODOS || escopo === EscopoPermissao.PROPRIOS ? '' : ` — ${escopo.toLowerCase()}`;
    return {
      codigo: codigoPermissao(modulo, recurso, acao, escopo),
      modulo,
      recurso,
      acao,
      escopo,
      descricao: `${DESCRICAO_ACAO[acao]}: ${nomeModulo}${sufixoRecurso}${sufixoEscopo}`.slice(0, 255),
    };
  });
}

export interface VinculoPerfilPermissao {
  perfil: PerfilAcessoCodigo;
  permissao: string;
}

function montarMatriz(): { permissoes: PermissaoCatalogo[]; vinculos: VinculoPerfilPermissao[] } {
  const permissoes = new Map<string, PermissaoCatalogo>();
  const vinculos: VinculoPerfilPermissao[] = [];
  const registrar = (perfil: PerfilAcessoCodigo, lista: PermissaoCatalogo[]): void => {
    for (const p of lista) {
      permissoes.set(p.codigo, p);
      vinculos.push({ perfil, permissao: p.codigo });
    }
  };

  for (const [modulo, recurso, ...celulas] of [...MATRIZ_3_3, ...MATRIZ_COMPLEMENTAR]) {
    celulas.forEach((celula, indice) => {
      const perfil = COLUNAS_MATRIZ[indice];
      if (perfil !== undefined) registrar(perfil, interpretarCelula(modulo, recurso, celula));
    });
  }
  for (const extra of PERMISSOES_EXTRAS) {
    registrar(extra.perfil, interpretarCelula(extra.modulo, extra.recurso, extra.celula));
  }
  return { permissoes: [...permissoes.values()], vinculos };
}

const MATRIZ_MONTADA = montarMatriz();

/** Todas as permissões distintas do catálogo global. */
export const PERMISSOES: readonly PermissaoCatalogo[] = MATRIZ_MONTADA.permissoes;

/**
 * Vínculos perfil × permissão. ADMIN_MODULO não recebe vínculos estáticos: o módulo
 * administrado vem de `usuario_perfis.modulo` e é avaliado pela camada de autorização.
 */
export const PERFIL_PERMISSOES: readonly VinculoPerfilPermissao[] = MATRIZ_MONTADA.vinculos;

// ---------------------------------------------------------------------------
// Bases legais padrão (RNF-PRI-01)
// ---------------------------------------------------------------------------
export interface BaseLegalCatalogo {
  modulo?: ModuloCodigo;
  tratamento: string;
  finalidade: string;
  base_legal: BaseLegalLgpd;
  dados_tratados: string;
  retencao: string;
}

export const BASES_LEGAIS_PADRAO: readonly BaseLegalCatalogo[] = [
  { modulo: ModuloCodigo.EST, tratamento: 'Cadastro de colaboradores', finalidade: 'Identificar o colaborador e organizar a estrutura da empresa na intranet.', base_legal: BaseLegalLgpd.EXECUCAO_CONTRATO, dados_tratados: 'Nome, e-mail corporativo, matrícula, CPF, cargo, departamento, unidade.', retencao: 'Vínculo ativo + 5 anos' },
  { modulo: ModuloCodigo.AUT, tratamento: 'Autenticação e segurança de acesso', finalidade: 'Controlar o acesso, prevenir fraudes e proteger as contas.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Credenciais (hash), sessões, IP (hash), dispositivo, MFA cifrado.', retencao: 'Sessão + 6 meses' },
  { modulo: ModuloCodigo.ADM, tratamento: 'Trilha de auditoria', finalidade: 'Registrar ações administrativas e acessos para prestação de contas.', base_legal: BaseLegalLgpd.OBRIGACAO_LEGAL, dados_tratados: 'Identificador do autor, ação, entidade, data e hora.', retencao: '5 anos' },
  { modulo: ModuloCodigo.COM, tratamento: 'Comunicados oficiais', finalidade: 'Entregar comunicados e registrar ciência e posicionamento.', base_legal: BaseLegalLgpd.EXECUCAO_CONTRATO, dados_tratados: 'Destinatário, leitura, resposta, data e hora.', retencao: 'Vínculo ativo + 5 anos' },
  { modulo: ModuloCodigo.PER, tratamento: 'Ficha médica pessoal', finalidade: 'Permitir que o titular registre dados de saúde e contatos para emergências e compartilhe por concessão.', base_legal: BaseLegalLgpd.CONSENTIMENTO, dados_tratados: 'Dados de saúde autodeclarados e contatos de emergência (cifrados).', retencao: 'Até a revogação ou o desligamento' },
  { modulo: ModuloCodigo.SOC, tratamento: 'Rede social e aniversários', finalidade: 'Promover a integração entre colaboradores.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Publicações, reações, data de aniversário e tempo de casa (com opção de ocultar).', retencao: 'Vínculo ativo' },
  { modulo: ModuloCodigo.LGP, tratamento: 'Atendimento ao titular', finalidade: 'Responder às solicitações de direitos do titular.', base_legal: BaseLegalLgpd.OBRIGACAO_LEGAL, dados_tratados: 'Identificação do titular, pedido, resposta e prazos.', retencao: '5 anos' },
  { modulo: ModuloCodigo.NOT, tratamento: 'Notificações e alertas', finalidade: 'Entregar alertas internos e resumos por e-mail.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Destinatário, preferências de canal, leitura e histórico.', retencao: '12 meses' },
  { modulo: ModuloCodigo.EVE, tratamento: 'Eventos e sorteios internos', finalidade: 'Gerenciar inscrições, lista de espera e participação em sorteios.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Inscrição, presença e resultado.', retencao: 'Vínculo ativo + 2 anos' },
  { modulo: ModuloCodigo.GAL, tratamento: 'Galerias de fotos e vídeos', finalidade: 'Divulgar registros de eventos corporativos e tratar pedidos de remoção.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Mídias institucionais e pedidos de retirada de imagem.', retencao: 'Vínculo ativo ou até remoção' },
  { modulo: ModuloCodigo.REQ, tratamento: 'Requisições e fluxos de aprovação', finalidade: 'Tramitar pedidos internos entre áreas e aprovadores.', base_legal: BaseLegalLgpd.EXECUCAO_CONTRATO, dados_tratados: 'Solicitante, formulário cifrado, histórico de decisões e anexos.', retencao: '5 anos' },
  { modulo: ModuloCodigo.RES, tratamento: 'Reserva de recursos compartilhados', finalidade: 'Controlar agendamentos de salas e veículos corporativos.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Solicitante, horário, recurso e aprovação.', retencao: '2 anos' },
  { modulo: ModuloCodigo.CAP, tratamento: 'Capacitação e certificados', finalidade: 'Registrar trilhas, avaliações e emissão de certificados.', base_legal: BaseLegalLgpd.EXECUCAO_CONTRATO, dados_tratados: 'Matrículas, notas, progresso e código de certificado.', retencao: 'Vínculo ativo + 5 anos' },
  { modulo: ModuloCodigo.DOC, tratamento: 'Documentos eletrônicos e assinaturas', finalidade: 'Coletar ciência e assinatura eletrônica em políticas e termos.', base_legal: BaseLegalLgpd.OBRIGACAO_LEGAL, dados_tratados: 'Titular, versão do documento, data/hora e hash de assinatura.', retencao: '5 anos após vigência' },
  { modulo: ModuloCodigo.CHT, tratamento: 'Chat e reuniões online', finalidade: 'Viabilizar comunicação instantânea e registro auditável quando aplicável.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Participantes, mensagens, presença e links de reunião.', retencao: 'Vínculo ativo + 2 anos' },
  { modulo: ModuloCodigo.CAN, tratamento: 'Canais editoriais e newsletters', finalidade: 'Distribuir blog, hotsites, newsletters e programação de TV corporativa.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Métricas agregadas de abertura e clique por token assinado.', retencao: '2 anos' },
  { modulo: ModuloCodigo.ENG, tratamento: 'Engajamento, stories e classificados', finalidade: 'Fomentar reconhecimento entre pares, comunidades e classificados internos.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Stories (24h), reconhecimentos, anúncios (30d) e moderação.', retencao: '24h (stories), 30d (classificados), vínculo ativo (demais)' },
  { modulo: ModuloCodigo.HOL, tratamento: 'Holerite Online', finalidade: 'Disponibilizar demonstrativos de pagamento e tratar divergências com o RH.', base_legal: BaseLegalLgpd.OBRIGACAO_LEGAL, dados_tratados: 'Dados financeiros e rubricas cifrados em repouso (AES-256-GCM), ciência e divergências.', retencao: '5 anos (obrigação trabalhista/fiscal)' },
  { modulo: ModuloCodigo.REC, tratamento: 'Recrutamento e Seleção', finalidade: 'Conduzir processos seletivos internos e banco de talentos externo.', base_legal: BaseLegalLgpd.CONSENTIMENTO, dados_tratados: 'Currículo, candidaturas, etapas e avaliações.', retencao: '12 meses para currículos externos' },
  { modulo: ModuloCodigo.HLP, tratamento: 'Help Desk interno', finalidade: 'Atender chamados internos e cumprir níveis de serviço.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Solicitante, descrição do chamado, anexos e SLA.', retencao: '2 anos' },
  { modulo: ModuloCodigo.BIB, tratamento: 'Biblioteca corporativa', finalidade: 'Controlar acervo, empréstimos e devoluções de exemplares.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Empréstimos, datas de devolução e reservas.', retencao: 'Vínculo ativo' },
  { modulo: ModuloCodigo.AUD, tratamento: 'Auditoria interna de processos', finalidade: 'Executar checklists, planos de ação e não conformidades.', base_legal: BaseLegalLgpd.LEGITIMO_INTERESSE, dados_tratados: 'Responsáveis, evidências, notas e planos de ação.', retencao: '5 anos' },
  { modulo: ModuloCodigo.EXT, tratamento: 'Extranet e Canal de Denúncias', finalidade: 'Compartilhar conteúdo com parceiros externos e receber denúncias anônimas.', base_legal: BaseLegalLgpd.OBRIGACAO_LEGAL, dados_tratados: 'Convites externos com expiração e denúncias sem vínculo nem IP.', retencao: 'Expiração do acesso / 5 anos para denúncias' },
  { modulo: ModuloCodigo.API, tratamento: 'Integrações e API Pública', finalidade: 'Integrar sistemas autorizados via OAuth2 e webhooks assinados.', base_legal: BaseLegalLgpd.EXECUCAO_CONTRATO, dados_tratados: 'Credenciais de aplicação (cifradas) e logs de entrega.', retencao: '2 anos' },
];

// ---------------------------------------------------------------------------
// Apresentação padrão dos módulos e dados iniciais da empresa
// ---------------------------------------------------------------------------
const COR_POR_AREA: Readonly<Record<AreaModulo, string>> = {
  PLATAFORMA: '#4338CA',
  COMUNICACAO: '#0D9488',
  PRODUTIVIDADE: '#2563EB',
  COLABORACAO: '#DB2777',
  RECURSOS_HUMANOS: '#EA580C',
  EXTRANET: '#7C3AED',
  ADMINISTRACAO: '#475569',
};

const ICONE_POR_MODULO: Readonly<Record<ModuloCodigo, string>> = {
  GER: 'layers', AUT: 'lock', INI: 'home', NOT: 'bell', PER: 'user', AVI: 'megaphone',
  COM: 'mail-check', CTT: 'contact', ENQ: 'bar-chart-3', EVE: 'calendar-days', GAL: 'images',
  INS: 'building-2', NTC: 'newspaper', CHT: 'message-circle', CAN: 'gallery-horizontal',
  AGE: 'calendar', BAS: 'book-open', CAP: 'graduation-cap', REQ: 'clipboard-list',
  RES: 'calendar-check', SOF: 'app-window', TAR: 'list-checks', ARQ: 'folder', HLP: 'life-buoy',
  BIB: 'library', AUD: 'shield-check', SOC: 'users', ANI: 'cake', IDE: 'lightbulb',
  ENG: 'trophy', HOL: 'receipt', DOC: 'file-text', REC: 'briefcase', EST: 'network',
  CPA: 'clipboard-check', EXT: 'globe', ADM: 'settings', LGP: 'shield', IND: 'line-chart',
  API: 'plug',
};

export interface ModuloConfiguracaoCatalogo {
  codigo: ModuloCodigo;
  ativo: boolean;
  cor: string;
  icone: string;
  ordem: number;
  rotulo: string;
}

/** Fases 1, 2 e 3 ativas, exceto HLP (desligado por padrão — decisão 13.5). */
export const MODULOS_CONFIGURACAO_PADRAO: readonly ModuloConfiguracaoCatalogo[] = Object.values(MODULOS).map(
  (modulo, indice) => ({
    codigo: modulo.codigo,
    ativo: modulo.codigo !== ModuloCodigo.HLP,
    cor: COR_POR_AREA[modulo.area],
    icone: ICONE_POR_MODULO[modulo.codigo],
    ordem: (indice + 1) * 10,
    rotulo: modulo.nome.slice(0, 60),
  }),
);

export const FINALIDADES_COMUNICADO_PADRAO: readonly string[] = ['Comunicado', 'Sistema de Gestão da Qualidade'];

export const CONFIGURACAO_VISUAL_PADRAO = {
  cor_primaria: '#4338CA',
  cor_destaque: '#0D9488',
} as const;

export interface TermoCatalogo {
  tipo: TipoTermo;
  versao: number;
  titulo: string;
  conteudo_html: string;
}

export const TERMOS_PADRAO: readonly TermoCatalogo[] = [
  {
    tipo: TipoTermo.TERMOS_USO,
    versao: 1,
    titulo: 'Termos de uso — versão 1',
    conteudo_html:
      '<h1>Termos de uso</h1><p>Versão inicial gerada no provisionamento. A empresa deve revisá-la com sua equipe jurídica antes da publicação.</p><p>A intranet é de uso corporativo. O usuário é responsável pela guarda das suas credenciais e pelo conteúdo que publicar.</p>',
  },
  {
    tipo: TipoTermo.POLITICA_PRIVACIDADE,
    versao: 1,
    titulo: 'Política de privacidade — versão 1',
    conteudo_html:
      '<h1>Política de privacidade</h1><p>Versão inicial gerada no provisionamento. A empresa deve revisá-la com seu encarregado de dados antes da publicação.</p><p>Os tratamentos de dados pessoais, suas finalidades e bases legais estão listados na área de privacidade, onde o titular também pode exercer seus direitos.</p>',
  },
];
