import { createHash } from 'node:crypto';
import type { Id, RegistroSorteio } from '@master-intra/contratos';

export const ALGORITMO_SORTEIO = 'crypto.randomInt/sem-reposicao-v1';

/** Hash da lista congelada: permite conferir depois que ela não mudou (RN-EVE-01). */
export const hashInscritos = (ids: readonly Id[]): string => createHash('sha256').update(JSON.stringify(ids)).digest('hex');

/**
 * Sorteio sem reposição, um prêmio por pessoa (RN-EVE-02). Cada passo registra quantos
 * candidatos havia e o índice sorteado: com a lista congelada, a apuração é reproduzível.
 * Sem candidatos, a unidade fica não entregue (RN-EVE-03).
 */
export function sortear(inscritos: readonly Id[], premios: readonly { id: Id; quantidade: number }[], aleatorio: (limite: number) => number): RegistroSorteio {
  const candidatos = [...inscritos];
  const registro: RegistroSorteio = [];
  for (const premio of premios) {
    for (let unidade = 1; unidade <= premio.quantidade; unidade += 1) {
      const total = candidatos.length;
      const indice = total === 0 ? null : aleatorio(total);
      const usuarioId = indice === null ? null : (candidatos.splice(indice, 1)[0] ?? null);
      registro.push({ passo: registro.length + 1, premio_id: premio.id, unidade_premio: unidade, candidatos: total, indice, usuario_id: usuarioId });
    }
  }
  return registro;
}
