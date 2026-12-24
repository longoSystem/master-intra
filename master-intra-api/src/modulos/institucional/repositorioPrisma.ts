import type { Prisma } from '@prisma/client';
import type { Id, UnidadeInstitucionalDto } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { DadosEmpresaRegistro, NovosDadosEmpresa, PosicaoPagina, RepositorioInstitucional } from './ports.js';

const tx = obterClienteTransacao;

function registro(r: Prisma.EmpresaInstitucionalGetPayload<object>): DadosEmpresaRegistro {
  return {
    id: r.id,
    razaoSocial: r.razao_social,
    nomeFantasia: r.nome_fantasia,
    cnpj: r.cnpj,
    ramoAtividade: r.ramo_atividade,
    dataFundacao: r.data_fundacao,
    endereco: r.endereco,
    siteUrl: r.site_url,
    capaChave: r.capa_chave,
    logotipoChave: r.logotipo_chave,
    atualizadoEm: r.atualizado_em,
  };
}

export class RepositorioInstitucionalPrisma implements RepositorioInstitucional {
  async dados(ctx: ContextoTransacao): Promise<DadosEmpresaRegistro | null> {
    const r = await tx(ctx).empresaInstitucional.findFirst({});
    return r ? registro(r) : null;
  }

  async salvarDados(ctx: ContextoTransacao, d: NovosDadosEmpresa): Promise<DadosEmpresaRegistro> {
    const dados = {
      razao_social: d.razaoSocial,
      nome_fantasia: d.nomeFantasia,
      cnpj: d.cnpj,
      ramo_atividade: d.ramoAtividade,
      data_fundacao: d.dataFundacao,
      endereco: d.endereco,
      site_url: d.siteUrl,
      ...(d.capaChave === undefined ? {} : { capa_chave: d.capaChave }),
      ...(d.logotipoChave === undefined ? {} : { logotipo_chave: d.logotipoChave }),
    };
    const r = await tx(ctx).empresaInstitucional.upsert({
      where: { empresa_id: ctx.empresaId },
      create: { empresa_id: ctx.empresaId, ...dados },
      update: dados,
    });
    return registro(r);
  }

  async salvarPosicao(ctx: ContextoTransacao, conteudoId: Id, p: PosicaoPagina): Promise<void> {
    await tx(ctx).paginaInstitucional.upsert({
      where: { empresa_id_conteudo_id: { empresa_id: ctx.empresaId, conteudo_id: conteudoId } },
      create: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, secao: p.secao, ordem: p.ordem },
      update: { secao: p.secao, ordem: p.ordem },
    });
  }

  async posicoes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, PosicaoPagina>> {
    if (conteudoIds.length === 0) return new Map();
    const linhas = await tx(ctx).paginaInstitucional.findMany({ where: { conteudo_id: { in: [...conteudoIds] } } });
    return new Map(linhas.map((l) => [l.conteudo_id, { secao: l.secao, ordem: l.ordem }]));
  }

  async unidades(ctx: ContextoTransacao): Promise<UnidadeInstitucionalDto[]> {
    const linhas = await tx(ctx).unidade.findMany({ where: { excluido_em: null }, orderBy: [{ tipo: 'asc' }, { nome: 'asc' }] });
    return linhas.map((u) => ({
      id: u.id,
      tipo: u.tipo,
      nome: u.nome,
      logradouro: u.logradouro,
      numero: u.numero,
      complemento: u.complemento,
      bairro: u.bairro,
      cidade: u.cidade,
      uf: u.uf,
      cep: u.cep,
    }));
  }
}
