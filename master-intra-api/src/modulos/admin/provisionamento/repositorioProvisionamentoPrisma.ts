import type { PrismaClient } from '@prisma/client';
import { definirContextoRls } from '../../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import {
  BASES_LEGAIS_PADRAO,
  CONFIGURACAO_VISUAL_PADRAO,
  FINALIDADES_COMUNICADO_PADRAO,
  MODULOS_CONFIGURACAO_PADRAO,
  TERMOS_PADRAO,
} from './catalogos.js';
import { semearCatalogosFase2 } from './catalogosFase2.js';
import { semearCatalogosFase3 } from './catalogosFase3.js';
import type {
  DadosProvisionamentoEmpresa,
  EmpresaProvisionada,
  RepositorioProvisionamentoEmpresa,
} from './provisionarEmpresa.js';

interface LinhaSequencia {
  id: bigint;
}

/**
 * Provisionamento sob RLS: reserva o ID com nextval, define o contexto da nova
 * empresa e só então insere as linhas (a política de `empresas` exige id = contexto).
 * Depende dos catálogos globais já semeados (perfis_padrao, permissoes, modulos).
 */
export class RepositorioProvisionamentoEmpresaPrisma implements RepositorioProvisionamentoEmpresa {
  constructor(private readonly prisma: PrismaClient) {}

  async slugEmUso(slug: string): Promise<boolean> {
    const existente = await this.prisma.empresaIdentificador.findUnique({
      where: { slug },
      select: { id: true },
    });
    return existente !== null;
  }

  provisionar(dados: DadosProvisionamentoEmpresa): Promise<EmpresaProvisionada> {
    return this.prisma.$transaction(async (tx) => {
      const [sequencia] = await tx.$queryRaw<LinhaSequencia[]>`SELECT nextval('seq_empresas_id') AS id`;
      if (sequencia === undefined) throw new Error('Falha ao reservar o ID da empresa');
      const empresaId = Number(sequencia.id);

      await definirContextoRls(tx, empresaId);

      await tx.empresa.create({
        data: { id: empresaId, nome: dados.nome, slug: dados.slug, limite_unidades: dados.limiteUnidades },
      });
      await tx.empresaIdentificador.create({ data: { empresa_id: empresaId, slug: dados.slug } });

      const matriz = await tx.unidade.create({
        data: { empresa_id: empresaId, tipo: 'MATRIZ', nome: dados.nomeMatriz },
        select: { id: true },
      });

      await tx.configuracaoSistema.create({
        data: { empresa_id: empresaId, nome_exibicao: dados.nome.slice(0, 100), ...CONFIGURACAO_VISUAL_PADRAO },
      });

      const perfisPadrao = await tx.perfilPadrao.findMany({
        include: { perfil_padrao_permissoes: { select: { permissao_id: true } } },
        orderBy: { id: 'asc' },
      });
      for (const padrao of perfisPadrao) {
        const perfil = await tx.perfilAcesso.create({
          data: {
            empresa_id: empresaId,
            codigo: padrao.codigo,
            nome: padrao.nome,
            descricao: padrao.descricao,
            sistema: true,
            perfil_padrao_id: padrao.id,
          },
          select: { id: true },
        });
        if (padrao.perfil_padrao_permissoes.length > 0) {
          await tx.perfilPermissao.createMany({
            data: padrao.perfil_padrao_permissoes.map((v) => ({
              empresa_id: empresaId,
              perfil_id: perfil.id,
              permissao_id: v.permissao_id,
            })),
          });
        }
      }

      await tx.moduloConfiguracao.createMany({
        data: MODULOS_CONFIGURACAO_PADRAO.map((m) => ({ empresa_id: empresaId, ...m })),
      });
      await tx.finalidadeComunicado.createMany({
        data: FINALIDADES_COMUNICADO_PADRAO.map((nome) => ({ empresa_id: empresaId, nome })),
      });
      await tx.termoVersao.createMany({
        data: TERMOS_PADRAO.map((t) => ({ empresa_id: empresaId, ...t })),
      });

      const basesPadrao = await tx.baseLegalPadrao.findMany({ orderBy: { id: 'asc' } });
      const porTratamento = new Map<string, { modulo?: typeof BASES_LEGAIS_PADRAO[number]['modulo']; tratamento: string; finalidade: string; base_legal: typeof BASES_LEGAIS_PADRAO[number]['base_legal']; dados_tratados: string; retencao: string }>();
      for (const b of BASES_LEGAIS_PADRAO) porTratamento.set(b.tratamento, { ...b });
      for (const b of basesPadrao) {
        const existente = porTratamento.get(b.tratamento);
        porTratamento.set(b.tratamento, {
          modulo: existente?.modulo,
          tratamento: b.tratamento,
          finalidade: b.finalidade,
          base_legal: b.base_legal,
          dados_tratados: b.dados_tratados,
          retencao: b.retencao,
        });
      }
      await tx.baseLegal.createMany({
        data: [...porTratamento.values()].map((b) => ({
          empresa_id: empresaId,
          modulo: b.modulo ?? null,
          tratamento: b.tratamento,
          finalidade: b.finalidade,
          base_legal: b.base_legal,
          dados_tratados: b.dados_tratados,
          retencao: b.retencao,
        })),
      });

      await semearCatalogosFase2(tx, empresaId);
      await semearCatalogosFase3(tx, empresaId);

      return { empresaId, matrizId: matriz.id, slug: dados.slug };
    });
  }
}
