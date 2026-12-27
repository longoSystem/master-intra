import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashInscritos, sortear } from './sortear.js';

describe('sortear (RN-EVE-01..03)', () => {
  it('contempla cada pessoa no máximo uma vez, mesmo com vários prêmios', () => {
    const inscritos = Array.from({ length: 30 }, (_, i) => i + 1);
    for (let rodada = 0; rodada < 50; rodada += 1) {
      const ganhadores = sortear(inscritos, [{ id: 1, quantidade: 10 }, { id: 2, quantidade: 15 }], (n) => randomInt(n)).map((p) => p.usuario_id);
      expect(ganhadores).toHaveLength(25);
      expect(new Set(ganhadores).size).toBe(25);
      expect(ganhadores.every((g) => g !== null && inscritos.includes(g))).toBe(true);
    }
  });

  it('com menos inscritos que prêmios, contempla todos e deixa o restante não entregue', () => {
    const registro = sortear([7, 9], [{ id: 1, quantidade: 1 }, { id: 2, quantidade: 3 }], (n) => randomInt(n));
    expect(registro.slice(0, 2).map((p) => p.usuario_id).sort()).toEqual([7, 9]);
    expect(registro.slice(2)).toEqual([
      { passo: 3, premio_id: 2, unidade_premio: 2, candidatos: 0, indice: null, usuario_id: null },
      { passo: 4, premio_id: 2, unidade_premio: 3, candidatos: 0, indice: null, usuario_id: null },
    ]);
  });

  it('o registro reproduz a apuração a partir da lista congelada', () => {
    const inscritos = [3, 5, 8, 13];
    const registro = sortear(inscritos, [{ id: 1, quantidade: 3 }], (n) => randomInt(n));
    const indices = registro.map((p) => p.indice ?? -1);
    expect(sortear(inscritos, [{ id: 1, quantidade: 3 }], () => indices.shift() ?? 0)).toEqual(registro);
    expect(hashInscritos(inscritos)).not.toBe(hashInscritos([3, 5, 8]));
  });
});
