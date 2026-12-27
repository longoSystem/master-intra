/**
 * Contratos HTTP da Fase 2 — Capacitação (CAP).
 * JSON em snake_case; datas ISO 8601 UTC; sem máscaras.
 */
import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, regraVisibilidadeSchema } from './comum.js';
import { valoresEnum, Visibilidade } from './enums.js';
import { FormatoCurso, LocalCurso, SituacaoMatricula, TipoAulaCurso, TipoQuestao, VisibilidadeCurso } from './enumsFase2.js';
import { respostasAvaliacaoSchema } from './definicoesFase2.js';
import { referenciaSchema } from './perfil.js';
import { FormatoExportacao } from './servicosComuns.js';

type ValorDe<T> = T[keyof T];

const semRepeticao = (v: readonly unknown[]): boolean => new Set(v).size === v.length;
const urlHttps = z.url({ protocol: /^https$/ }).max(500);
const idConsulta = z.coerce.number().int().positive();
const segundos = z.number().int().min(1).max(36_000_000);

// ---------------------------------------------------------------------------
// Curso (RF-CAP-04/05/07)
// ---------------------------------------------------------------------------

export const salvarCursoEntradaSchema = z
  .object({
    nome: z.string().trim().min(3).max(200),
    formato: z.enum(valoresEnum(FormatoCurso)),
    area_id: idSchema,
    instrutor_id: idSchema.nullable().optional(),
    inicio_em: dataHoraIsoSchema,
    /** Exigida para emitir certificado. */
    carga_horaria_segundos: segundos.nullable().optional(),
    local: z.enum(valoresEnum(LocalCurso)),
    endereco: z.string().trim().max(300).nullable().optional(),
    link: urlHttps.nullable().optional(),
    descricao_html: z.string().max(50_000).nullable().optional(),
    /** Ausente mantém a capa; `null` remove. */
    capa_anexo_id: idSchema.nullable().optional(),
    visibilidade: z.enum(valoresEnum(VisibilidadeCurso)),
    /** Público do curso PRIVADA. */
    regra: regraVisibilidadeSchema.optional(),
    /** Só em CONVIDADOS. */
    convidados_ids: z.array(idSchema).max(1000).refine(semRepeticao, { error: 'Há itens repetidos' }).default([]),
    certificado_habilitado: z.boolean().default(true),
    certificado_segunda_pagina: z.boolean().default(false),
    certificado_descricao: z.string().trim().max(4000).nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const exigir = (ok: boolean, campo: string, message: string): void => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [campo], message });
    };
    exigir(v.local !== LocalCurso.ONLINE || Boolean(v.link), 'link', 'Informe o link do curso online');
    exigir(v.visibilidade !== VisibilidadeCurso.PRIVADA || (v.regra?.visibilidade === Visibilidade.PRIVADO && v.regra.criterios.length > 0), 'regra', 'Defina o público do curso privado');
    exigir((v.visibilidade === VisibilidadeCurso.CONVIDADOS) === v.convidados_ids.length > 0, 'convidados_ids', 'Informe convidados apenas em cursos por convite');
    exigir(!v.certificado_habilitado || Boolean(v.carga_horaria_segundos), 'carga_horaria_segundos', 'Informe a carga horária para emitir certificado');
    exigir(!v.certificado_segunda_pagina || (v.certificado_habilitado && Boolean(v.certificado_descricao)), 'certificado_descricao', 'Descreva o conteúdo da segunda página do certificado');
  });
export type SalvarCursoEntrada = z.infer<typeof salvarCursoEntradaSchema>;

const conteudoAula = z
  .object({
    /** Mantém a aula (e o progresso) já existente. */
    id: idSchema.optional(),
    titulo: z.string().trim().min(2).max(200),
    tipo: z.enum(valoresEnum(TipoAulaCurso)),
    corpo_html: z.string().max(100_000).nullable().optional(),
    url: urlHttps.nullable().optional(),
    anexo_id: idSchema.nullable().optional(),
    duracao_segundos: segundos.nullable().optional(),
    obrigatoria: z.boolean().default(true),
  })
  .strict()
  .superRefine((v, ctx) => {
    const valido = {
      VIDEO: Boolean(v.url) !== Boolean(v.anexo_id),
      DOCUMENTO: Boolean(v.anexo_id) && !v.url,
      LINK: Boolean(v.url) && !v.anexo_id,
      TEXTO: Boolean(v.corpo_html) && !v.url && !v.anexo_id,
    }[v.tipo];
    if (!valido) ctx.addIssue({ code: 'custom', path: ['tipo'], message: 'O conteúdo não corresponde ao tipo da aula' });
  });
/** Substitui a grade inteira (RF-CAP-09); a ordem é a do envio. */
export const salvarGradeCursoEntradaSchema = z
  .object({
    modulos: z
      .array(
        z
          .object({ id: idSchema.optional(), titulo: z.string().trim().min(2).max(200), descricao: z.string().trim().max(1000).nullable().optional(), aulas: z.array(conteudoAula).max(100) })
          .strict(),
      )
      .max(50),
  })
  .strict()
  .refine((v) => semRepeticao(v.modulos.flatMap((m) => m.id ?? [])) && semRepeticao(v.modulos.flatMap((m) => m.aulas.flatMap((a) => a.id ?? []))), {
    error: 'Há módulos ou aulas repetidos',
    path: ['modulos'],
  });
export type SalvarGradeCursoEntrada = z.infer<typeof salvarGradeCursoEntradaSchema>;

const questaoEntradaSchema = z
  .object({
    enunciado: z.string().trim().min(3).max(2000),
    tipo: z.enum(valoresEnum(TipoQuestao)),
    peso: z.number().int().min(1).max(100).default(1),
    opcoes: z.array(z.object({ texto: z.string().trim().min(1).max(500), correta: z.boolean() }).strict()).min(2).max(10),
  })
  .strict()
  .superRefine((q, ctx) => {
    const corretas = q.opcoes.filter((o) => o.correta).length;
    if (corretas === 0 || (q.tipo !== TipoQuestao.MULTIPLA_ESCOLHA && corretas !== 1)) ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Marque as alternativas corretas' });
    if (q.tipo === TipoQuestao.VERDADEIRO_FALSO && q.opcoes.length !== 2) ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Verdadeiro ou falso tem duas alternativas' });
  });
export const salvarAvaliacaoEntradaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(200),
    nota_minima: z.number().min(0).max(100).multipleOf(0.01),
    /** `null` = sem limite. */
    max_tentativas: z.number().int().min(1).max(100).nullable().default(null),
    questoes: z.array(questaoEntradaSchema).min(1).max(100),
  })
  .strict();
export type SalvarAvaliacaoEntrada = z.infer<typeof salvarAvaliacaoEntradaSchema>;

export const matriculaResumoSchema = z.object({
  situacao: z.enum(valoresEnum(SituacaoMatricula)),
  progresso: z.number().min(0).max(100),
  obrigatoria: z.boolean(),
  prazo_em: dataHoraIsoSchema.nullable(),
  vencida: z.boolean(),
  iniciado_em: dataHoraIsoSchema.nullable(),
  concluido_em: dataHoraIsoSchema.nullable(),
});
export type MatriculaResumoDto = z.infer<typeof matriculaResumoSchema>;

export const cursoResumoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  formato: z.enum(valoresEnum(FormatoCurso)),
  area: referenciaSchema,
  instrutor: referenciaSchema.nullable(),
  inicio_em: dataHoraIsoSchema,
  carga_horaria_segundos: z.number().int().nullable(),
  local: z.enum(valoresEnum(LocalCurso)),
  possui_capa: z.boolean(),
  publicado: z.boolean(),
  matricula: matriculaResumoSchema.nullable(),
});
export type CursoResumoDto = z.infer<typeof cursoResumoSchema>;

const aulaResumoSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  tipo: z.enum(valoresEnum(TipoAulaCurso)),
  duracao_segundos: z.number().int().nullable(),
  obrigatoria: z.boolean(),
  concluida: z.boolean(),
});
export const aulaDetalheSchema = aulaResumoSchema.extend({
  corpo_html: z.string().nullable(),
  url: z.string().nullable(),
  arquivo: z.object({ id: idSchema, nome: z.string(), tipo_mime: z.string(), tamanho_bytes: z.number().int() }).nullable(),
  tempo_segundos: z.number().int().min(0),
});
export type AulaDetalheDto = z.infer<typeof aulaDetalheSchema>;

export const cursoDetalheSchema = cursoResumoSchema.extend({
  descricao_html: z.string().nullable(),
  endereco: z.string().nullable(),
  link: z.string().nullable(),
  visibilidade: z.enum(valoresEnum(VisibilidadeCurso)),
  certificado_habilitado: z.boolean(),
  modulos: z.array(z.object({ id: idSchema, titulo: z.string(), descricao: z.string().nullable(), aulas: z.array(aulaResumoSchema) })),
  /** Onde retomar (RF-CAP-06). */
  proxima_aula_id: idSchema.nullable(),
  avaliacao: z
    .object({ titulo: z.string(), nota_minima: z.number(), max_tentativas: z.number().int().nullable(), tentativas_usadas: z.number().int().min(0), melhor_nota: z.number().nullable(), aprovado: z.boolean() })
    .nullable(),
  certificado_id: idSchema.nullable(),
  pode_gerenciar: z.boolean(),
  /** Só para quem gerencia. */
  gestao: z
    .object({
      regra: regraVisibilidadeSchema,
      convidados: z.array(referenciaSchema),
      certificado_segunda_pagina: z.boolean(),
      certificado_descricao: z.string().nullable(),
      obrigatoriedades: z.array(z.object({ cargo: referenciaSchema.nullable(), departamento: referenciaSchema.nullable(), prazo_dias: z.number().int().min(1) })),
    })
    .nullable(),
});
export type CursoDetalheDto = z.infer<typeof cursoDetalheSchema>;

// ---------------------------------------------------------------------------
// Painel e listagem (RF-CAP-01..03)
// ---------------------------------------------------------------------------

export const GrupoCurso = { PENDENTES: 'PENDENTES', INICIADOS: 'INICIADOS', OBRIGATORIOS: 'OBRIGATORIOS', CONCLUIDOS: 'CONCLUIDOS', RAPIDOS: 'RAPIDOS' } as const;
export type GrupoCurso = ValorDe<typeof GrupoCurso>;
export const listarCursosQuerySchema = paginacaoEntradaSchema.extend({
  /** Ausente = todos. */
  grupo: z.enum(valoresEnum(GrupoCurso)).optional(),
  area_id: idConsulta.optional(),
  formato: z.enum(valoresEnum(FormatoCurso)).optional(),
  busca: z.string().trim().min(1).max(150).optional(),
});
export type ListarCursosQuery = z.infer<typeof listarCursosQuerySchema>;
export const painelCapacitacaoSchema = z.object({
  grupos: z.array(z.object({ grupo: z.enum(valoresEnum(GrupoCurso)), total: z.number().int().min(0), itens: z.array(cursoResumoSchema) })),
});
export type PainelCapacitacaoDto = z.infer<typeof painelCapacitacaoSchema>;

// ---------------------------------------------------------------------------
// Progresso, avaliação e certificado (RF-CAP-06/07/08/11)
// ---------------------------------------------------------------------------

export const registrarProgressoEntradaSchema = z.object({ tempo_segundos: z.number().int().min(0).max(86_400).default(0), concluida: z.boolean().default(false) }).strict();
export type RegistrarProgressoEntrada = z.infer<typeof registrarProgressoEntradaSchema>;

export const avaliacaoParaResponderSchema = z.object({
  titulo: z.string(),
  nota_minima: z.number(),
  /** Sem indicar as alternativas corretas. */
  questoes: z.array(z.object({ id: idSchema, enunciado: z.string(), tipo: z.enum(valoresEnum(TipoQuestao)), peso: z.number().int(), opcoes: z.array(z.object({ id: idSchema, texto: z.string() })) })),
});
export type AvaliacaoParaResponderDto = z.infer<typeof avaliacaoParaResponderSchema>;
export const responderAvaliacaoEntradaSchema = z.object({ respostas: respostasAvaliacaoSchema }).strict();
export type ResponderAvaliacaoEntrada = z.infer<typeof responderAvaliacaoEntradaSchema>;
export const resultadoAvaliacaoSchema = z.object({
  numero: z.number().int().min(1),
  nota: z.number().min(0).max(100),
  aprovado: z.boolean(),
  /** `null` = sem limite. */
  tentativas_restantes: z.number().int().min(0).nullable(),
  matricula: matriculaResumoSchema,
});
export type ResultadoAvaliacaoDto = z.infer<typeof resultadoAvaliacaoSchema>;

export const certificadoSchema = z.object({
  id: idSchema,
  curso: z.string(),
  carga_horaria_segundos: z.number().int().nullable(),
  concluido_em: dataHoraIsoSchema,
  emitido_em: dataHoraIsoSchema,
  codigo_verificacao: z.string(),
});
export type CertificadoDto = z.infer<typeof certificadoSchema>;
export const codigoCertificadoSchema = z.object({ codigo: z.string().min(20).max(64) });
/** Verificação pública: só o mínimo para atestar autenticidade. */
export const verificacaoCertificadoSchema = z
  .object({ curso: z.string(), carga_horaria_segundos: z.number().int().nullable(), concluido_em: dataHoraIsoSchema, emitido_em: dataHoraIsoSchema, titular_iniciais: z.string() })
  .strict();
export type VerificacaoCertificadoDto = z.infer<typeof verificacaoCertificadoSchema>;

// ---------------------------------------------------------------------------
// Trilhas (RF-CAP-10)
// ---------------------------------------------------------------------------

export const salvarTrilhaEntradaSchema = z
  .object({
    titulo: z.string().trim().min(3).max(200),
    descricao: z.string().trim().max(2000).nullable().optional(),
    area_id: idSchema.nullable().optional(),
    /** Exige concluir o curso anterior. */
    sequencial: z.boolean().default(true),
    ativa: z.boolean().default(true),
    cursos_ids: z.array(idSchema).min(1).max(50).refine(semRepeticao, { error: 'Há itens repetidos' }),
  })
  .strict();
export type SalvarTrilhaEntrada = z.infer<typeof salvarTrilhaEntradaSchema>;
export const trilhaSchema = z.object({
  id: idSchema,
  titulo: z.string(),
  descricao: z.string().nullable(),
  area: referenciaSchema.nullable(),
  sequencial: z.boolean(),
  ativa: z.boolean(),
  /** Só os cursos visíveis ao leitor. */
  cursos: z.array(z.object({ id: idSchema, nome: z.string(), concluido: z.boolean(), liberado: z.boolean() })),
  progresso: z.number().min(0).max(100),
});
export type TrilhaDto = z.infer<typeof trilhaSchema>;

// ---------------------------------------------------------------------------
// Obrigatórios e visão da equipe (RF-CAP-12/13)
// ---------------------------------------------------------------------------

export const salvarObrigatoriedadesEntradaSchema = z
  .object({
    regras: z
      .array(
        z
          .object({ cargo_id: idSchema.nullable().optional(), departamento_id: idSchema.nullable().optional(), prazo_dias: z.number().int().min(1).max(3650) })
          .strict()
          .refine((v) => Boolean(v.cargo_id) !== Boolean(v.departamento_id), { error: 'Informe um cargo ou um departamento' }),
      )
      .max(200)
      .refine((v) => semRepeticao(v.map((r) => `${r.cargo_id ?? ''}|${r.departamento_id ?? ''}`)), { error: 'Há regras repetidas' }),
  })
  .strict();
export type SalvarObrigatoriedadesEntrada = z.infer<typeof salvarObrigatoriedadesEntradaSchema>;

const filtroEquipe = z.object({
  curso_id: idConsulta.optional(),
  usuario_id: idConsulta.optional(),
  situacao: z.enum(valoresEnum(SituacaoMatricula)).optional(),
  vencidos: z.stringbool().default(false),
});
export const listarEquipeCapacitacaoQuerySchema = paginacaoEntradaSchema.extend(filtroEquipe.shape);
export type ListarEquipeCapacitacaoQuery = z.infer<typeof listarEquipeCapacitacaoQuerySchema>;
export const exportarEquipeCapacitacaoQuerySchema = filtroEquipe.extend({ formato: z.enum(valoresEnum(FormatoExportacao)).default('xlsx') });
export type ExportarEquipeCapacitacaoQuery = z.infer<typeof exportarEquipeCapacitacaoQuerySchema>;
export const linhaEquipeCapacitacaoSchema = matriculaResumoSchema.extend({ usuario: referenciaSchema, curso: referenciaSchema });
export type LinhaEquipeCapacitacaoDto = z.infer<typeof linhaEquipeCapacitacaoSchema>;
