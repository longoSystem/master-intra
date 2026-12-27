import { SituacaoMatricula, type MatriculaResumoDto, type RespostasAvaliacao } from '@master-intra/contratos';
import type { AulaRegistro, DadosQuestao, MatriculaRegistro, ModuloCursoRegistro, ProgressoAulaRegistro, QuestaoRegistro, TrilhaRegistro } from './ports.js';

/** Aulas que contam para os 100%: as obrigatórias ou, se não houver, todas. */
function aulasExigidas(modulos: readonly ModuloCursoRegistro[]): AulaRegistro[] {
  const aulas = modulos.flatMap((m) => m.aulas);
  const obrigatorias = aulas.filter((a) => a.obrigatoria);
  return obrigatorias.length > 0 ? obrigatorias : aulas;
}

/** Percentual inteiro, sem arredondar para 100; curso sem aulas = 0 até a conclusão. */
export function calcularProgresso(modulos: readonly ModuloCursoRegistro[], progresso: readonly ProgressoAulaRegistro[]): number {
  const exigidas = aulasExigidas(modulos);
  if (exigidas.length === 0) return 0;
  const concluidas = new Set(progresso.filter((p) => p.concluidaEm !== null).map((p) => p.aulaId));
  return Math.floor((exigidas.filter((a) => concluidas.has(a.id)).length * 100) / exigidas.length);
}

/** Todo o conteúdo exigido foi visto (RN-CAP-01); sem aulas, o conteúdo é externo e a conclusão é declarada. */
export const conteudoCompleto = (modulos: readonly ModuloCursoRegistro[], progresso: readonly ProgressoAulaRegistro[]): boolean =>
  aulasExigidas(modulos).length === 0 || calcularProgresso(modulos, progresso) === 100;

/** 0..100 com duas casas; a questão vale o peso inteiro só com todas as alternativas certas. */
export function calcularNota(questoes: readonly QuestaoRegistro[], respostas: RespostasAvaliacao): number {
  const marcadas = new Map(respostas.map((r) => [r.questao_id, new Set(r.opcoes)]));
  let pontos = 0;
  let total = 0;
  for (const q of questoes) {
    total += q.peso;
    const escolha = marcadas.get(q.id);
    if (escolha && q.opcoes.every((o) => o.correta === escolha.has(o.id))) pontos += q.peso;
  }
  return total === 0 ? 0 : Math.floor((pontos * 10_000) / total) / 100;
}

/** Só questões e alternativas da própria avaliação, sem repetir. */
export function respostasValidas(questoes: readonly QuestaoRegistro[], respostas: RespostasAvaliacao): boolean {
  const porId = new Map(questoes.map((q) => [q.id, q]));
  return (
    new Set(respostas.map((r) => r.questao_id)).size === respostas.length &&
    respostas.every((r) => {
      const opcoes = new Set(porId.get(r.questao_id)?.opcoes.map((o) => o.id));
      return porId.has(r.questao_id) && new Set(r.opcoes).size === r.opcoes.length && r.opcoes.every((o) => opcoes.has(o));
    })
  );
}

export const mesmasQuestoes = (atuais: readonly QuestaoRegistro[], novas: readonly DadosQuestao[]): boolean => {
  const comparavel = (qs: readonly DadosQuestao[]): string => JSON.stringify(qs.map((q) => [q.enunciado, q.tipo, q.peso, q.opcoes.map((o) => [o.texto, o.correta])]));
  return comparavel(atuais) === comparavel(novas);
};

/** Primeiro curso visível ainda não concluído antes do alvo, na ordem da trilha (RF-CAP-10). */
export function cursoAnteriorPendente(trilha: TrilhaRegistro, cursoId: number, visiveis: ReadonlySet<number>, concluidos: ReadonlySet<number>): string | null {
  for (const c of trilha.cursos) {
    if (c.cursoId === cursoId) return null;
    if (visiveis.has(c.id) && !concluidos.has(c.cursoId)) return c.nome;
  }
  return null;
}

/** "Ana Maria Silva" → "A. M. S." (verificação pública sem o nome do titular). */
export const iniciais = (nome: string): string =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(' ');

export const matriculaIniciada = (m: MatriculaRegistro | null): m is MatriculaRegistro => m !== null && m.situacao !== SituacaoMatricula.INSCRITO && m.situacao !== SituacaoMatricula.CANCELADO;

export function matriculaDto(m: MatriculaRegistro, agora: Date): MatriculaResumoDto {
  return {
    situacao: m.situacao,
    progresso: m.progresso,
    obrigatoria: m.obrigatoria,
    prazo_em: m.prazoEm?.toISOString() ?? null,
    vencida: m.prazoEm !== null && m.situacao !== SituacaoMatricula.CONCLUIDO && m.situacao !== SituacaoMatricula.CANCELADO && m.prazoEm.getTime() < agora.getTime(),
    iniciado_em: m.iniciadoEm?.toISOString() ?? null,
    concluido_em: m.concluidoEm?.toISOString() ?? null,
  };
}
