import {
  OperadorCondicao,
  TipoCampoFormulario,
  valorRespostaSchema,
  type CampoFluxoEntrada,
  type CampoFormularioDto,
  type Condicao,
  type EtapaFluxoEntrada,
  type EtapaFluxoDto,
  type Id,
  type RespostasFormulario,
  type ValorResposta,
} from '@master-intra/contratos';
import { z } from 'zod';
import { ErroValidacao } from '../../compartilhado/erros/index.js';

export type Respostas = Record<string, ValorResposta>;

const { IGUAL, DIFERENTE, MAIOR, MAIOR_IGUAL, MENOR, MENOR_IGUAL, CONTEM } = OperadorCondicao;
const COMPARACAO = [IGUAL, DIFERENTE, MAIOR, MAIOR_IGUAL, MENOR, MENOR_IGUAL];
const OPERADORES: Record<TipoCampoFormulario, readonly OperadorCondicao[]> = {
  TEXTO: [IGUAL, DIFERENTE, CONTEM],
  TEXTO_LONGO: [CONTEM],
  NUMERO: COMPARACAO,
  MOEDA: COMPARACAO,
  DATA: COMPARACAO,
  LISTA: [IGUAL, DIFERENTE],
  MULTIPLA_ESCOLHA: [CONTEM],
  USUARIO: [IGUAL, DIFERENTE],
  ARQUIVO: [],
};
const NUMERICOS: readonly TipoCampoFormulario[] = [TipoCampoFormulario.NUMERO, TipoCampoFormulario.MOEDA, TipoCampoFormulario.USUARIO];
const COM_OPCOES: readonly TipoCampoFormulario[] = [TipoCampoFormulario.LISTA, TipoCampoFormulario.MULTIPLA_ESCOLHA];

/** RF-REQ-16/19. Campo sem resposta (ou oculto) torna a condição falsa, inclusive em DIFERENTE. */
export function avaliarCondicao(c: Condicao, respostas: Respostas): boolean {
  const atual = respostas[c.campo];
  if (atual === undefined) return false;
  if (Array.isArray(atual)) return c.operador === CONTEM && atual.some((v) => v === c.valor);
  if (c.operador === IGUAL) return atual === c.valor;
  if (c.operador === DIFERENTE) return atual !== c.valor;
  if (c.operador === CONTEM) return typeof atual === 'string' && atual.toLowerCase().includes(String(c.valor).toLowerCase());
  // Números, ou datas AAAA-MM-DD, cuja ordem textual é a cronológica.
  if (typeof atual !== typeof c.valor) return false;
  switch (c.operador) {
    case MAIOR:
      return atual > c.valor;
    case MAIOR_IGUAL:
      return atual >= c.valor;
    case MENOR:
      return atual < c.valor;
    case MENOR_IGUAL:
      return atual <= c.valor;
  }
}

function esquemaDoCampo(campo: CampoFormularioDto): z.ZodType<ValorResposta> {
  const opcoes = new Set((campo.opcoes ?? []).map((o) => o.valor));
  const opcao = z.string().refine((v) => opcoes.has(v), { error: 'Opção inválida' });
  switch (campo.tipo) {
    case TipoCampoFormulario.TEXTO:
      return z.string().trim().min(1).max(500);
    case TipoCampoFormulario.TEXTO_LONGO:
      return z.string().trim().min(1).max(10_000);
    case TipoCampoFormulario.NUMERO:
      return z.number();
    case TipoCampoFormulario.MOEDA:
      return z
        .number()
        .min(0)
        .max(999_999_999_999)
        .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-4, { error: 'Use até 2 casas decimais' });
    case TipoCampoFormulario.DATA:
      return z.iso.date();
    case TipoCampoFormulario.LISTA:
      return opcao;
    case TipoCampoFormulario.MULTIPLA_ESCOLHA:
      return z.array(opcao).min(1).refine((v) => new Set(v).size === v.length, { error: 'Há opções repetidas' });
    case TipoCampoFormulario.USUARIO:
      return z.number().int().positive();
    case TipoCampoFormulario.ARQUIVO:
      return z.array(z.number().int().positive()).min(1).max(10);
  }
}

const vazio = (v: ValorResposta | null | undefined): boolean => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * Valida as respostas com o esquema derivado da definição e descarta as de campos ocultos.
 * `parcial` (rascunho) não cobra os obrigatórios.
 */
export function validarRespostas(campos: readonly CampoFormularioDto[], entrada: RespostasFormulario, parcial: boolean): { respostas: Respostas; visiveis: CampoFormularioDto[] } {
  const erros: Record<string, string[]> = {};
  const conhecidas = new Set(campos.map((c) => c.chave));
  for (const chave of Object.keys(entrada)) if (!conhecidas.has(chave)) erros[`respostas.${chave}`] = ['Campo inexistente neste fluxo'];
  const respostas: Respostas = {};
  const visiveis: CampoFormularioDto[] = [];
  // A condição só referencia campos anteriores: uma passada em ordem basta.
  for (const campo of [...campos].sort((a, b) => a.ordem - b.ordem)) {
    if (campo.condicao_exibicao && !avaliarCondicao(campo.condicao_exibicao, respostas)) continue;
    visiveis.push(campo);
    const valor = entrada[campo.chave];
    if (vazio(valor)) {
      if (campo.obrigatorio && !parcial) erros[`respostas.${campo.chave}`] = ['Preenchimento obrigatório'];
      continue;
    }
    const r = esquemaDoCampo(campo).safeParse(valor);
    if (r.success) respostas[campo.chave] = r.data;
    else erros[`respostas.${campo.chave}`] = r.error.issues.map((i) => i.message);
  }
  if (Object.keys(erros).length > 0) throw new ErroValidacao(undefined, erros);
  return { respostas, visiveis };
}

/** Lê um valor gravado (JSONB ou texto decifrado). */
export function lerValor(bruto: unknown): ValorResposta | null {
  const r = valorRespostaSchema.safeParse(bruto);
  return r.success ? r.data : null;
}

/** Próxima etapa após a aprovação; `null` conclui a requisição (RF-REQ-19). */
export function proximaEtapa(etapas: readonly EtapaFluxoDto[], atual: EtapaFluxoDto, respostas: Respostas): EtapaFluxoDto | null {
  const regra = atual.regras_desvio.find((r) => r.condicoes.every((c) => avaliarCondicao(c, respostas)));
  if (regra) return etapas.find((e) => e.chave === regra.etapa_destino) ?? null;
  return etapas.filter((e) => e.ordem > atual.ordem).sort((a, b) => a.ordem - b.ordem)[0] ?? null;
}

function erroCondicao(c: Condicao, campos: ReadonlyMap<string, CampoFluxoEntrada>): string | null {
  const campo = campos.get(c.campo);
  if (!campo) return `O campo "${c.campo}" não existe ou não vem antes`;
  if (!OPERADORES[campo.tipo].includes(c.operador)) return `O operador ${c.operador} não se aplica ao campo "${c.campo}"`;
  if (NUMERICOS.includes(campo.tipo) !== (typeof c.valor === 'number') || typeof c.valor === 'boolean') return `Valor incompatível com o campo "${c.campo}"`;
  if (campo.tipo === TipoCampoFormulario.DATA && !z.iso.date().safeParse(c.valor).success) return `Use AAAA-MM-DD na condição do campo "${c.campo}"`;
  if (COM_OPCOES.includes(campo.tipo) && !campo.opcoes?.some((o) => o.valor === c.valor)) return `Opção inexistente no campo "${c.campo}"`;
  return null;
}

/** Coerência entre campos, condições e desvios. O desvio só avança, o que garante o término do fluxo. */
export function validarDefinicao(campos: readonly CampoFluxoEntrada[], etapas: readonly EtapaFluxoEntrada[]): void {
  const erros: Record<string, string[]> = {};
  const somar = (caminho: string, mensagem: string | null): void => {
    if (mensagem) erros[caminho] = [...(erros[caminho] ?? []), mensagem];
  };
  const anteriores = new Map<string, CampoFluxoEntrada>();
  campos.forEach((c, i) => {
    if (COM_OPCOES.includes(c.tipo) !== (c.opcoes !== null)) somar(`campos.${i}.opcoes`, 'Informe opções somente em lista e múltipla escolha');
    if (c.opcoes && new Set(c.opcoes.map((o) => o.valor)).size !== c.opcoes.length) somar(`campos.${i}.opcoes`, 'Há opções repetidas');
    if (c.condicao_exibicao) somar(`campos.${i}.condicao_exibicao`, erroCondicao(c.condicao_exibicao, anteriores));
    anteriores.set(c.chave, c);
  });
  etapas.forEach((e, i) => {
    const seguintes = new Set(etapas.slice(i + 1).map((x) => x.chave));
    for (const r of e.regras_desvio) {
      if (r.etapa_destino !== null && !seguintes.has(r.etapa_destino)) somar(`etapas.${i}.regras_desvio`, `A etapa "${r.etapa_destino}" não existe ou não vem depois`);
      for (const c of r.condicoes) somar(`etapas.${i}.regras_desvio`, erroCondicao(c, anteriores));
    }
  });
  if (Object.keys(erros).length > 0) throw new ErroValidacao(undefined, erros);
}

export const idsDeArquivos = (campos: readonly CampoFormularioDto[], respostas: Respostas): Id[] =>
  campos.flatMap((c) => {
    const v = c.tipo === TipoCampoFormulario.ARQUIVO ? respostas[c.chave] : undefined;
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
  });
