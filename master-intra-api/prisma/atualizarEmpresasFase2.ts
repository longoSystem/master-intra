import type { PrismaClient } from '@prisma/client';
import { MODULOS, type Id } from '@master-intra/contratos';
import { definirContextoRls, type ClienteTransacao } from '../src/compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { semearCatalogosFase2 } from '../src/modulos/admin/provisionamento/catalogosFase2.js';

const MODULOS_FASE_2 = Object.values(MODULOS).filter((m) => m.fase === 2).map((m) => m.codigo);
const ACAO_MARCADOR = 'FASE_2_HABILITADA';

export interface ResumoFase2 {
  empresas: number;
  permissoes: number;
  modulos: number;
}

/**
 * Habilita a Fase 2 nas empresas provisionadas antes dela, uma única vez por empresa (o registro
 * de auditoria é o marcador). Assim, o que o administrador retirar ou desativar depois não volta.
 */
export async function atualizarEmpresasFase2(prisma: PrismaClient): Promise<ResumoFase2> {
  const resumo: ResumoFase2 = { empresas: 0, permissoes: 0, modulos: 0 };
  const identificadores = await prisma.empresaIdentificador.findMany({
    select: { empresa_id: true },
    distinct: ['empresa_id'],
    orderBy: { empresa_id: 'asc' },
  });
  for (const { empresa_id: empresaId } of identificadores) {
    const resultado = await prisma.$transaction((tx) => habilitarFase2(tx, empresaId), { timeout: 30_000 });
    if (resultado === null) continue;
    resumo.empresas += 1;
    resumo.permissoes += resultado.permissoes;
    resumo.modulos += resultado.modulos;
  }
  return resumo;
}

async function habilitarFase2(tx: ClienteTransacao, empresaId: Id): Promise<Omit<ResumoFase2, 'empresas'> | null> {
  await definirContextoRls(tx, empresaId);
  if ((await tx.logAuditoria.count({ where: { acao: ACAO_MARCADOR } })) > 0) return null;

  // Só permissões criadas depois do perfil: as anteriores já foram copiadas no provisionamento.
  const permissoes = await tx.$executeRaw`
    INSERT INTO perfil_permissoes (empresa_id, perfil_id, permissao_id)
    SELECT pa.empresa_id, pa.id, p.id
      FROM perfis_acesso pa
      JOIN perfil_padrao_permissoes ppp ON ppp.perfil_padrao_id = pa.perfil_padrao_id
      JOIN permissoes p ON p.id = ppp.permissao_id
     WHERE pa.empresa_id = ${empresaId}
       AND pa.sistema
       AND pa.excluido_em IS NULL
       AND p.modulo::text = ANY(${MODULOS_FASE_2})
       AND p.criado_em > pa.criado_em
    ON CONFLICT DO NOTHING`;

  // Só módulos nunca alterados pelo administrador.
  const modulos = await tx.$executeRaw`
    UPDATE modulos_configuracao
       SET ativo = true, atualizado_em = now()
     WHERE empresa_id = ${empresaId}
       AND NOT ativo
       AND codigo::text = ANY(${MODULOS_FASE_2})
       AND atualizado_em <= criado_em + interval '1 second'`;

  await semearCatalogosFase2(tx, empresaId);
  await tx.logAuditoria.createMany({
    data: [{ empresa_id: empresaId, acao: ACAO_MARCADOR, entidade: 'empresas', entidade_id: String(empresaId), antes_depois: { permissoes, modulos } }],
  });
  return { permissoes, modulos };
}
