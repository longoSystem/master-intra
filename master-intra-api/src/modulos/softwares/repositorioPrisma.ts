import { Prisma } from '@prisma/client';
import { regraVisibilidadeSchema, type Id, type RegraVisibilidade } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type {
  CategoriaSoftwareRegistro,
  DadosCategoriaSoftware,
  DadosSoftware,
  RepositorioSoftwares,
  ResultadoVerificacaoLink,
  SoftwareRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const criteriosSchema = regraVisibilidadeSchema.shape.criterios;

const SELECT_SOFTWARE = {
  id: true,
  tipo: true,
  nome: true,
  url: true,
  descricao: true,
  icone: true,
  categoria_id: true,
  visibilidade: true,
  criterios_visibilidade: true,
  acessos: true,
  link_ok: true,
  link_verificado_em: true,
  categoria: { select: { id: true, nome: true } },
} satisfies Prisma.SoftwareSelect;

type LinhaSoftware = Prisma.SoftwareGetPayload<{ select: typeof SELECT_SOFTWARE }>;

function regra(l: LinhaSoftware): RegraVisibilidade {
  const criterios = criteriosSchema.safeParse(l.criterios_visibilidade);
  // JSON inválido nunca amplia a visibilidade: vira "privado sem critérios" (só gestão).
  return criterios.success ? { visibilidade: l.visibilidade, criterios: criterios.data } : { visibilidade: 'PRIVADO', criterios: [] };
}

function software(l: LinhaSoftware): SoftwareRegistro {
  return {
    id: l.id,
    tipo: l.tipo,
    nome: l.nome,
    url: l.url,
    descricao: l.descricao,
    icone: l.icone,
    categoriaId: l.categoria_id,
    categoria: l.categoria,
    regra: regra(l),
    acessos: l.acessos,
    linkOk: l.link_ok,
    linkVerificadoEm: l.link_verificado_em,
  };
}

function colunas(d: DadosSoftware) {
  return {
    tipo: d.tipo,
    nome: d.nome,
    url: d.url,
    descricao: d.descricao,
    icone: d.icone,
    categoria_id: d.categoriaId,
    visibilidade: d.regra.visibilidade,
    criterios_visibilidade: d.regra.criterios,
  };
}

export class RepositorioSoftwaresPrisma implements RepositorioSoftwares {
  async categorias(ctx: ContextoTransacao): Promise<CategoriaSoftwareRegistro[]> {
    return tx(ctx).categoria.findMany({ where: { modulo: 'SOF', excluido_em: null }, select: { id: true, nome: true, icone: true, ordem: true }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }] });
  }

  async buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaSoftwareRegistro | null> {
    return tx(ctx).categoria.findFirst({ where: { id, modulo: 'SOF', excluido_em: null }, select: { id: true, nome: true, icone: true, ordem: true } });
  }

  async criarCategoria(ctx: ContextoTransacao, dados: DadosCategoriaSoftware): Promise<Id> {
    const c = await tx(ctx).categoria.create({ data: { empresa_id: ctx.empresaId, modulo: 'SOF', ...dados }, select: { id: true } });
    return c.id;
  }

  async atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: DadosCategoriaSoftware): Promise<void> {
    await tx(ctx).categoria.updateMany({ where: { id, modulo: 'SOF', excluido_em: null }, data: dados });
  }

  async excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    if ((await tx(ctx).software.count({ where: { categoria_id: id, excluido_em: null } })) > 0) return false;
    await tx(ctx).categoria.updateMany({ where: { id, modulo: 'SOF', excluido_em: null }, data: { excluido_em: quando } });
    return true;
  }

  async todos(ctx: ContextoTransacao): Promise<SoftwareRegistro[]> {
    const linhas = await tx(ctx).software.findMany({ where: { excluido_em: null }, select: SELECT_SOFTWARE, orderBy: [{ nome: 'asc' }, { id: 'asc' }] });
    return linhas.map(software);
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<SoftwareRegistro | null> {
    const l = await tx(ctx).software.findFirst({ where: { id, excluido_em: null }, select: SELECT_SOFTWARE });
    return l ? software(l) : null;
  }

  async criar(ctx: ContextoTransacao, dados: DadosSoftware): Promise<Id> {
    const s = await tx(ctx).software.create({ data: { empresa_id: ctx.empresaId, ...colunas(dados) }, select: { id: true } });
    return s.id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosSoftware): Promise<void> {
    // URL alterada → saúde do link volta a "não verificado".
    const atual = await tx(ctx).software.findFirst({ where: { id, excluido_em: null }, select: { url: true } });
    const reset = atual && atual.url !== dados.url ? { link_ok: null, link_status: null, link_verificado_em: null } : {};
    await tx(ctx).software.updateMany({ where: { id, excluido_em: null }, data: { ...colunas(dados), ...reset } });
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).software.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async favoritos(ctx: ContextoTransacao, usuarioId: Id): Promise<Id[]> {
    const linhas = await tx(ctx).softwareFavorito.findMany({ where: { usuario_id: usuarioId }, select: { software_id: true } });
    return linhas.map((l) => l.software_id);
  }

  async favoritar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void> {
    await tx(ctx).softwareFavorito.createMany({ data: [{ empresa_id: ctx.empresaId, software_id: id, usuario_id: usuarioId }], skipDuplicates: true });
  }

  async desfavoritar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void> {
    await tx(ctx).softwareFavorito.deleteMany({ where: { software_id: id, usuario_id: usuarioId } });
  }

  async registrarAcesso(ctx: ContextoTransacao, id: Id): Promise<number> {
    const s = await tx(ctx).software.update({ where: { id }, data: { acessos: { increment: 1 } }, select: { acessos: true } });
    return s.acessos;
  }

  async paraVerificar(ctx: ContextoTransacao, antesDe: Date, limite: number): Promise<{ id: Id; nome: string; url: string }[]> {
    return tx(ctx).software.findMany({
      where: { excluido_em: null, OR: [{ link_verificado_em: null }, { link_verificado_em: { lt: antesDe } }] },
      select: { id: true, nome: true, url: true },
      orderBy: [{ link_verificado_em: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
      take: limite,
    });
  }

  async registrarVerificacao(ctx: ContextoTransacao, id: Id, r: ResultadoVerificacaoLink, quando: Date): Promise<void> {
    await tx(ctx).software.updateMany({ where: { id }, data: { link_ok: r.ok, link_status: r.status, link_verificado_em: quando } });
  }

  async gestores(ctx: ContextoTransacao): Promise<Id[]> {
    const linhas = await tx(ctx).usuario.findMany({
      where: {
        situacao: 'ATIVO',
        anonimizado_em: null,
        usuario_perfis: { some: { perfil: { perfil_permissoes: { some: { permissao: { modulo: 'SOF', acao: 'GERENCIAR' } } } } } },
      },
      select: { id: true },
    });
    return linhas.map((l) => l.id);
  }
}
