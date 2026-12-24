/**
 * Contratos HTTP da Wave 05 — Comunicação oficial (COM, AVI, NTC, INS, CAN).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras (máscaras só no frontend).
 */
import { z } from 'zod';
import { DirecaoOrdenacao, dataHoraIsoSchema, idSchema, ordenacaoSchema, paginacaoEntradaSchema, regraVisibilidadeSchema, somenteDigitosSchema } from './comum.js';
import {
  MotivoConclusaoComunicado,
  PapelDestinatario,
  SecaoInstitucional,
  SituacaoDestinatario,
  StatusComunicado,
  StatusPublicacao,
  TipoEventoComunicado,
  TipoUnidade,
  valoresEnum,
} from './enums.js';
import { anexoSchema, jsonValorSchema } from './servicosComuns.js';

type ValorDe<T> = T[keyof T];

const pessoaSchema = z.object({ id: idSchema, nome: z.string() });
export type PessoaResumoDto = z.infer<typeof pessoaSchema>;
export const pessoaResumoSchema = pessoaSchema;

const htmlSchema = z.string().trim().min(1).max(200_000);
const listaIds = (max: number) => z.array(idSchema).max(max).default([]);

/** Base das listagens: paginação + ordenação (coluna validada no serviço; padrão mais recentes primeiro). */
const listagemBase = paginacaoEntradaSchema.merge(ordenacaoSchema).extend({
  direcao: z.enum(valoresEnum(DirecaoOrdenacao)).default('desc'),
});

/** Link externo (http/https) ou caminho interno iniciado por "/". */
export const linkSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\/[^\s]+$/i.test(v) || /^\/[^\s/][^\s]*$/.test(v) || v === '/', 'Informe uma URL http(s) ou um caminho interno');

// ===========================================================================
// Comunicados (COM)
// ===========================================================================

/** Situação exibida nas telas: limite de retorno vencido aparece como concluído (decisão 13.6). */
export const StatusExibicaoComunicado = {
  RASCUNHO: 'RASCUNHO',
  AGENDADO: 'AGENDADO',
  EM_ANDAMENTO: 'EM_ANDAMENTO',
  CONCLUIDO: 'CONCLUIDO',
  CANCELADO: 'CANCELADO',
} as const;
export type StatusExibicaoComunicado = ValorDe<typeof StatusExibicaoComunicado>;

/** Filtro da caixa de entrada (RF-COM-11). */
export const FiltroCaixaEntrada = {
  NAO_RESPONDIDOS: 'NAO_RESPONDIDOS',
  RESPONDIDOS: 'RESPONDIDOS',
  TODOS: 'TODOS',
} as const;
export type FiltroCaixaEntrada = ValorDe<typeof FiltroCaixaEntrada>;

/** Forma do posicionamento (RF-COM-15). */
export const TipoPosicionamento = {
  LIDO: 'LIDO',
  RESPOSTA_RAPIDA: 'RESPOSTA_RAPIDA',
  COMENTARIO: 'COMENTARIO',
} as const;
export type TipoPosicionamento = ValorDe<typeof TipoPosicionamento>;

export const MAX_RESPOSTAS_RAPIDAS = 5;

/**
 * Seleção de destinatários gravada no comunicado e expandida no ENVIO (decisão 13.6:
 * segmentos/departamentos resolvidos no momento do envio e gravados como snapshot).
 */
export const selecaoDestinatariosSchema = z
  .object({
    responsaveis: z.array(idSchema).min(1).max(50),
    copias: listaIds(1000),
    copias_ocultas: listaIds(1000),
    segmentos: listaIds(100),
    departamentos: listaIds(100),
    unidades: listaIds(100),
    cargos: listaIds(100),
  })
  .strict();
export type SelecaoDestinatarios = z.infer<typeof selecaoDestinatariosSchema>;

const respostaRapidaSchema = z.string().trim().min(1).max(40);

export const salvarComunicadoEntradaSchema = z
  .object({
    assunto: z.string().trim().min(3).max(500),
    corpo_html: htmlSchema,
    finalidade_id: idSchema,
    /** Vazio: envio imediato (RF-COM-03). */
    agendado_para: dataHoraIsoSchema.nullish(),
    limite_retorno: dataHoraIsoSchema.nullish(),
    exige_posicionamento: z.boolean().default(true),
    bloquear_comentarios: z.boolean().default(false),
    concluir_so_com_comentario: z.boolean().default(false),
    respostas_rapidas: z.array(respostaRapidaSchema).max(MAX_RESPOSTAS_RAPIDAS).default([]),
    avisar_email: z.boolean().default(false),
    anexo_ids: listaIds(10),
    destinatarios: selecaoDestinatariosSchema,
    /** Correção de um comunicado já enviado (RN-COM-04). */
    comunicado_origem_id: idSchema.nullish(),
  })
  .strict()
  .refine((v) => !v.limite_retorno || !v.agendado_para || new Date(v.limite_retorno) > new Date(v.agendado_para), {
    message: 'O limite de retorno deve ser posterior ao envio',
    path: ['limite_retorno'],
  })
  .refine((v) => !(v.concluir_so_com_comentario && v.bloquear_comentarios), {
    message: 'Não é possível exigir comentário com comentários bloqueados',
    path: ['concluir_so_com_comentario'],
  })
  .refine((v) => new Set(v.respostas_rapidas.map((r) => r.toLowerCase())).size === v.respostas_rapidas.length, {
    message: 'Respostas rápidas repetidas',
    path: ['respostas_rapidas'],
  });
export type SalvarComunicadoEntrada = z.infer<typeof salvarComunicadoEntradaSchema>;

export const finalidadeComunicadoSchema = z.object({ id: idSchema, nome: z.string(), ativo: z.boolean() });
export type FinalidadeComunicadoDto = z.infer<typeof finalidadeComunicadoSchema>;
export const salvarFinalidadeEntradaSchema = z.object({ nome: z.string().trim().min(2).max(100), ativo: z.boolean().default(true) }).strict();
export type SalvarFinalidadeEntrada = z.infer<typeof salvarFinalidadeEntradaSchema>;

export const comunicadoResumoSchema = z.object({
  id: idSchema,
  numero: z.number().int().positive(),
  assunto: z.string(),
  status: z.enum(valoresEnum(StatusComunicado)),
  status_exibicao: z.enum(valoresEnum(StatusExibicaoComunicado)),
  finalidade: pessoaSchema,
  emissor: pessoaSchema,
  agendado_para: dataHoraIsoSchema.nullable(),
  enviado_em: dataHoraIsoSchema.nullable(),
  limite_retorno: dataHoraIsoSchema.nullable(),
  concluido_em: dataHoraIsoSchema.nullable(),
  motivo_conclusao: z.enum(valoresEnum(MotivoConclusaoComunicado)).nullable(),
  /** Situação do usuário autenticado como destinatário (caixa de entrada). */
  minha_situacao: z.enum(valoresEnum(SituacaoDestinatario)).nullable(),
});
export type ComunicadoResumoDto = z.infer<typeof comunicadoResumoSchema>;

export const destinatarioComunicadoSchema = z.object({
  id: idSchema,
  usuario: pessoaSchema,
  papel: z.enum(valoresEnum(PapelDestinatario)),
  situacao: z.enum(valoresEnum(SituacaoDestinatario)),
  lido_em: dataHoraIsoSchema.nullable(),
  respondido_em: dataHoraIsoSchema.nullable(),
  /** RF-COM-14: destacar (vermelho) quem ainda não respondeu. */
  pendente: z.boolean(),
});
export type DestinatarioComunicadoDto = z.infer<typeof destinatarioComunicadoSchema>;

export const alcanceComunicadoSchema = z.object({
  total: z.number().int().min(0),
  lidos: z.number().int().min(0),
  respondidos: z.number().int().min(0),
  pendentes: z.number().int().min(0),
  dispensados: z.number().int().min(0),
  percentual_leitura: z.number().min(0).max(100),
  percentual_resposta: z.number().min(0).max(100),
});
export type AlcanceComunicadoDto = z.infer<typeof alcanceComunicadoSchema>;

export const comunicadoDetalheSchema = comunicadoResumoSchema.extend({
  corpo_html: z.string(),
  exige_posicionamento: z.boolean(),
  bloquear_comentarios: z.boolean(),
  concluir_so_com_comentario: z.boolean(),
  respostas_rapidas: z.array(z.string()),
  avisar_email: z.boolean(),
  comunicado_origem_id: idSchema.nullable(),
  anexos: z.array(anexoSchema),
  /** Cópias ocultas só aparecem ao emissor e ao gestor do módulo (RN-COM-05 / CA-01). */
  destinatarios: z.array(destinatarioComunicadoSchema),
  /** Controle de leitura e alcance: apenas emissor/gestor (RF-COM-17). */
  alcance: alcanceComunicadoSchema.nullable(),
  meu_papel: z.enum(valoresEnum(PapelDestinatario)).nullable(),
  pode_responder: z.boolean(),
  pode_encerrar: z.boolean(),
  pode_editar: z.boolean(),
});
export type ComunicadoDetalheDto = z.infer<typeof comunicadoDetalheSchema>;

export const listarCaixaEntradaQuerySchema = listagemBase.extend({
  filtro: z.enum(valoresEnum(FiltroCaixaEntrada)).default(FiltroCaixaEntrada.NAO_RESPONDIDOS),
  busca: z.string().trim().min(1).max(150).optional(),
  finalidade_id: idSchema.optional(),
});
export type ListarCaixaEntradaQuery = z.infer<typeof listarCaixaEntradaQuerySchema>;

export const listarComunicadosQuerySchema = listagemBase.extend({
  busca: z.string().trim().min(1).max(150).optional(),
  finalidade_id: idSchema.optional(),
  status: z.enum(valoresEnum(StatusComunicado)).optional(),
  /** Arquivo (RF-COM-19): somente arquivados. */
  arquivados: z.enum(['true', 'false']).transform((v) => v === 'true').prefault('false'),
});
export type ListarComunicadosQuery = z.infer<typeof listarComunicadosQuerySchema>;

export const posicionarEntradaSchema = z
  .object({
    tipo: z.enum(valoresEnum(TipoPosicionamento)),
    resposta_rapida: respostaRapidaSchema.optional(),
    texto: z.string().trim().min(1).max(5000).optional(),
  })
  .strict()
  .refine((v) => v.tipo !== TipoPosicionamento.RESPOSTA_RAPIDA || v.resposta_rapida !== undefined, {
    message: 'Informe a resposta rápida',
    path: ['resposta_rapida'],
  })
  .refine((v) => v.tipo !== TipoPosicionamento.COMENTARIO || v.texto !== undefined, { message: 'Informe o comentário', path: ['texto'] });
export type PosicionarEntrada = z.infer<typeof posicionarEntradaSchema>;

export const posicionamentoSchema = z.object({
  id: idSchema,
  autor: pessoaSchema,
  tipo: z.enum(valoresEnum(TipoPosicionamento)),
  resposta_rapida: z.string().nullable(),
  texto: z.string().nullable(),
  fora_do_prazo: z.boolean(),
  criado_em: dataHoraIsoSchema,
});
export type PosicionamentoDto = z.infer<typeof posicionamentoSchema>;

export const resultadoPosicionamentoSchema = z.object({
  situacao: z.enum(valoresEnum(SituacaoDestinatario)),
  respondido_em: dataHoraIsoSchema.nullable(),
  status_comunicado: z.enum(valoresEnum(StatusComunicado)),
});
export type ResultadoPosicionamentoDto = z.infer<typeof resultadoPosicionamentoSchema>;

export const eventoComunicadoSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoEventoComunicado)),
  ator: pessoaSchema.nullable(),
  detalhes: jsonValorSchema.nullable(),
  ocorrido_em: dataHoraIsoSchema,
});
export type EventoComunicadoDto = z.infer<typeof eventoComunicadoSchema>;

/** Janela de pendências ao entrar (RF-INI-10 / RN-INI-01). */
export const pendentesLoginSchema = z.object({
  exibir_janela: z.boolean(),
  itens: z.array(comunicadoResumoSchema),
});
export type PendentesLoginDto = z.infer<typeof pendentesLoginSchema>;

// ===========================================================================
// Avisos (AVI)
// ===========================================================================

export const AbaAvisos = { NAO_VISTOS: 'NAO_VISTOS', VISTOS: 'VISTOS', TODOS: 'TODOS' } as const;
export type AbaAvisos = ValorDe<typeof AbaAvisos>;

export const salvarAvisoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(150),
    corpo_html: htmlSchema,
    /** Vazio: publica agora; futuro: agendado. */
    publicado_em: dataHoraIsoSchema.nullish(),
    expira_em: dataHoraIsoSchema.nullish(),
    regra: regraVisibilidadeSchema.default({ visibilidade: 'PUBLICO', criterios: [] }),
  })
  .strict()
  .refine((v) => !v.expira_em || !v.publicado_em || new Date(v.expira_em) > new Date(v.publicado_em), {
    message: 'A expiração deve ser posterior à publicação',
    path: ['expira_em'],
  });
export type SalvarAvisoEntrada = z.infer<typeof salvarAvisoEntradaSchema>;

export const avisoResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  autor: pessoaSchema,
  status: z.enum(valoresEnum(StatusPublicacao)),
  publicado_em: dataHoraIsoSchema.nullable(),
  expira_em: dataHoraIsoSchema.nullable(),
  expirado: z.boolean(),
  visto_em: dataHoraIsoSchema.nullable(),
});
export type AvisoResumoDto = z.infer<typeof avisoResumoSchema>;

export const avisoDetalheSchema = avisoResumoSchema.extend({
  corpo_html: z.string(),
  regra: regraVisibilidadeSchema,
  pode_gerenciar: z.boolean(),
});
export type AvisoDetalheDto = z.infer<typeof avisoDetalheSchema>;

export const listarAvisosQuerySchema = listagemBase.extend({
  aba: z.enum(valoresEnum(AbaAvisos)).default(AbaAvisos.NAO_VISTOS),
  de: dataHoraIsoSchema.optional(),
  ate: dataHoraIsoSchema.optional(),
  assunto: z.string().trim().min(1).max(150).optional(),
  autor_id: idSchema.optional(),
});
export type ListarAvisosQuery = z.infer<typeof listarAvisosQuerySchema>;

export const alcanceAvisoSchema = z.object({
  total: z.number().int().min(0),
  vistos: z.number().int().min(0),
  nao_vistos: z.number().int().min(0),
  percentual: z.number().min(0).max(100),
  viram: z.array(z.object({ usuario: pessoaSchema, visto_em: dataHoraIsoSchema })),
  nao_viram: z.array(pessoaSchema),
});
export type AlcanceAvisoDto = z.infer<typeof alcanceAvisoSchema>;

export const vistoAvisoSchema = z.object({ visto_em: dataHoraIsoSchema });

// ===========================================================================
// Notícias (NTC)
// ===========================================================================

export const idiomaSchema = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'Idioma no formato BCP 47 (ex.: pt-BR)');

export const salvarNoticiaEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(150),
    resumo: z.string().trim().max(500).nullish(),
    corpo_html: htmlSchema,
    categoria_id: idSchema,
    idioma: idiomaSchema.default('pt-BR'),
    destaque: z.boolean().default(false),
    imagem_anexo_id: idSchema.nullish(),
    imagem_alt: z.string().trim().min(3).max(200).nullish(),
    publicado_em: dataHoraIsoSchema.nullish(),
    expira_em: dataHoraIsoSchema.nullish(),
    regra: regraVisibilidadeSchema.default({ visibilidade: 'PUBLICO', criterios: [] }),
    /** false: salva como rascunho. */
    publicar: z.boolean().default(true),
  })
  .strict()
  .refine((v) => !v.imagem_anexo_id || !!v.imagem_alt, { message: 'A imagem de capa exige texto alternativo', path: ['imagem_alt'] })
  .refine((v) => !v.expira_em || !v.publicado_em || new Date(v.expira_em) > new Date(v.publicado_em), {
    message: 'A expiração deve ser posterior à publicação',
    path: ['expira_em'],
  });
export type SalvarNoticiaEntrada = z.infer<typeof salvarNoticiaEntradaSchema>;

export const noticiaResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  resumo: z.string().nullable(),
  autor: pessoaSchema,
  categoria: pessoaSchema.nullable(),
  status: z.enum(valoresEnum(StatusPublicacao)),
  aprovacao_pendente: z.boolean(),
  publicado_em: dataHoraIsoSchema.nullable(),
  destaque: z.boolean(),
  idioma: z.string(),
  possui_imagem: z.boolean(),
  total_comentarios: z.number().int().min(0),
});
export type NoticiaResumoDto = z.infer<typeof noticiaResumoSchema>;

export const noticiaDetalheSchema = noticiaResumoSchema.extend({
  corpo_html: z.string(),
  imagem_alt: z.string().nullable(),
  expira_em: dataHoraIsoSchema.nullable(),
  regra: regraVisibilidadeSchema,
  /** RN-NTC-01: data da última alteração quando editada após publicada. */
  editado_em: dataHoraIsoSchema.nullable(),
  util: z.object({ sim: z.number().int().min(0), nao: z.number().int().min(0), minha: z.boolean().nullable() }),
  pode_gerenciar: z.boolean(),
});
export type NoticiaDetalheDto = z.infer<typeof noticiaDetalheSchema>;

export const listarNoticiasQuerySchema = listagemBase.extend({
  de: dataHoraIsoSchema.optional(),
  ate: dataHoraIsoSchema.optional(),
  categoria_id: idSchema.optional(),
  assunto: z.string().trim().min(1).max(150).optional(),
  idioma: idiomaSchema.optional(),
  destaque: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
export type ListarNoticiasQuery = z.infer<typeof listarNoticiasQuerySchema>;

export const versaoNoticiaSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  resumo: z.string().nullable(),
  corpo_html: z.string(),
  autor: pessoaSchema,
  versionado_em: dataHoraIsoSchema,
});
export type VersaoNoticiaDto = z.infer<typeof versaoNoticiaSchema>;

export const avaliarUtilEntradaSchema = z.object({ util: z.boolean() }).strict();
export const enviarNoticiaEmailEntradaSchema = z.object({ usuario_ids: z.array(idSchema).min(1).max(100) }).strict();
export const resultadoEnvioEmailSchema = z.object({ enviados: z.number().int().min(0), ignorados: z.number().int().min(0) });
export type ResultadoEnvioEmailDto = z.infer<typeof resultadoEnvioEmailSchema>;
export const exigeAprovacaoCategoriaEntradaSchema = z.object({ exige_aprovacao: z.boolean() }).strict();

// ===========================================================================
// Institucional (INS)
// ===========================================================================

export const dadosInstitucionaisSchema = z.object({
  razao_social: z.string().nullable(),
  nome_fantasia: z.string().nullable(),
  cnpj: z.string().nullable(),
  ramo_atividade: z.string().nullable(),
  data_fundacao: z.string().nullable(),
  endereco: z.string().nullable(),
  site_url: z.string().nullable(),
  possui_capa: z.boolean(),
  possui_logotipo: z.boolean(),
  atualizado_em: dataHoraIsoSchema.nullable(),
});
export type DadosInstitucionaisDto = z.infer<typeof dadosInstitucionaisSchema>;

export const salvarDadosInstitucionaisEntradaSchema = z
  .object({
    razao_social: z.string().trim().min(2).max(200),
    nome_fantasia: z.string().trim().max(150).nullish(),
    cnpj: somenteDigitosSchema.length(14).nullish(),
    ramo_atividade: z.string().trim().max(150).nullish(),
    data_fundacao: z.string().date().nullish(),
    endereco: z.string().trim().max(300).nullish(),
    site_url: z.string().trim().url().max(500).refine((v) => /^https?:\/\//i.test(v), 'Use http(s)').nullish(),
    capa_anexo_id: idSchema.nullish(),
    logotipo_anexo_id: idSchema.nullish(),
  })
  .strict();
export type SalvarDadosInstitucionaisEntrada = z.infer<typeof salvarDadosInstitucionaisEntradaSchema>;

export const paginaInstitucionalSchema = z.object({
  id: idSchema,
  secao: z.enum(valoresEnum(SecaoInstitucional)),
  titulo: z.string(),
  corpo_html: z.string().nullable(),
  ordem: z.number().int(),
  possui_imagem: z.boolean(),
  regra: regraVisibilidadeSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type PaginaInstitucionalDto = z.infer<typeof paginaInstitucionalSchema>;

export const salvarPaginaInstitucionalEntradaSchema = z
  .object({
    secao: z.enum(valoresEnum(SecaoInstitucional)),
    titulo: z.string().trim().min(2).max(200),
    corpo_html: z.string().trim().max(200_000).nullish(),
    ordem: z.number().int().min(0).max(9999).default(0),
    imagem_anexo_id: idSchema.nullish(),
    regra: regraVisibilidadeSchema.default({ visibilidade: 'PUBLICO', criterios: [] }),
  })
  .strict()
  .refine((v) => v.secao !== SecaoInstitucional.FOTOS || !!v.imagem_anexo_id || v.corpo_html !== undefined, {
    message: 'Foto institucional exige imagem',
    path: ['imagem_anexo_id'],
  });
export type SalvarPaginaInstitucionalEntrada = z.infer<typeof salvarPaginaInstitucionalEntradaSchema>;

export const listarPaginasInstitucionaisQuerySchema = listagemBase.extend({
  secao: z.enum(valoresEnum(SecaoInstitucional)).optional(),
});
export type ListarPaginasInstitucionaisQuery = z.infer<typeof listarPaginasInstitucionaisQuerySchema>;

export const visaoInstitucionalSchema = z.object({
  dados: dadosInstitucionaisSchema,
  missao: paginaInstitucionalSchema.nullable(),
  visao: paginaInstitucionalSchema.nullable(),
  valores: paginaInstitucionalSchema.nullable(),
  sobre: paginaInstitucionalSchema.nullable(),
});
export type VisaoInstitucionalDto = z.infer<typeof visaoInstitucionalSchema>;

/** Unidade do cadastro único (RN-INS-01) exibida no institucional. */
export const unidadeInstitucionalSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoUnidade)),
  nome: z.string(),
  logradouro: z.string().nullable(),
  numero: z.string().nullable(),
  complemento: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  cep: z.string().nullable(),
});
export type UnidadeInstitucionalDto = z.infer<typeof unidadeInstitucionalSchema>;

// ===========================================================================
// Banners (CAN · RF-CAN-01)
// ===========================================================================

export const bannerSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  categoria_id: idSchema.nullable(),
  link: z.string().nullable(),
  ordem: z.number().int(),
  inicio_em: dataHoraIsoSchema.nullable(),
  fim_em: dataHoraIsoSchema.nullable(),
  exibir_no_login: z.boolean(),
  ativo: z.boolean(),
  /** Dentro do período e ativo (RN-CAN-02). */
  vigente: z.boolean(),
});
export type BannerDto = z.infer<typeof bannerSchema>;

export const salvarBannerEntradaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(150),
    categoria_id: idSchema.nullish(),
    /** Obrigatório na criação; opcional na edição (mantém a imagem atual). */
    imagem_anexo_id: idSchema.nullish(),
    link: linkSchema.nullish(),
    ordem: z.number().int().min(0).max(9999).default(0),
    inicio_em: dataHoraIsoSchema.nullish(),
    fim_em: dataHoraIsoSchema.nullish(),
    exibir_no_login: z.boolean().default(false),
    ativo: z.boolean().default(true),
  })
  .strict()
  .refine((v) => !v.inicio_em || !v.fim_em || new Date(v.fim_em) > new Date(v.inicio_em), {
    message: 'O fim deve ser posterior ao início',
    path: ['fim_em'],
  });
export type SalvarBannerEntrada = z.infer<typeof salvarBannerEntradaSchema>;

export const listarBannersQuerySchema = listagemBase.extend({
  busca: z.string().trim().min(1).max(150).optional(),
  categoria_id: idSchema.optional(),
});
export type ListarBannersQuery = z.infer<typeof listarBannersQuerySchema>;

export const bannersLoginQuerySchema = z.object({ empresa: z.string().trim().regex(/^[a-z0-9-]{2,63}$/) });
