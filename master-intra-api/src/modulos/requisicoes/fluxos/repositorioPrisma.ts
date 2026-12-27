import { Prisma } from '@prisma/client';
import {
  condicaoSchema,
  opcoesCampoSchema,
  regrasDesvioSchema,
  StatusVersaoFluxo,
  TipoConteudo,
  TipoResponsavelEtapa,
  type Id,
  type SalvarAreaFluxoEntrada,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../../compartilhado/ports/index.js';
import { regraDe } from '../../comum/repositorioPrisma.js';
import type { AreaRegistro, DadosFluxo, DefinicaoFluxo, FluxoRegistro, RepositorioFluxos, VersaoRegistro, VersaoResumo } from '../ports.js';
import { STATUS_ABERTOS } from '../regras.js';

const tx = obterClienteTransacao;
const referencia = { select: { id: true, nome: true } } as const;

const incluirFluxo = {
  area: referencia,
  gestor: referencia,
  versoes_fluxo: { where: { status: { in: [StatusVersaoFluxo.PUBLICADA, StatusVersaoFluxo.RASCUNHO] } }, select: { id: true, numero: true, status: true } },
} satisfies Prisma.FluxoInclude;
const incluirVersao = { publicada_por: referencia } satisfies Prisma.VersaoFluxoInclude;

function versaoResumo(v: Prisma.VersaoFluxoGetPayload<{ include: typeof incluirVersao }>): VersaoResumo {
  return { id: v.id, fluxoId: v.fluxo_id, numero: v.numero, status: v.status, criadoEm: v.criado_em, publicadaEm: v.publicada_em, publicadaPor: v.publicada_por };
}

export class RepositorioFluxosPrisma implements RepositorioFluxos {
  listarAreas(ctx: ContextoTransacao): Promise<AreaRegistro[]> {
    return tx(ctx).areaFluxo.findMany({
      where: { excluido_em: null },
      select: { id: true, nome: true, descricao: true, icone: true, ordem: true },
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
    });
  }

  async salvarArea(ctx: ContextoTransacao, id: Id | null, dados: SalvarAreaFluxoEntrada): Promise<Id> {
    const data = { nome: dados.nome, descricao: dados.descricao, icone: dados.icone, ordem: dados.ordem };
    if (id === null) return (await tx(ctx).areaFluxo.create({ data: { empresa_id: ctx.empresaId, ...data }, select: { id: true } })).id;
    await tx(ctx).areaFluxo.updateMany({ where: { id }, data });
    return id;
  }

  async excluirArea(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void> {
    await tx(ctx).areaFluxo.updateMany({ where: { id }, data: { excluido_em: agora } });
  }

  private async fluxos(ctx: ContextoTransacao, onde: Prisma.FluxoWhereInput): Promise<FluxoRegistro[]> {
    const linhas = await tx(ctx).fluxo.findMany({ where: { ...onde, excluido_em: null }, include: incluirFluxo, orderBy: { nome: 'asc' } });
    const regras = await tx(ctx).regraVisibilidade.findMany({ where: { recurso_tipo: TipoConteudo.FLUXO, recurso_id: { in: linhas.map((f) => f.id) } } });
    return linhas.map((f) => {
      const versao = (status: StatusVersaoFluxo): { id: Id; numero: number } | null => {
        const v = f.versoes_fluxo.find((x) => x.status === status);
        return v ? { id: v.id, numero: v.numero } : null;
      };
      return {
        id: f.id,
        nome: f.nome,
        area: f.area,
        gestor: f.gestor,
        descricao: f.descricao,
        sensibilidade: f.sensibilidade,
        permiteAnexos: f.permite_anexos,
        ativo: f.ativo,
        regra: regraDe(f.visibilidade, regras.filter((r) => r.recurso_id === f.id)),
        publicada: versao(StatusVersaoFluxo.PUBLICADA),
        rascunho: versao(StatusVersaoFluxo.RASCUNHO),
      };
    });
  }

  listarFluxos(ctx: ContextoTransacao): Promise<FluxoRegistro[]> {
    return this.fluxos(ctx, {});
  }

  async buscarFluxo(ctx: ContextoTransacao, id: Id): Promise<FluxoRegistro | null> {
    return (await this.fluxos(ctx, { id }))[0] ?? null;
  }

  async salvarFluxo(ctx: ContextoTransacao, id: Id | null, d: DadosFluxo): Promise<Id> {
    const data = {
      area_id: d.areaId,
      gestor_id: d.gestorId,
      nome: d.nome,
      descricao: d.descricao,
      sensibilidade: d.sensibilidade,
      visibilidade: d.regra.visibilidade,
      permite_anexos: d.permiteAnexos,
      ativo: d.ativo,
    };
    const salvo = id ?? (await tx(ctx).fluxo.create({ data: { empresa_id: ctx.empresaId, ...data }, select: { id: true } })).id;
    if (id !== null) await tx(ctx).fluxo.updateMany({ where: { id }, data });
    await tx(ctx).regraVisibilidade.deleteMany({ where: { recurso_tipo: TipoConteudo.FLUXO, recurso_id: salvo } });
    await tx(ctx).regraVisibilidade.createMany({
      data: d.regra.criterios.flatMap((c) =>
        [...new Set(c.ids)].map((valor) => ({ empresa_id: ctx.empresaId, recurso_tipo: TipoConteudo.FLUXO, recurso_id: salvo, criterio: c.criterio, valor_id: valor })),
      ),
    });
    return salvo;
  }

  async excluirFluxo(ctx: ContextoTransacao, id: Id, agora: Date): Promise<void> {
    await tx(ctx).fluxo.updateMany({ where: { id }, data: { excluido_em: agora, ativo: false } });
  }

  async temRequisicoes(ctx: ContextoTransacao, fluxoId: Id, abertas: boolean): Promise<boolean> {
    const r = await tx(ctx).requisicao.findFirst({ where: { fluxo_id: fluxoId, ...(abertas ? { status: { in: [...STATUS_ABERTOS] } } : {}) }, select: { id: true } });
    return r !== null;
  }

  async listarVersoes(ctx: ContextoTransacao, fluxoId: Id): Promise<VersaoResumo[]> {
    return (await tx(ctx).versaoFluxo.findMany({ where: { fluxo_id: fluxoId }, include: incluirVersao, orderBy: { numero: 'desc' } })).map(versaoResumo);
  }

  async buscarVersao(ctx: ContextoTransacao, id: Id): Promise<VersaoRegistro | null> {
    const v = await tx(ctx).versaoFluxo.findFirst({
      where: { id },
      include: {
        ...incluirVersao,
        etapas_fluxo: { orderBy: { ordem: 'asc' }, include: { responsavel_usuario: referencia, responsavel_segmento: referencia, responsavel_cargo: referencia } },
        campos_formulario: { orderBy: { ordem: 'asc' } },
      },
    });
    if (!v) return null;
    return {
      ...versaoResumo(v),
      etapas: v.etapas_fluxo.map((e) => ({
        id: e.id,
        chave: e.chave,
        nome: e.nome,
        descricao: e.descricao,
        ordem: e.ordem,
        tipo_responsavel: e.tipo_responsavel,
        responsavel: e.responsavel_usuario ?? e.responsavel_segmento ?? e.responsavel_cargo,
        prazo_horas_uteis: e.prazo_horas_uteis,
        regras_desvio: regrasDesvioSchema.parse(e.regras_desvio),
      })),
      campos: v.campos_formulario.map((c) => ({
        id: c.id,
        chave: c.chave,
        rotulo: c.rotulo,
        tipo: c.tipo,
        obrigatorio: c.obrigatorio,
        ordem: c.ordem,
        ajuda: c.ajuda,
        opcoes: c.opcoes === null ? null : opcoesCampoSchema.parse(c.opcoes),
        condicao_exibicao: c.condicao_exibicao === null ? null : condicaoSchema.parse(c.condicao_exibicao),
      })),
    };
  }

  async salvarRascunho(ctx: ContextoTransacao, fluxoId: Id, autorId: Id, definicao: DefinicaoFluxo): Promise<Id> {
    const cliente = tx(ctx);
    const atual = await cliente.versaoFluxo.findFirst({ where: { fluxo_id: fluxoId, status: StatusVersaoFluxo.RASCUNHO }, select: { id: true } });
    const ultima = await cliente.versaoFluxo.aggregate({ where: { fluxo_id: fluxoId }, _max: { numero: true } });
    const id =
      atual?.id ??
      (await cliente.versaoFluxo.create({ data: { empresa_id: ctx.empresaId, fluxo_id: fluxoId, numero: (ultima._max.numero ?? 0) + 1, criado_por_id: autorId }, select: { id: true } })).id;
    // Nenhuma requisição referencia um rascunho: a definição pode ser recriada.
    await cliente.etapaFluxo.deleteMany({ where: { versao_id: id } });
    await cliente.campoFormulario.deleteMany({ where: { versao_id: id } });
    const alvo = (e: DefinicaoFluxo['etapas'][number], tipo: TipoResponsavelEtapa): Id | null => (e.tipo_responsavel === tipo ? e.responsavel_id : null);
    await cliente.etapaFluxo.createMany({
      data: definicao.etapas.map((e, i) => ({
        empresa_id: ctx.empresaId,
        versao_id: id,
        chave: e.chave,
        nome: e.nome,
        descricao: e.descricao,
        ordem: i + 1,
        tipo_responsavel: e.tipo_responsavel,
        responsavel_usuario_id: alvo(e, TipoResponsavelEtapa.PESSOA),
        responsavel_segmento_id: alvo(e, TipoResponsavelEtapa.GRUPO),
        responsavel_cargo_id: alvo(e, TipoResponsavelEtapa.CARGO),
        prazo_horas_uteis: e.prazo_horas_uteis,
        regras_desvio: e.regras_desvio,
      })),
    });
    await cliente.campoFormulario.createMany({
      data: definicao.campos.map((c, i) => ({
        empresa_id: ctx.empresaId,
        versao_id: id,
        chave: c.chave,
        rotulo: c.rotulo,
        tipo: c.tipo,
        obrigatorio: c.obrigatorio,
        ordem: i + 1,
        ajuda: c.ajuda,
        opcoes: c.opcoes ?? Prisma.DbNull,
        condicao_exibicao: c.condicao_exibicao ?? Prisma.DbNull,
      })),
    });
    return id;
  }

  async publicar(ctx: ContextoTransacao, fluxoId: Id, versaoId: Id, autorId: Id, agora: Date): Promise<void> {
    await tx(ctx).versaoFluxo.updateMany({ where: { fluxo_id: fluxoId, status: StatusVersaoFluxo.PUBLICADA }, data: { status: StatusVersaoFluxo.SUBSTITUIDA } });
    await tx(ctx).versaoFluxo.updateMany({
      where: { id: versaoId, status: StatusVersaoFluxo.RASCUNHO },
      data: { status: StatusVersaoFluxo.PUBLICADA, publicada_em: agora, publicada_por_id: autorId },
    });
  }
}
