import type { Id } from '@master-intra/contratos';
import type { ClienteTransacao } from '../../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';

/** Catálogos iniciais da Fase 3, editáveis pela empresa depois do provisionamento. */
export const TIPOS_HOLERITE_PADRAO = [
  { codigo: 'MENSAL', nome: 'Mensal', ordem: 10 },
  { codigo: 'ADIANTAMENTO', nome: 'Adiantamento', ordem: 20 },
  { codigo: 'DECIMO_TERCEIRO', nome: '13º Salário', ordem: 30 },
  { codigo: 'FERIAS', nome: 'Férias', ordem: 40 },
] as const;

export const GRUPOS_ATENDIMENTO_PADRAO = [
  { nome: 'Tecnologia da Informação', descricao: 'Suporte a sistemas, acessos e equipamentos.' },
  { nome: 'Recursos Humanos', descricao: 'Dúvidas de benefícios, ponto e folha.' },
  { nome: 'Infraestrutura e Facilities', descricao: 'Manutenção predial e solicitações gerais.' },
] as const;

export const CATEGORIAS_CHAMADO_PADRAO = [
  { grupoNome: 'Tecnologia da Informação', nome: 'Acessos e senhas', sla_resposta_minutos: 30, sla_solucao_minutos: 240 },
  { grupoNome: 'Tecnologia da Informação', nome: 'Equipamentos e rede', sla_resposta_minutos: 60, sla_solucao_minutos: 480 },
  { grupoNome: 'Recursos Humanos', nome: 'Folha e benefícios', sla_resposta_minutos: 120, sla_solucao_minutos: 1440 },
  { grupoNome: 'Infraestrutura e Facilities', nome: 'Manutenção predial', sla_resposta_minutos: 120, sla_solucao_minutos: 1440 },
] as const;

/**
 * Cria os catálogos iniciais da Fase 3 para a empresa. Requer contexto RLS definido.
 * Só preenche tabela vazia: alterações posteriores do administrador são preservadas.
 */
export async function semearCatalogosFase3(tx: ClienteTransacao, empresaId: Id): Promise<void> {
  if ((await tx.tipoHolerite.count()) === 0) {
    await tx.tipoHolerite.createMany({
      data: TIPOS_HOLERITE_PADRAO.map((t) => ({ empresa_id: empresaId, ...t })),
    });
  }

  if ((await tx.grupoAtendimento.count()) === 0) {
    await tx.grupoAtendimento.createMany({
      data: GRUPOS_ATENDIMENTO_PADRAO.map((g) => ({ empresa_id: empresaId, ...g })),
    });
  }

  if ((await tx.categoriaChamado.count()) === 0) {
    const grupos = await tx.grupoAtendimento.findMany({ select: { id: true, nome: true } });
    const grupoPorNome = new Map(grupos.map((g) => [g.nome, g.id]));
    const categorias = CATEGORIAS_CHAMADO_PADRAO.flatMap((c) => {
      const grupoId = grupoPorNome.get(c.grupoNome);
      if (grupoId === undefined) return [];
      return [{
        empresa_id: empresaId,
        grupo_id: grupoId,
        nome: c.nome,
        sla_resposta_minutos: c.sla_resposta_minutos,
        sla_solucao_minutos: c.sla_solucao_minutos,
      }];
    });
    if (categorias.length > 0) {
      await tx.categoriaChamado.createMany({ data: categorias });
    }
  }
}
