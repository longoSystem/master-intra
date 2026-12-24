import { Prisma } from '@prisma/client';
import type { PerfilVisibilidade } from './servicoVisibilidade.js';

/**
 * Tradução SQL (Prisma.Sql) da MESMA regra de `ServicoVisibilidade.visivel` (RN-GER-02),
 * reutilizada por listagens, busca, contadores e feed. `alias` é o alias da tabela `conteudos`.
 *
 * Visível quando:
 *  1. o usuário é o autor; OU
 *  2. PUBLICO sem critérios; OU
 *  3. existem critérios E nenhum TIPO de critério fica sem valor atendido
 *     (E entre tipos, OU entre valores do mesmo tipo).
 */
export function filtroSqlVisibilidadeConteudo(perfil: PerfilVisibilidade, alias: string): Prisma.Sql {
  if (!/^[a-z][a-z0-9_]*$/.test(alias)) throw new Error('Alias SQL inválido');
  const c = Prisma.raw(alias);
  const segmentos = [...perfil.segmentoIds];
  const regrasDoConteudo = Prisma.sql`FROM regras_visibilidade r
    WHERE r.empresa_id = ${c}.empresa_id AND r.recurso_tipo = ${c}.tipo AND r.recurso_id = ${c}.id`;
  const atende = Prisma.sql`(
       (r.criterio = 'UNIDADE' AND r.valor_id = ${perfil.unidadeId})
    OR (r.criterio = 'DEPARTAMENTO' AND r.valor_id = ${perfil.departamentoId})
    OR (r.criterio = 'CARGO' AND r.valor_id = ${perfil.cargoId})
    OR (r.criterio = 'SEGMENTO' AND r.valor_id = ANY(${segmentos}::int[])))`;
  return Prisma.sql`(
    ${c}.autor_id = ${perfil.usuarioId}
    OR (${c}.visibilidade = 'PUBLICO' AND NOT EXISTS (SELECT 1 ${regrasDoConteudo}))
    OR (EXISTS (SELECT 1 ${regrasDoConteudo})
        AND NOT EXISTS (SELECT 1 ${regrasDoConteudo} GROUP BY r.criterio HAVING bool_or(${atende}) IS NOT TRUE))
  )`;
}
