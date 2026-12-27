import { Prisma } from '@prisma/client';
import {
  BeneficiarioArquivo,
  CategoriaArquivo,
  TipoItemLixeira,
  type DownloadArquivoDto,
  type Id,
  type PaginacaoEntrada,
  type PermissaoArquivoDto,
} from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type Direcao, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { anexo } from '../comum/repositorioPrisma.js';
import { contemSql, naOrdem } from '../comum/sqlPublicavel.js';
import type { ArquivoRegistro, ColunaArquivo, FiltroArquivos, ItemLixeiraRegistro, LeitorArquivos, LinkRegistro, NovaVersao, PastaRegistro, RepositorioArquivos, VersaoRegistro } from './ports.js';

const tx = obterClienteTransacao;
const PESSOA = { select: { id: true, nome: true } } as const;

interface LinhaPermissao {
  usuario_id: Id | null;
  departamento_id: Id | null;
  cargo_id: Id | null;
  segmento_id: Id | null;
  nivel: PermissaoArquivoDto['nivel'];
}

function permissao(p: LinhaPermissao): PermissaoArquivoDto {
  const { nivel } = p;
  if (p.usuario_id !== null) return { beneficiario: BeneficiarioArquivo.USUARIO, beneficiario_id: p.usuario_id, nivel };
  if (p.departamento_id !== null) return { beneficiario: BeneficiarioArquivo.DEPARTAMENTO, beneficiario_id: p.departamento_id, nivel };
  if (p.cargo_id !== null) return { beneficiario: BeneficiarioArquivo.CARGO, beneficiario_id: p.cargo_id, nivel };
  if (p.segmento_id !== null) return { beneficiario: BeneficiarioArquivo.SEGMENTO, beneficiario_id: p.segmento_id, nivel };
  return { beneficiario: BeneficiarioArquivo.TODOS, beneficiario_id: null, nivel };
}

const idDe = (p: PermissaoArquivoDto, b: BeneficiarioArquivo): Id | null => (p.beneficiario === b ? p.beneficiario_id : null);
const colunasPermissao = (p: PermissaoArquivoDto): LinhaPermissao => ({
  usuario_id: idDe(p, BeneficiarioArquivo.USUARIO),
  departamento_id: idDe(p, BeneficiarioArquivo.DEPARTAMENTO),
  cargo_id: idDe(p, BeneficiarioArquivo.CARGO),
  segmento_id: idDe(p, BeneficiarioArquivo.SEGMENTO),
  nivel: p.nivel,
});

const incluirVersao = { anexo: true, enviado_por: PESSOA } satisfies Prisma.VersaoArquivoInclude;
const versao = (v: Prisma.VersaoArquivoGetPayload<{ include: typeof incluirVersao }>): VersaoRegistro => ({
  id: v.id,
  numero: v.numero,
  enviadoPor: v.enviado_por,
  restauradaDe: v.restaurada_de_numero,
  criadoEm: v.criado_em,
  anexo: anexo(v.anexo),
});

// A versão atual é sempre a de maior número.
const incluirArquivo = {
  criado_por: PESSOA,
  permissoes_arquivo: { orderBy: { id: 'asc' } },
  versoes_arquivo: { include: incluirVersao, orderBy: { numero: 'desc' }, take: 1 },
} satisfies Prisma.ArquivoInclude;

function arquivo(a: Prisma.ArquivoGetPayload<{ include: typeof incluirArquivo }>): ArquivoRegistro {
  const atual = a.versoes_arquivo[0];
  if (!atual) throw new Error(`Arquivo ${a.id} sem versão`);
  return {
    id: a.id,
    nome: a.nome,
    pastaId: a.pasta_id,
    criadoPor: a.criado_por,
    herda: a.herda_permissoes,
    permissoes: a.permissoes_arquivo.map(permissao),
    versao: versao(atual),
    criadoEm: a.criado_em,
    atualizadoEm: a.atualizado_em,
  };
}

const incluirItem = {
  excluido_por: PESSOA,
  pasta: { select: { id: true, nome: true, pasta_pai_id: true, excluido_em: true } },
  arquivo: { select: { id: true, nome: true, pasta_id: true, excluido_em: true } },
} satisfies Prisma.LixeiraInclude;

function itemLixeira(l: Prisma.LixeiraGetPayload<{ include: typeof incluirItem }>): ItemLixeiraRegistro {
  const comum = { id: l.id, excluidoPor: l.excluido_por, expurgarEm: l.expurgar_em };
  if (l.pasta) return { ...comum, tipo: TipoItemLixeira.PASTA, itemId: l.pasta.id, nome: l.pasta.nome, pastaId: l.pasta.pasta_pai_id, excluidoEm: l.pasta.excluido_em ?? l.criado_em };
  if (l.arquivo) return { ...comum, tipo: TipoItemLixeira.ARQUIVO, itemId: l.arquivo.id, nome: l.arquivo.nome, pastaId: l.arquivo.pasta_id, excluidoEm: l.arquivo.excluido_em ?? l.criado_em };
  throw new Error(`Item ${l.id} da lixeira sem alvo`);
}

function condicaoLeitor({ perfil, pastasVisiveis }: LeitorArquivos): Prisma.Sql {
  const alcance = [Prisma.sql`num_nonnulls(p.usuario_id, p.departamento_id, p.cargo_id, p.segmento_id) = 0`, Prisma.sql`p.usuario_id = ${perfil.usuarioId}`];
  if (perfil.departamentoId !== null) alcance.push(Prisma.sql`p.departamento_id = ${perfil.departamentoId}`);
  if (perfil.cargoId !== null) alcance.push(Prisma.sql`p.cargo_id = ${perfil.cargoId}`);
  if (perfil.segmentoIds.length > 0) alcance.push(Prisma.sql`p.segmento_id IN (${Prisma.join([...perfil.segmentoIds])})`);
  const acessos = [
    Prisma.sql`a.criado_por_id = ${perfil.usuarioId}`,
    Prisma.sql`(NOT a.herda_permissoes AND EXISTS (SELECT 1 FROM permissoes_arquivo p WHERE p.empresa_id = a.empresa_id AND p.arquivo_id = a.id AND (${Prisma.join(alcance, ' OR ')})))`,
  ];
  if (pastasVisiveis.length > 0) acessos.push(Prisma.sql`(a.herda_permissoes AND a.pasta_id IN (${Prisma.join([...pastasVisiveis])}))`);
  return Prisma.sql`(${Prisma.join(acessos, ' OR ')})`;
}

const PREFIXO_MIME = { [CategoriaArquivo.PDF]: 'application/pdf%', [CategoriaArquivo.IMAGEM]: 'image/%', [CategoriaArquivo.VIDEO]: 'video/%', [CategoriaArquivo.TEXTO]: 'text/%' } as const;

function condicoes(ctx: ContextoTransacao, f: FiltroArquivos): Prisma.Sql {
  const c = [Prisma.sql`a.empresa_id = ${ctx.empresaId}`, Prisma.sql`a.excluido_em IS NULL`];
  if (f.leitor) c.push(condicaoLeitor(f.leitor));
  if (f.pastaId !== undefined) c.push(Prisma.sql`a.pasta_id = ${f.pastaId}`);
  if (f.foraDasPastas !== undefined && f.foraDasPastas.length > 0) c.push(Prisma.sql`a.pasta_id NOT IN (${Prisma.join([...f.foraDasPastas])})`);
  if (f.busca !== undefined) c.push(Prisma.sql`(a.busca @@ websearch_to_tsquery('portuguese', unaccent(${f.busca})) OR ${contemSql(Prisma.sql`a.nome`, f.busca)})`);
  if (f.tipo === CategoriaArquivo.OUTRO) for (const p of Object.values(PREFIXO_MIME)) c.push(Prisma.sql`x.mime_real NOT LIKE ${p}`);
  else if (f.tipo !== undefined) c.push(Prisma.sql`x.mime_real LIKE ${PREFIXO_MIME[f.tipo]}`);
  if (f.autorId !== undefined) c.push(Prisma.sql`a.criado_por_id = ${f.autorId}`);
  if (f.criadoDe !== undefined) c.push(Prisma.sql`a.criado_em >= ${f.criadoDe}`);
  if (f.criadoAntesDe !== undefined) c.push(Prisma.sql`a.criado_em < ${f.criadoAntesDe}`);
  return Prisma.join(c, ' AND ');
}

const COLUNA_SQL: Record<ColunaArquivo, Prisma.Sql> = {
  nome: Prisma.sql`lower(a.nome)`,
  criado_em: Prisma.sql`a.criado_em`,
  atualizado_em: Prisma.sql`a.atualizado_em`,
  tamanho_bytes: Prisma.sql`x.tamanho_bytes`,
};

export class RepositorioArquivosPrisma implements RepositorioArquivos {
  async pastas(ctx: ContextoTransacao): Promise<PastaRegistro[]> {
    const linhas = await tx(ctx).pasta.findMany({ where: { excluido_em: null }, include: { criado_por: PESSOA, permissoes_pasta: { orderBy: { id: 'asc' } } } });
    return linhas.map((p) => ({
      id: p.id,
      nome: p.nome,
      pastaPaiId: p.pasta_pai_id,
      criadoPor: p.criado_por,
      herda: p.herda_permissoes,
      permissoes: p.permissoes_pasta.map(permissao),
      criadoEm: p.criado_em,
    }));
  }

  async criarPasta(ctx: ContextoTransacao, d: { nome: string; pastaPaiId: Id | null; criadoPorId: Id }): Promise<Id> {
    return (await tx(ctx).pasta.create({ data: { empresa_id: ctx.empresaId, nome: d.nome, pasta_pai_id: d.pastaPaiId, criado_por_id: d.criadoPorId }, select: { id: true } })).id;
  }

  async atualizarPasta(ctx: ContextoTransacao, id: Id, d: { nome: string; pastaPaiId: Id | null }): Promise<void> {
    await tx(ctx).pasta.updateMany({ where: { id }, data: { nome: d.nome, pasta_pai_id: d.pastaPaiId } });
  }

  async permissoesPasta(ctx: ContextoTransacao, id: Id, herda: boolean, permissoes: readonly PermissaoArquivoDto[]): Promise<void> {
    await tx(ctx).pasta.updateMany({ where: { id }, data: { herda_permissoes: herda } });
    await tx(ctx).permissaoPasta.deleteMany({ where: { pasta_id: id } });
    await tx(ctx).permissaoPasta.createMany({ data: permissoes.map((p) => ({ empresa_id: ctx.empresaId, pasta_id: id, ...colunasPermissao(p) })) });
  }

  async listar(ctx: ContextoTransacao, f: FiltroArquivos, o: { coluna: ColunaArquivo; direcao: Direcao }, p: PaginacaoEntrada | null): Promise<PaginaRegistros<ArquivoRegistro>> {
    const de = Prisma.sql`
        FROM arquivos a
        JOIN versoes_arquivo v ON v.empresa_id = a.empresa_id AND v.arquivo_id = a.id AND v.numero = a.versao_atual
        JOIN anexos x ON x.empresa_id = v.empresa_id AND x.id = v.anexo_id
       WHERE ${condicoes(ctx, f)}`;
    const direcao = o.direcao === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const corte = p === null ? Prisma.empty : Prisma.sql`LIMIT ${p.por_pagina} OFFSET ${deslocamento(p)}`;
    const ids = (await tx(ctx).$queryRaw<{ id: Id }[]>`SELECT a.id ${de} ORDER BY ${COLUNA_SQL[o.coluna]} ${direcao}, a.id ASC ${corte}`).map((l) => l.id);
    const total = p === null ? ids.length : ((await tx(ctx).$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${de}`)[0]?.total ?? 0);
    const linhas = await tx(ctx).arquivo.findMany({ where: { id: { in: ids } }, include: incluirArquivo });
    return { itens: naOrdem(ids, linhas.map(arquivo)), total };
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<ArquivoRegistro | null> {
    const a = await tx(ctx).arquivo.findFirst({ where: { id, excluido_em: null }, include: incluirArquivo });
    return a && arquivo(a);
  }

  async buscarPorNome(ctx: ContextoTransacao, pastaId: Id, nome: string): Promise<ArquivoRegistro | null> {
    // `lower()` como no índice único; o `insensitive` do Prisma trataria `_` e `%` como curingas.
    const [achado] = await tx(ctx).$queryRaw<{ id: Id }[]>`
      SELECT id FROM arquivos WHERE empresa_id = ${ctx.empresaId} AND pasta_id = ${pastaId} AND lower(nome) = lower(${nome}) AND excluido_em IS NULL`;
    return achado ? this.buscar(ctx, achado.id) : null;
  }

  async criar(ctx: ContextoTransacao, d: { nome: string; pastaId: Id; criadoPorId: Id; anexoId: Id; texto: string | null }): Promise<Id> {
    const { id } = await tx(ctx).arquivo.create({
      data: { empresa_id: ctx.empresaId, nome: d.nome, pasta_id: d.pastaId, criado_por_id: d.criadoPorId, texto_extraido: d.texto },
      select: { id: true },
    });
    await tx(ctx).versaoArquivo.create({ data: { empresa_id: ctx.empresaId, arquivo_id: id, anexo_id: d.anexoId, numero: 1, enviado_por_id: d.criadoPorId } });
    return id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, d: { nome: string; pastaId: Id }): Promise<void> {
    await tx(ctx).arquivo.updateMany({ where: { id }, data: { nome: d.nome, pasta_id: d.pastaId } });
  }

  async permissoesArquivo(ctx: ContextoTransacao, id: Id, herda: boolean, permissoes: readonly PermissaoArquivoDto[]): Promise<void> {
    await tx(ctx).arquivo.updateMany({ where: { id }, data: { herda_permissoes: herda } });
    await tx(ctx).permissaoArquivo.deleteMany({ where: { arquivo_id: id } });
    await tx(ctx).permissaoArquivo.createMany({ data: permissoes.map((p) => ({ empresa_id: ctx.empresaId, arquivo_id: id, ...colunasPermissao(p) })) });
  }

  async novaVersao(ctx: ContextoTransacao, id: Id, v: NovaVersao): Promise<boolean> {
    // O UPDATE condicional serializa envios simultâneos do mesmo arquivo.
    const { count } = await tx(ctx).arquivo.updateMany({ where: { id, versao_atual: v.numero - 1, excluido_em: null }, data: { versao_atual: v.numero, texto_extraido: v.texto } });
    if (count === 0) return false;
    await tx(ctx).versaoArquivo.create({
      data: { empresa_id: ctx.empresaId, arquivo_id: id, anexo_id: v.anexoId, numero: v.numero, enviado_por_id: v.enviadoPorId, restaurada_de_numero: v.restauradaDe },
    });
    return true;
  }

  async versoes(ctx: ContextoTransacao, id: Id): Promise<VersaoRegistro[]> {
    return (await tx(ctx).versaoArquivo.findMany({ where: { arquivo_id: id }, include: incluirVersao, orderBy: { numero: 'desc' } })).map(versao);
  }

  async beneficiariosExistem(ctx: ContextoTransacao, permissoes: readonly PermissaoArquivoDto[]): Promise<boolean> {
    const ids = (b: BeneficiarioArquivo): Id[] => permissoes.flatMap((p) => idDe(p, b) ?? []);
    const usuarios = ids(BeneficiarioArquivo.USUARIO);
    const departamentos = ids(BeneficiarioArquivo.DEPARTAMENTO);
    const cargos = ids(BeneficiarioArquivo.CARGO);
    const segmentos = ids(BeneficiarioArquivo.SEGMENTO);
    return (
      (await tx(ctx).usuario.count({ where: { id: { in: usuarios } } })) === usuarios.length &&
      (await tx(ctx).departamento.count({ where: { id: { in: departamentos } } })) === departamentos.length &&
      (await tx(ctx).cargo.count({ where: { id: { in: cargos } } })) === cargos.length &&
      (await tx(ctx).segmento.count({ where: { id: { in: segmentos } } })) === segmentos.length
    );
  }

  async registrarDownload(ctx: ContextoTransacao, arquivoId: Id, versaoId: Id, usuarioId: Id): Promise<void> {
    await tx(ctx).downloadArquivo.create({ data: { empresa_id: ctx.empresaId, arquivo_id: arquivoId, versao_id: versaoId, usuario_id: usuarioId } });
  }

  async downloads(ctx: ContextoTransacao, arquivoId: Id, p: PaginacaoEntrada): Promise<PaginaRegistros<DownloadArquivoDto>> {
    const where = { arquivo_id: arquivoId };
    const total = await tx(ctx).downloadArquivo.count({ where });
    const linhas = await tx(ctx).downloadArquivo.findMany({
      where,
      include: { usuario: PESSOA, versao: { select: { numero: true } } },
      orderBy: { id: 'desc' },
      skip: deslocamento(p),
      take: p.por_pagina,
    });
    return { itens: linhas.map((l) => ({ usuario: l.usuario, versao: l.versao.numero, criado_em: l.criado_em.toISOString() })), total };
  }

  async criarLink(ctx: ContextoTransacao, d: { arquivoId: Id; versaoId: Id; usuarioId: Id; tokenHash: string; expiraEm: Date }): Promise<void> {
    await tx(ctx).linkDownload.create({
      data: { empresa_id: ctx.empresaId, arquivo_id: d.arquivoId, versao_id: d.versaoId, usuario_id: d.usuarioId, token_hash: d.tokenHash, expira_em: d.expiraEm },
    });
  }

  async buscarLink(ctx: ContextoTransacao, tokenHash: string): Promise<LinkRegistro | null> {
    const l = await tx(ctx).linkDownload.findFirst({ where: { token_hash: tokenHash }, include: { versao: { select: { numero: true } } } });
    return l && { id: l.id, arquivoId: l.arquivo_id, versaoNumero: l.versao.numero, usuarioId: l.usuario_id, expiraEm: l.expira_em, revogadoEm: l.revogado_em };
  }

  async marcarLinkUsado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).linkDownload.updateMany({ where: { id }, data: { usado_em: quando } });
  }

  async excluirPastas(ctx: ContextoTransacao, ids: readonly Id[], quando: Date): Promise<void> {
    await tx(ctx).arquivo.updateMany({ where: { pasta_id: { in: [...ids] }, excluido_em: null }, data: { excluido_em: quando } });
    await tx(ctx).pasta.updateMany({ where: { id: { in: [...ids] }, excluido_em: null }, data: { excluido_em: quando } });
  }

  async excluirArquivo(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).arquivo.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async criarItemLixeira(ctx: ContextoTransacao, d: { tipo: TipoItemLixeira; itemId: Id; excluidoPorId: Id; expurgarEm: Date }): Promise<void> {
    const alvo = d.tipo === TipoItemLixeira.PASTA ? { pasta_id: d.itemId } : { arquivo_id: d.itemId };
    await tx(ctx).lixeira.create({ data: { empresa_id: ctx.empresaId, ...alvo, excluido_por_id: d.excluidoPorId, expurgar_em: d.expurgarEm } });
  }

  async lixeira(ctx: ContextoTransacao, excluidoPorId: Id | null, p: PaginacaoEntrada): Promise<PaginaRegistros<ItemLixeiraRegistro>> {
    const where = { restaurado_em: null, ...(excluidoPorId === null ? {} : { excluido_por_id: excluidoPorId }) };
    const total = await tx(ctx).lixeira.count({ where });
    const linhas = await tx(ctx).lixeira.findMany({ where, include: incluirItem, orderBy: { id: 'desc' }, skip: deslocamento(p), take: p.por_pagina });
    return { itens: linhas.map(itemLixeira), total };
  }

  async buscarItemLixeira(ctx: ContextoTransacao, id: Id): Promise<ItemLixeiraRegistro | null> {
    const l = await tx(ctx).lixeira.findFirst({ where: { id, restaurado_em: null }, include: incluirItem });
    return l && itemLixeira(l);
  }

  /** Pastas excluídas junto com o item (mesmo instante), a começar por ele. */
  private async excluidasJunto(ctx: ContextoTransacao, item: ItemLixeiraRegistro): Promise<Id[]> {
    const ids = [item.itemId];
    let nivel = ids;
    while (nivel.length > 0) {
      nivel = (await tx(ctx).pasta.findMany({ where: { pasta_pai_id: { in: nivel }, excluido_em: item.excluidoEm }, select: { id: true } })).map((p) => p.id);
      ids.push(...nivel);
    }
    return ids;
  }

  private async arquivosDoItem(ctx: ContextoTransacao, item: ItemLixeiraRegistro): Promise<Prisma.ArquivoWhereInput> {
    return item.tipo === TipoItemLixeira.ARQUIVO ? { id: item.itemId } : { pasta_id: { in: await this.excluidasJunto(ctx, item) }, excluido_em: item.excluidoEm };
  }

  async restaurar(ctx: ContextoTransacao, item: ItemLixeiraRegistro, quando: Date): Promise<void> {
    await tx(ctx).arquivo.updateMany({ where: await this.arquivosDoItem(ctx, item), data: { excluido_em: null } });
    if (item.tipo === TipoItemLixeira.PASTA) await tx(ctx).pasta.updateMany({ where: { id: { in: await this.excluidasJunto(ctx, item) } }, data: { excluido_em: null } });
    await tx(ctx).lixeira.updateMany({ where: { id: item.id }, data: { restaurado_em: quando } });
  }

  async aExpurgar(ctx: ContextoTransacao, agora: Date, limite: number): Promise<ItemLixeiraRegistro[]> {
    return (await tx(ctx).lixeira.findMany({ where: { restaurado_em: null, expurgar_em: { lte: agora } }, include: incluirItem, orderBy: { expurgar_em: 'asc' }, take: limite })).map(itemLixeira);
  }

  async expurgar(ctx: ContextoTransacao, item: ItemLixeiraRegistro): Promise<{ id: Id; chave: string }[]> {
    const where = await this.arquivosDoItem(ctx, item);
    const anexos = await tx(ctx).anexo.findMany({ where: { excluido_em: null, versoes_arquivo: { some: { arquivo: where } } }, select: { id: true, chave_armazenamento: true } });
    await tx(ctx).arquivo.updateMany({ where, data: { texto_extraido: null } });
    await tx(ctx).lixeira.deleteMany({ where: { id: item.id } });
    return anexos.map((a) => ({ id: a.id, chave: a.chave_armazenamento }));
  }
}
