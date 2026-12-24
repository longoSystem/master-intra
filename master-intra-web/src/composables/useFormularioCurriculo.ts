import { computed, ref } from 'vue';
import { dadosItemCurriculoSchema, type DadosItemCurriculo, type TipoItemCurriculo } from '@master-intra/contratos';

/** Rascunho editável: textos como string (vazio = não informado), números/datas opcionais. */
export interface RascunhoCurriculo {
  tipo: TipoItemCurriculo;
  ordem: number | null;
  escolaridade: string | null;
  curso: string;
  instituicao: string;
  ano_conclusao: number | null;
  em_andamento: boolean;
  localidade: string;
  empresa: string;
  cargo: string;
  admissao: string | null;
  saida: string | null;
  descricao: string;
  nome: string;
  data: string | null;
  carga_horaria: number | null;
  certificado_anexo_id: number | null;
  inicio: string | null;
  fim: string | null;
  texto: string;
}

export function rascunhoVazio(tipo: TipoItemCurriculo, ordem = 0): RascunhoCurriculo {
  return {
    tipo,
    ordem,
    escolaridade: null,
    curso: '',
    instituicao: '',
    ano_conclusao: null,
    em_andamento: false,
    localidade: '',
    empresa: '',
    cargo: '',
    admissao: null,
    saida: null,
    descricao: '',
    nome: '',
    data: null,
    carga_horaria: null,
    certificado_anexo_id: null,
    inicio: null,
    fim: null,
    texto: '',
  };
}

/** Carrega um item salvo no rascunho do formulário. */
export function rascunhoDeItem(dados: DadosItemCurriculo, ordem: number): RascunhoCurriculo {
  const r = rascunhoVazio(dados.tipo, ordem);
  switch (dados.tipo) {
    case 'FORMACAO':
      return { ...r, escolaridade: dados.escolaridade, curso: dados.curso, instituicao: dados.instituicao, ano_conclusao: dados.ano_conclusao ?? null, em_andamento: dados.em_andamento, localidade: dados.localidade ?? '' };
    case 'EXPERIENCIA':
      return { ...r, empresa: dados.empresa, cargo: dados.cargo, admissao: dados.admissao, saida: dados.saida ?? null, descricao: dados.descricao ?? '' };
    case 'CURSO_PALESTRA':
      return { ...r, nome: dados.nome, data: dados.data, instituicao: dados.instituicao ?? '', carga_horaria: dados.carga_horaria ?? null, certificado_anexo_id: dados.certificado_anexo_id ?? null };
    case 'PROJETO':
      return { ...r, nome: dados.nome, descricao: dados.descricao ?? '', inicio: dados.inicio ?? null, fim: dados.fim ?? null };
    case 'INFO_ADICIONAL':
      return { ...r, texto: dados.texto };
  }
}

const vazioParaNulo = (valor: string): string | null => (valor.trim() === '' ? null : valor.trim());

/** Monta o objeto bruto (ainda não validado) que o contrato espera para o tipo. */
export function montarDados(r: RascunhoCurriculo): Record<string, unknown> {
  switch (r.tipo) {
    case 'FORMACAO':
      return { tipo: r.tipo, escolaridade: r.escolaridade, curso: r.curso.trim(), instituicao: r.instituicao.trim(), ano_conclusao: r.em_andamento ? null : r.ano_conclusao, em_andamento: r.em_andamento, localidade: vazioParaNulo(r.localidade) };
    case 'EXPERIENCIA':
      return { tipo: r.tipo, empresa: r.empresa.trim(), cargo: r.cargo.trim(), admissao: r.admissao, saida: r.saida, descricao: vazioParaNulo(r.descricao) };
    case 'CURSO_PALESTRA':
      return { tipo: r.tipo, nome: r.nome.trim(), data: r.data, instituicao: vazioParaNulo(r.instituicao), carga_horaria: r.carga_horaria, certificado_anexo_id: r.certificado_anexo_id };
    case 'PROJETO':
      return { tipo: r.tipo, nome: r.nome.trim(), descricao: vazioParaNulo(r.descricao), inicio: r.inicio, fim: r.fim };
    case 'INFO_ADICIONAL':
      return { tipo: r.tipo, texto: r.texto.trim() };
  }
}

export type ResultadoValidacao = { ok: true; dados: DadosItemCurriculo } | { ok: false; erros: Record<string, string> };

/** Valida com o mesmo schema da API (RF-PER-10) e devolve o primeiro erro por campo. */
export function validarRascunho(r: RascunhoCurriculo, mensagemObrigatorio: string): ResultadoValidacao {
  const resultado = dadosItemCurriculoSchema.safeParse(montarDados(r));
  if (resultado.success) return { ok: true, dados: resultado.data };
  const erros: Record<string, string> = {};
  for (const issue of resultado.error.issues) {
    const campo = String(issue.path[0] ?? 'geral');
    if (erros[campo]) continue;
    const ausente = issue.code === 'invalid_type' || (issue.code === 'too_small' && issue.minimum === 2) || issue.code === 'invalid_enum_value';
    erros[campo] = ausente ? mensagemObrigatorio : issue.message;
  }
  return { ok: false, erros };
}

/** Estado do modal de item de currículo. */
export function useFormularioCurriculo(mensagemObrigatorio: string) {
  const rascunho = ref<RascunhoCurriculo>(rascunhoVazio('FORMACAO'));
  const erros = ref<Record<string, string>>({});
  const temErros = computed(() => Object.keys(erros.value).length > 0);

  function iniciar(novo: RascunhoCurriculo): void {
    rascunho.value = novo;
    erros.value = {};
  }

  function validar(): DadosItemCurriculo | null {
    const resultado = validarRascunho(rascunho.value, mensagemObrigatorio);
    if (resultado.ok) {
      erros.value = {};
      return resultado.dados;
    }
    erros.value = resultado.erros;
    return null;
  }

  return { rascunho, erros, temErros, iniciar, validar };
}
