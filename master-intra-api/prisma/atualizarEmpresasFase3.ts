import type { PrismaClient } from '@prisma/client';
import { MODULOS, ModuloCodigo, type Id } from '@master-intra/contratos';
import { definirContextoRls, type ClienteTransacao } from '../src/compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { semearCatalogosFase3 } from '../src/modulos/admin/provisionamento/catalogosFase3.js';

/** Módulos da Fase 3 ativados por padrão (HLP permanece desligado por padrão — decisão 13.5). */
const MODULOS_FASE_3_ATIVOS = Object.values(MODULOS)
  .filter((m) => m.fase === 3 && m.codigo !== ModuloCodigo.HLP)
  .map((m) => m.codigo);
const MODULOS_FASE_3_TODOS = Object.values(MODULOS)
  .filter((m) => m.fase === 3)
  .map((m) => m.codigo);
const ACAO_MARCADOR = 'FASE_3_HABILITADA';

export interface ResumoFase3 {
  empresas: number;
  permissoes: number;
  modulos: number;
}

/**
 * Habilita os módulos da Fase 3 (exceto HLP, desligado por padrão conforme decisão 13.5)
 * nas empresas já provisionadas, uma única vez por empresa (marcador em logs_auditoria).
 */
export async function atualizarEmpresasFase3(prisma: PrismaClient): Promise<ResumoFase3> {
  const resumo: ResumoFase3 = { empresas: 0, permissoes: 0, modulos: 0 };
  const identificadores = await prisma.empresaIdentificador.findMany({
    select: { empresa_id: true },
    distinct: ['empresa_id'],
    orderBy: { empresa_id: 'asc' },
  });
  for (const { empresa_id: empresaId } of identificadores) {
    const resultado = await prisma.$transaction((tx) => habilitarFase3(tx, empresaId), { timeout: 30_000 });
    if (resultado === null) continue;
    resumo.empresas += 1;
    resumo.permissoes += resultado.permissoes;
    resumo.modulos += resultado.modulos;
  }
  return resumo;
}

async function habilitarFase3(tx: ClienteTransacao, empresaId: Id): Promise<Omit<ResumoFase3, 'empresas'> | null> {
  await definirContextoRls(tx, empresaId);
  if ((await tx.logAuditoria.count({ where: { acao: ACAO_MARCADOR } })) > 0) return null;

  const permissoes = await tx.$executeRaw`
    INSERT INTO perfil_permissoes (empresa_id, perfil_id, permissao_id)
    SELECT pa.empresa_id, pa.id, p.id
      FROM perfis_acesso pa
      JOIN perfil_padrao_permissoes ppp ON ppp.perfil_padrao_id = pa.perfil_padrao_id
      JOIN permissoes p ON p.id = ppp.permissao_id
     WHERE pa.empresa_id = ${empresaId}
       AND pa.sistema
       AND pa.excluido_em IS NULL
       AND p.modulo::text = ANY(${MODULOS_FASE_3_TODOS})
       AND p.criado_em > pa.criado_em
    ON CONFLICT DO NOTHING`;

  // Só ativa módulos nunca alterados pelo administrador, mantendo HLP desligado por padrão.
  const modulos = await tx.$executeRaw`
    UPDATE modulos_configuracao
       SET ativo = true, atualizado_em = now()
     WHERE empresa_id = ${empresaId}
       AND unidade_id IS NULL
       AND NOT ativo
       AND codigo::text = ANY(${MODULOS_FASE_3_ATIVOS})
       AND atualizado_em <= criado_em + interval '1 second'`;

  await semearCatalogosFase3(tx, empresaId);
  await tx.logAuditoria.createMany({
    data: [{
      empresa_id: empresaId,
      acao: ACAO_MARCADOR,
      entidade: 'empresas',
      entidade_id: String(empresaId),
      antes_depois: { permissoes, modulos },
    }],
  });
  return { permissoes, modulos };
}
