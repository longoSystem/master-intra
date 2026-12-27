import { describe, expect, it } from 'vitest';
import type { AulaRegistro, ModuloCursoRegistro, QuestaoRegistro } from './ports.js';
import { calcularNota, calcularProgresso, conteudoCompleto, iniciais, respostasValidas } from './regras.js';

const aula = (id: number, obrigatoria = true): AulaRegistro => ({ id, titulo: `Aula ${id}`, tipo: 'TEXTO', corpoHtml: '<p>x</p>', url: null, arquivo: null, duracaoSegundos: null, obrigatoria });
const grade = (...aulas: AulaRegistro[]): ModuloCursoRegistro[] => [{ id: 1, titulo: 'M', descricao: null, aulas }];
const feitas = (...ids: number[]) => ids.map((aulaId) => ({ aulaId, tempoSegundos: 0, concluidaEm: new Date(0) }));

describe('Regras de capacitação', () => {
  it('RN-CAP-01: progresso conta as aulas obrigatórias e nunca arredonda para 100', () => {
    const curso = grade(aula(1), aula(2), aula(3), aula(4, false));
    expect(calcularProgresso(curso, feitas(1, 2))).toBe(66);
    expect(conteudoCompleto(curso, feitas(1, 2, 4))).toBe(false);
    expect(conteudoCompleto(curso, feitas(1, 2, 3))).toBe(true);
    expect(calcularProgresso(grade(aula(1, false), aula(2, false)), feitas(1))).toBe(50);
    expect(conteudoCompleto(curso, [{ aulaId: 1, tempoSegundos: 999, concluidaEm: null }, ...feitas(2, 3)])).toBe(false);
  });

  it('RF-CAP-11: nota ponderada; múltipla escolha só pontua com todas as certas', () => {
    const questoes: QuestaoRegistro[] = [
      { id: 1, enunciado: 'A', tipo: 'UNICA_ESCOLHA', peso: 1, opcoes: [{ id: 11, texto: 's', correta: true }, { id: 12, texto: 'n', correta: false }] },
      { id: 2, enunciado: 'B', tipo: 'MULTIPLA_ESCOLHA', peso: 2, opcoes: [{ id: 21, texto: 'x', correta: true }, { id: 22, texto: 'y', correta: true }, { id: 23, texto: 'z', correta: false }] },
    ];
    expect(calcularNota(questoes, [{ questao_id: 1, opcoes: [11] }, { questao_id: 2, opcoes: [21] }])).toBe(33.33);
    expect(calcularNota(questoes, [{ questao_id: 1, opcoes: [11] }, { questao_id: 2, opcoes: [21, 22] }])).toBe(100);
    expect(calcularNota(questoes, [])).toBe(0);
    expect(respostasValidas(questoes, [{ questao_id: 1, opcoes: [21] }])).toBe(false);
    expect(respostasValidas(questoes, [{ questao_id: 1, opcoes: [11] }, { questao_id: 1, opcoes: [12] }])).toBe(false);
  });

  it('RF-CAP-08: a verificação pública usa só as iniciais', () => {
    expect(iniciais('ana  Maria Silva')).toBe('A. M. S.');
  });
});
