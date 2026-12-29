import type { PrismaClient } from '@prisma/client';
import { MODULOS } from '@master-intra/contratos';
import {
  BASES_LEGAIS_PADRAO,
  PERFIL_PERMISSOES,
  PERFIS_PADRAO,
  PERMISSOES,
} from '../src/modulos/admin/provisionamento/catalogos.js';

export interface ResumoCatalogos {
  modulos: number;
  permissoes: number;
  perfisPadrao: number;
  vinculos: number;
  basesLegais: number;
}

/**
 * Semeia (idempotente, via upsert) os catálogos globais: módulos, permissões
 * (matriz 3.3), perfis padrão (3.1), vínculos perfil × permissão e bases legais.
 * Tabelas globais não têm RLS; deve rodar com o papel de migração.
 */
export async function semearCatalogos(prisma: PrismaClient): Promise<ResumoCatalogos> {
  const modulos = Object.values(MODULOS);
  for (const m of modulos) {
    await prisma.modulo.upsert({
      where: { codigo: m.codigo },
      create: { codigo: m.codigo, nome: m.nome, area: m.area, fase: m.fase },
      update: { nome: m.nome, area: m.area, fase: m.fase },
    });
  }

  for (const p of PERMISSOES) {
    await prisma.permissao.upsert({
      where: { codigo: p.codigo },
      create: { ...p },
      update: { descricao: p.descricao },
    });
  }

  for (const perfil of PERFIS_PADRAO) {
    await prisma.perfilPadrao.upsert({
      where: { codigo: perfil.codigo },
      create: { ...perfil },
      update: { nome: perfil.nome, descricao: perfil.descricao },
    });
  }

  const perfis = new Map((await prisma.perfilPadrao.findMany({ select: { id: true, codigo: true } })).map((p) => [p.codigo, p.id]));
  const permissoes = new Map((await prisma.permissao.findMany({ select: { id: true, codigo: true } })).map((p) => [p.codigo, p.id]));
  const vinculos = PERFIL_PERMISSOES.map((v) => {
    const perfilId = perfis.get(v.perfil);
    const permissaoId = permissoes.get(v.permissao);
    if (perfilId === undefined || permissaoId === undefined) {
      throw new Error(`Vínculo inválido no catálogo: ${v.perfil} → ${v.permissao}`);
    }
    return { perfil_padrao_id: perfilId, permissao_id: permissaoId };
  });
  await prisma.perfilPadraoPermissao.createMany({ data: vinculos, skipDuplicates: true });

  for (const b of BASES_LEGAIS_PADRAO) {
    await prisma.baseLegalPadrao.upsert({
      where: { tratamento: b.tratamento },
      create: {
        tratamento: b.tratamento,
        finalidade: b.finalidade,
        base_legal: b.base_legal,
        dados_tratados: b.dados_tratados,
        retencao: b.retencao,
      },
      update: { finalidade: b.finalidade, base_legal: b.base_legal, dados_tratados: b.dados_tratados, retencao: b.retencao },
    });
  }

  return {
    modulos: modulos.length,
    permissoes: PERMISSOES.length,
    perfisPadrao: PERFIS_PADRAO.length,
    vinculos: vinculos.length,
    basesLegais: BASES_LEGAIS_PADRAO.length,
  };
}
