import { z } from 'zod';
import { dataHoraIsoSchema, idSchema, paginacaoEntradaSchema, telefoneSchema } from './comum.js';
import { EscopoConcessaoFicha, Escolaridade, GrupoSanguineo, TipoEtiqueta, TipoItemCurriculo, valoresEnum } from './enums.js';

/** Data civil sem hora (AAAA-MM-DD). */
const dataSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');
const textoOpcional = (max: number) => z.string().trim().max(max).nullish();

/** Referência `{id, nome}` usada pelos contratos da Wave 06. */
export const referenciaSchema = z.object({ id: idSchema, nome: z.string() });
export type ReferenciaDto = z.infer<typeof referenciaSchema>;
const pessoaSchema = referenciaSchema;

// ---------------------------------------------------------------------------
// Dados pessoais e de contato (RF-PER-02/03, RN-PER-01/03)
// ---------------------------------------------------------------------------

/**
 * RN-PER-03: campos sensíveis opcionais exibem a finalidade da coleta.
 * A chave é o nome do campo em `dados_pessoais`.
 */
export const FINALIDADE_CAMPOS_SENSIVEIS = {
  genero: 'Adequar comunicações e ações de diversidade; preenchimento opcional.',
  etnia: 'Indicadores agregados de diversidade e inclusão; preenchimento opcional.',
  estado_civil: 'Benefícios e campanhas voltadas à família; preenchimento opcional.',
  filhos: 'Benefícios e eventos voltados à família; preenchimento opcional.',
} as const;
export type CampoSensivelPerfil = keyof typeof FINALIDADE_CAMPOS_SENSIVEIS;

export const dadosPessoaisSchema = z.object({
  apelido: textoOpcional(60),
  sobre: textoOpcional(2000),
  linkedin_url: z.string().trim().url().max(255).nullish(),
  cidade: textoOpcional(100),
  uf: z.string().trim().length(2).toUpperCase().nullish(),
  naturalidade: textoOpcional(100),
  genero: textoOpcional(40),
  etnia: textoOpcional(40),
  estado_civil: textoOpcional(40),
  filhos: z.number().int().min(0).max(30).nullish(),
  tamanho_camiseta: textoOpcional(10),
});
export type DadosPessoaisDto = z.infer<typeof dadosPessoaisSchema>;

export const contatoPerfilSchema = z.object({
  telefone_pessoal: telefoneSchema.nullish(),
  celular_corporativo: telefoneSchema.nullish(),
  email_pessoal: z.string().trim().toLowerCase().email().max(254).nullish(),
});
export type ContatoPerfilDto = z.infer<typeof contatoPerfilSchema>;

/**
 * Edição pelo próprio colaborador. `strict`: nome, e-mail, unidade, departamento,
 * cargo e admissão são exclusivos do RH/integração (RN-PER-01) → 400.
 */
export const atualizarPerfilColaboradorEntradaSchema = z
  .object({
    dados_pessoais: dadosPessoaisSchema.strict().optional(),
    contato: contatoPerfilSchema.strict().optional(),
  })
  .strict();
export type AtualizarPerfilColaboradorEntrada = z.infer<typeof atualizarPerfilColaboradorEntradaSchema>;

export const privacidadePerfilSchema = z.object({
  exibir_aniversario: z.boolean(),
  exibir_tempo_casa: z.boolean(),
  exibir_telefone: z.boolean(),
  exibir_email: z.boolean(),
  exibir_curriculo: z.boolean(),
});
export type PrivacidadePerfilDto = z.infer<typeof privacidadePerfilSchema>;

// ---------------------------------------------------------------------------
// Etiquetas (RF-PER-04/05)
// ---------------------------------------------------------------------------

const nomeEtiqueta = z.string().trim().min(2).max(60);

export const salvarEtiquetasEntradaSchema = z.object({
  tipo: z.enum(valoresEnum(TipoEtiqueta)),
  nomes: z.array(nomeEtiqueta).max(30),
});
export type SalvarEtiquetasEntrada = z.infer<typeof salvarEtiquetasEntradaSchema>;

export const sugestoesEtiquetaQuerySchema = z.object({
  tipo: z.enum(valoresEnum(TipoEtiqueta)),
  termo: z.string().trim().max(60).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(10),
});
export type SugestoesEtiquetaQuery = z.infer<typeof sugestoesEtiquetaQuerySchema>;

export const sugestaoEtiquetaSchema = z.object({ nome: z.string(), total: z.number().int().min(0) });
export type SugestaoEtiquetaDto = z.infer<typeof sugestaoEtiquetaSchema>;

// ---------------------------------------------------------------------------
// Currículo (RF-PER-10/11)
// ---------------------------------------------------------------------------

const formacaoSchema = z.object({
  tipo: z.literal(TipoItemCurriculo.FORMACAO),
  escolaridade: z.enum(valoresEnum(Escolaridade)),
  curso: z.string().trim().min(2).max(150),
  instituicao: z.string().trim().min(2).max(150),
  ano_conclusao: z.number().int().min(1950).max(2100).nullish(),
  em_andamento: z.boolean().default(false),
  localidade: textoOpcional(100),
});
const experienciaSchema = z.object({
  tipo: z.literal(TipoItemCurriculo.EXPERIENCIA),
  empresa: z.string().trim().min(2).max(150),
  cargo: z.string().trim().min(2).max(150),
  admissao: dataSchema,
  saida: dataSchema.nullish(),
  descricao: textoOpcional(2000),
});
const cursoSchema = z.object({
  tipo: z.literal(TipoItemCurriculo.CURSO_PALESTRA),
  nome: z.string().trim().min(2).max(150),
  data: dataSchema,
  instituicao: textoOpcional(150),
  carga_horaria: z.number().int().min(1).max(10000).nullish(),
  /** Anexo PDF/imagem enviado previamente via /comum/anexos. */
  certificado_anexo_id: idSchema.nullish(),
});
const projetoSchema = z.object({
  tipo: z.literal(TipoItemCurriculo.PROJETO),
  nome: z.string().trim().min(2).max(150),
  descricao: textoOpcional(2000),
  inicio: dataSchema.nullish(),
  fim: dataSchema.nullish(),
});
const infoAdicionalSchema = z.object({
  tipo: z.literal(TipoItemCurriculo.INFO_ADICIONAL),
  texto: z.string().trim().min(2).max(2000),
});

/** Regras de campo (RF-PER-10): conclusão ou "em andamento"; saída/fim posteriores ao início. */
export const dadosItemCurriculoSchema = z
  .discriminatedUnion('tipo', [formacaoSchema, experienciaSchema, cursoSchema, projetoSchema, infoAdicionalSchema])
  .superRefine((item, ctx) => {
    if (item.tipo === TipoItemCurriculo.FORMACAO && !item.em_andamento && (item.ano_conclusao ?? null) === null)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ano_conclusao'], message: 'Informe o ano de conclusão ou marque "em andamento"' });
    if (item.tipo === TipoItemCurriculo.FORMACAO && item.em_andamento && (item.ano_conclusao ?? null) !== null)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ano_conclusao'], message: 'Formação em andamento não tem ano de conclusão' });
    if (item.tipo === TipoItemCurriculo.EXPERIENCIA && item.saida && item.saida <= item.admissao)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['saida'], message: 'A saída deve ser posterior à admissão' });
    if (item.tipo === TipoItemCurriculo.PROJETO && item.inicio && item.fim && item.fim <= item.inicio)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['fim'], message: 'O fim deve ser posterior ao início' });
  });
export type DadosItemCurriculo = z.infer<typeof dadosItemCurriculoSchema>;

export const salvarItemCurriculoEntradaSchema = z.object({
  ordem: z.number().int().min(0).max(999).default(0),
  dados: dadosItemCurriculoSchema,
});
export type SalvarItemCurriculoEntrada = z.infer<typeof salvarItemCurriculoEntradaSchema>;

export const itemCurriculoSchema = z.object({
  id: idSchema,
  tipo: z.enum(valoresEnum(TipoItemCurriculo)),
  ordem: z.number().int(),
  dados: dadosItemCurriculoSchema,
  atualizado_em: dataHoraIsoSchema,
});
export type ItemCurriculoDto = z.infer<typeof itemCurriculoSchema>;

// ---------------------------------------------------------------------------
// Perfil (RF-PER-01/15/17)
// ---------------------------------------------------------------------------

/** Aniversário sem ano (RN-ANI-01): o ano de nascimento nunca é serializado. */
export const diaMesSchema = z.object({ dia: z.number().int().min(1).max(31), mes: z.number().int().min(1).max(12) });
export type DiaMesDto = z.infer<typeof diaMesSchema>;

export const perfilColaboradorSchema = z.object({
  id: idSchema,
  nome: z.string(),
  apelido: z.string().nullable(),
  cargo: pessoaSchema.nullable(),
  departamento: pessoaSchema.nullable(),
  unidade: pessoaSchema.nullable(),
  superior: pessoaSchema.nullable(),
  /** `null` quando ocultado pela privacidade (RF-PER-15). */
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  ramal: z.string().nullable(),
  aniversario: diaMesSchema.nullable(),
  tempo_casa_anos: z.number().int().min(0).nullable(),
  sobre: z.string().nullable(),
  linkedin_url: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  habilidades: z.array(z.string()),
  interesses: z.array(z.string()),
  curriculo: z.array(itemCurriculoSchema).nullable(),
  proprio: z.boolean(),
});
export type PerfilColaboradorDto = z.infer<typeof perfilColaboradorSchema>;

export const completudePerfilSchema = z.object({
  percentual: z.number().int().min(0).max(100),
  faltando: z.array(z.string()),
});
export type CompletudePerfilDto = z.infer<typeof completudePerfilSchema>;

export const campoSensivelSchema = z.object({ campo: z.string(), finalidade: z.string() });

export const perfilProprioSchema = perfilColaboradorSchema.extend({
  dados_pessoais: dadosPessoaisSchema,
  contato: contatoPerfilSchema,
  privacidade: privacidadePerfilSchema,
  completude: completudePerfilSchema,
  campos_sensiveis: z.array(campoSensivelSchema),
});
export type PerfilProprioDto = z.infer<typeof perfilProprioSchema>;

export const solicitarRemocaoPerfilEntradaSchema = z.object({ descricao: z.string().trim().max(2000).nullish() });
export type SolicitarRemocaoPerfilEntrada = z.infer<typeof solicitarRemocaoPerfilEntradaSchema>;

// ---------------------------------------------------------------------------
// Organograma (RF-PER-07..09, RN-PER-04) — o PDF é gerado no frontend.
// ---------------------------------------------------------------------------

export const noOrganogramaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  cargo: z.string().nullable(),
  departamento: z.string().nullable(),
  subordinados_total: z.number().int().min(0),
});
export type NoOrganogramaDto = z.infer<typeof noOrganogramaSchema>;

export const organogramaSchema = z.object({
  superior: noOrganogramaSchema.nullable(),
  pessoa: noOrganogramaSchema,
  subordinados: z.array(noOrganogramaSchema),
  /** RF-PER-09: alerta quando a pessoa não tem superior cadastrado. */
  alerta_sem_superior: z.boolean(),
});
export type OrganogramaDto = z.infer<typeof organogramaSchema>;

export const buscaOrganogramaQuerySchema = z.object({
  termo: z.string().trim().min(2).max(150),
  limite: z.coerce.number().int().min(1).max(50).default(20),
});
export type BuscaOrganogramaQuery = z.infer<typeof buscaOrganogramaQuerySchema>;

// ---------------------------------------------------------------------------
// RH: busca por competências e campanha de atualização (RF-PER-12)
// ---------------------------------------------------------------------------

export const buscarTalentosQuerySchema = paginacaoEntradaSchema
  .extend({
    habilidade: z.string().trim().min(2).max(60).optional(),
    formacao: z.string().trim().min(2).max(150).optional(),
    experiencia: z.string().trim().min(2).max(150).optional(),
  })
  .refine((q) => q.habilidade !== undefined || q.formacao !== undefined || q.experiencia !== undefined, {
    message: 'Informe ao menos um critério de busca',
  });
export type BuscarTalentosQuery = z.infer<typeof buscarTalentosQuerySchema>;

export const talentoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  cargo: z.string().nullable(),
  departamento: z.string().nullable(),
  habilidades: z.array(z.string()),
});
export type TalentoDto = z.infer<typeof talentoSchema>;

export const campanhaAtualizacaoEntradaSchema = z.object({
  mensagem: z.string().trim().min(5).max(500),
  departamento_ids: z.array(idSchema).max(100).default([]),
});
export type CampanhaAtualizacaoEntrada = z.infer<typeof campanhaAtualizacaoEntradaSchema>;

export const campanhaAtualizacaoSchema = z.object({ notificados: z.number().int().min(0) });

// ---------------------------------------------------------------------------
// Ficha médica e contatos de emergência (RN-PER-02, decisão 13.7, RNF-SEG-05)
// ---------------------------------------------------------------------------

export const contatoEmergenciaSchema = z.object({
  nome: z.string().trim().min(2).max(150),
  telefone: telefoneSchema,
});
export type ContatoEmergenciaDto = z.infer<typeof contatoEmergenciaSchema>;

export const salvarFichaMedicaEntradaSchema = z.object({
  peso_kg: z.number().min(1).max(500).nullish(),
  altura_cm: z.number().int().min(30).max(260).nullish(),
  grupo_sanguineo: z.enum(valoresEnum(GrupoSanguineo)).nullish(),
  contatos: z.array(contatoEmergenciaSchema).max(2).default([]),
});
export type SalvarFichaMedicaEntrada = z.infer<typeof salvarFichaMedicaEntradaSchema>;

export const fichaMedicaSchema = z.object({
  titular_id: idSchema,
  /** Escopo pelo qual o leitor acessa; `null` quando é o próprio titular. */
  escopo: z.enum(valoresEnum(EscopoConcessaoFicha)).nullable(),
  peso_kg: z.number().nullable(),
  altura_cm: z.number().int().nullable(),
  grupo_sanguineo: z.enum(valoresEnum(GrupoSanguineo)).nullable(),
  contatos: z.array(contatoEmergenciaSchema),
  atualizado_em: dataHoraIsoSchema.nullable(),
});
export type FichaMedicaDto = z.infer<typeof fichaMedicaSchema>;

export const criarConcessaoFichaEntradaSchema = z.object({
  autorizado_id: idSchema,
  escopo: z.enum(valoresEnum(EscopoConcessaoFicha)),
  expira_em: dataHoraIsoSchema.nullish(),
});
export type CriarConcessaoFichaEntrada = z.infer<typeof criarConcessaoFichaEntradaSchema>;

export const concessaoFichaSchema = z.object({
  id: idSchema,
  autorizado: pessoaSchema,
  escopo: z.enum(valoresEnum(EscopoConcessaoFicha)),
  concedido_em: dataHoraIsoSchema,
  expira_em: dataHoraIsoSchema.nullable(),
  revogado_em: dataHoraIsoSchema.nullable(),
  vigente: z.boolean(),
});
export type ConcessaoFichaDto = z.infer<typeof concessaoFichaSchema>;
