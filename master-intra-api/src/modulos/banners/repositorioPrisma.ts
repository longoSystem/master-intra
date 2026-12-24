import type { Prisma } from '@prisma/client';
import { ModuloCodigo, type Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { BannerRegistro, DadosBanner, FiltroBanners, RepositorioBanners } from './ports.js';

const tx = obterClienteTransacao;

function registro(b: Prisma.BannerGetPayload<object>): BannerRegistro {
  return {
    id: b.id,
    titulo: b.titulo,
    categoriaId: b.categoria_id,
    imagemChave: b.imagem_chave,
    link: b.link,
    ordem: b.ordem,
    inicioEm: b.inicio_em,
    fimEm: b.fim_em,
    exibirNoLogin: b.exibir_no_login,
    ativo: b.ativo,
  };
}

const colunas = (d: DadosBanner) => ({
  titulo: d.titulo,
  categoria_id: d.categoriaId,
  imagem_chave: d.imagemChave,
  link: d.link,
  ordem: d.ordem,
  inicio_em: d.inicioEm,
  fim_em: d.fimEm,
  exibir_no_login: d.exibirNoLogin,
  ativo: d.ativo,
});

export class RepositorioBannersPrisma implements RepositorioBanners {
  async criar(ctx: ContextoTransacao, dados: DadosBanner): Promise<BannerRegistro> {
    return registro(await tx(ctx).banner.create({ data: { empresa_id: ctx.empresaId, ...colunas(dados) } }));
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosBanner): Promise<BannerRegistro> {
    return registro(await tx(ctx).banner.update({ where: { id }, data: colunas(dados) }));
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<BannerRegistro | null> {
    const b = await tx(ctx).banner.findFirst({ where: { id, excluido_em: null } });
    return b ? registro(b) : null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroBanners): Promise<PaginaRegistros<BannerRegistro>> {
    const agora = f.vigentesEm;
    const where: Prisma.BannerWhereInput = {
      AND: [
        { excluido_em: null },
        f.busca ? { titulo: { contains: f.busca, mode: 'insensitive' } } : {},
        f.categoriaId === undefined ? {} : { categoria_id: f.categoriaId },
        f.somenteLogin ? { exibir_no_login: true } : {},
        agora
          ? {
              ativo: true,
              OR: [{ inicio_em: null }, { inicio_em: { lte: agora } }],
              AND: [{ OR: [{ fim_em: null }, { fim_em: { gt: agora } }] }],
            }
          : {},
      ],
    };
    const [total, linhas] = await Promise.all([
      tx(ctx).banner.count({ where }),
      tx(ctx).banner.findMany({ where, orderBy: [{ [f.ordenarPor]: f.direcao }, { id: 'asc' }], skip: deslocamento(f), take: f.por_pagina }),
    ]);
    return { total, itens: linhas.map(registro) };
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).banner.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async categoriaValida(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    return (await tx(ctx).categoria.count({ where: { id, modulo: ModuloCodigo.CAN, excluido_em: null } })) === 1;
  }
}
