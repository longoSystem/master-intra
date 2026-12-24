import type { EnqueteDetalheDto, ResultadoEnqueteDto, SalvarEnqueteEntrada, SituacaoEnquete, TipoEnquete } from '@master-intra/contratos';
import type { TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import { ptBR } from '@/i18n/pt-BR';

/** RN-ENQ-03: mínimo de votos para exibir resultado segmentado em enquete anônima. */
export const MINIMO_VOTOS_SEGMENTADO = 5;

export const TOM_SITUACAO: Record<SituacaoEnquete, TomStatus> = { AGENDADA: 'info', ABERTA: 'sucesso', FECHADA: 'neutro' };

/** RN-ENQ-03: segmentado só quando a API envia e, se anônima, com pelo menos 5 participantes. */
export function podeExibirSegmentado(anonima: boolean, resultado: Pick<ResultadoEnqueteDto, 'segmentado' | 'total_participantes'>): boolean {
  if (!resultado.segmentado) return false;
  return !anonima || resultado.total_participantes >= MINIMO_VOTOS_SEGMENTADO;
}

/** RN-ENQ-02/04: após o primeiro voto, anonimato, perguntas e respostas ficam travados. */
export function estruturaBloqueada(detalhe: Pick<EnqueteDetalheDto, 'possui_votos'> | null): boolean {
  return detalhe?.possui_votos ?? false;
}

export interface OpcaoFormulario {
  texto: string;
  correta: boolean;
}
export interface PerguntaFormulario {
  texto: string;
  opcoes: OpcaoFormulario[];
}
export interface FormularioEnquete {
  titulo: string;
  descricao: string;
  tipo: TipoEnquete;
  anonima: boolean;
  multiplaEscolha: boolean;
  inicioEm: string | null;
  fimEm: string | null;
  resultadoVisivel: boolean;
  perguntas: PerguntaFormulario[];
}

export type ErrosEnquete = Partial<Record<'titulo' | 'fim' | 'perguntas', string>> & { porPergunta?: Record<number, string> };

export function novaPergunta(): PerguntaFormulario {
  return { texto: '', opcoes: [{ texto: '', correta: false }, { texto: '', correta: false }] };
}

/** Espelha o superRefine do contrato com mensagens da tela (validação antes do envio). */
export function validarEnquete(f: FormularioEnquete): ErrosEnquete {
  const e = ptBR.enquetes.formulario.erros;
  const erros: ErrosEnquete = {};
  if (f.titulo.trim().length < 3) erros.titulo = e.titulo;
  if (f.inicioEm && f.fimEm && new Date(f.fimEm).getTime() <= new Date(f.inicioEm).getTime()) erros.fim = e.fim;
  if (!f.inicioEm && f.fimEm && new Date(f.fimEm).getTime() <= Date.now()) erros.fim = e.fim;
  if (f.tipo === 'ENQUETE' && f.perguntas.length !== 1) erros.perguntas = e.enqueteUmaPergunta;
  const porPergunta: Record<number, string> = {};
  f.perguntas.forEach((p, i) => {
    if (p.texto.trim().length < 3) porPergunta[i] = e.pergunta;
    else if (p.opcoes.filter((o) => o.texto.trim().length > 0).length < 2) porPergunta[i] = e.opcoes;
    else if (f.tipo === 'QUIZ' && !p.opcoes.some((o) => o.correta && o.texto.trim().length > 0)) porPergunta[i] = e.correta;
  });
  if (Object.keys(porPergunta).length > 0) erros.porPergunta = porPergunta;
  return erros;
}

/** Monta o DTO limpo: quiz nunca é anônimo e "correta" só vale para quiz. */
export function paraEntrada(f: FormularioEnquete, regra: SalvarEnqueteEntrada['regra']): SalvarEnqueteEntrada {
  const quiz = f.tipo === 'QUIZ';
  return {
    titulo: f.titulo.trim(),
    descricao: f.descricao.trim() || null,
    tipo: f.tipo,
    anonima: quiz ? false : f.anonima,
    multipla_escolha: f.multiplaEscolha,
    inicio_em: f.inicioEm,
    fim_em: f.fimEm,
    resultado_visivel: f.resultadoVisivel,
    regra,
    perguntas: f.perguntas.map((p) => ({
      texto: p.texto.trim(),
      opcoes: p.opcoes.filter((o) => o.texto.trim().length > 0).map((o) => ({ texto: o.texto.trim(), correta: quiz && o.correta })),
    })),
  };
}

/** Uma escolha por pergunta (ou várias quando múltipla escolha). */
export function selecaoCompleta(perguntaIds: readonly number[], selecao: Readonly<Record<number, readonly number[]>>): boolean {
  return perguntaIds.every((id) => (selecao[id]?.length ?? 0) > 0);
}
