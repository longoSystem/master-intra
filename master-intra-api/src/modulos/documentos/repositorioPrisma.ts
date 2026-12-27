import type { Prisma } from '@prisma/client';
import type { Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  AssinaturaRegistro,
  DadosDocumento,
  DocumentoRegistro,
  FiltroDocumentos,
  NovaAssinatura,
  NovaVersao,
  RepositorioDocumentos,
  Signatario,
  VersaoRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const PESSOA = { select: { id: true, nome: true } } as const;

const incluir = {
  categoria: PESSOA,
  responsavel: PESSOA,
  documento_signatarios: { orderBy: { id: 'asc' } },
  versoes_documento: { orderBy: { numero: 'desc' }, take: 1 },
} satisfies Prisma.DocumentoInclude;
type Linha = Prisma.DocumentoGetPayload<{ include: typeof incluir }>;
type LinhaVersao = Linha['versoes_documento'][number];

const versao = (v: LinhaVersao): VersaoRegistro => ({
  id: v.id,
  numero: v.numero,
  formato: v.formato,
  corpoHtml: v.corpo_html,
  anexoId: v.anexo_id,
  hash: v.hash_sha256,
  publicadaEm: v.publicada_em,
});

function documento(l: Linha): DocumentoRegistro {
  const vigente = l.versoes_documento[0];
  if (!vigente) throw new Error(`Documento ${l.id} sem versão`);
  return {
    id: l.id,
    titulo: l.titulo,
    descricao: l.descricao,
    categoria: l.categoria,
    responsavel: l.responsavel,
    status: l.status,
    avisoObrigatorio: l.aviso_obrigatorio,
    prazoDias: l.prazo_dias,
    publicadoEm: l.publicado_em,
    signatarios: l.documento_signatarios.map((s) => ({ criterio: s.criterio, departamentoId: s.departamento_id, cargoId: s.cargo_id })),
    versao: versao(vigente),
  };
}

const incluirAssinatura = {
  documento: { select: { id: true, titulo: true } },
  versao: { select: { numero: true } },
  usuario: PESSOA,
} satisfies Prisma.AssinaturaInclude;
const assinatura = (a: Prisma.AssinaturaGetPayload<{ include: typeof incluirAssinatura }>): AssinaturaRegistro => ({
  documento: { id: a.documento.id, nome: a.documento.titulo },
  versaoId: a.versao_id,
  versaoNumero: a.versao.numero,
  signatario: a.usuario,
  assinadaEm: a.assinada_em,
  hashDocumento: a.hash_documento,
  codigoVerificacao: a.codigo_verificacao,
  desatualizada: a.desatualizada,
});

const colunas = (d: DadosDocumento) => ({
  titulo: d.titulo,
  descricao: d.descricao,
  categoria_id: d.categoriaId,
  responsavel_id: d.responsavelId,
  aviso_obrigatorio: d.avisoObrigatorio,
  prazo_dias: d.prazoDias,
});

export class RepositorioDocumentosPrisma implements RepositorioDocumentos {
  private async gravarSignatarios(ctx: ContextoTransacao, documentoId: Id, signatarios: readonly Signatario[]): Promise<void> {
    await tx(ctx).documentoSignatario.createMany({
      data: signatarios.map((s) => ({
        empresa_id: ctx.empresaId,
        documento_id: documentoId,
        criterio: s.criterio,
        departamento_id: s.departamentoId,
        cargo_id: s.cargoId,
      })),
    });
  }

  private async gravarVersao(ctx: ContextoTransacao, documentoId: Id, v: NovaVersao): Promise<void> {
    await tx(ctx).versaoDocumento.create({
      data: {
        empresa_id: ctx.empresaId,
        documento_id: documentoId,
        numero: v.numero,
        formato: v.formato,
        corpo_html: v.corpoHtml,
        anexo_id: v.anexoId,
        hash_sha256: v.hash,
        criado_por_id: v.criadoPorId,
        publicada_em: v.publicadaEm,
      },
    });
  }

  async criar(ctx: ContextoTransacao, dados: DadosDocumento, v: NovaVersao): Promise<Id> {
    const { id } = await tx(ctx).documento.create({
      data: { empresa_id: ctx.empresaId, ...colunas(dados), versao_atual: v.numero },
      select: { id: true },
    });
    await this.gravarSignatarios(ctx, id, dados.signatarios);
    await this.gravarVersao(ctx, id, v);
    return id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosDocumento): Promise<void> {
    await tx(ctx).documento.updateMany({ where: { id }, data: colunas(dados) });
    await tx(ctx).documentoSignatario.deleteMany({ where: { documento_id: id } });
    await this.gravarSignatarios(ctx, id, dados.signatarios);
  }

  async bloquear(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).$queryRaw`SELECT "id" FROM "documentos" WHERE "id" = ${id} FOR UPDATE`;
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<DocumentoRegistro | null> {
    const l = await tx(ctx).documento.findFirst({ where: { id, excluido_em: null }, include: incluir });
    return l ? documento(l) : null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroDocumentos): Promise<PaginaRegistros<DocumentoRegistro>> {
    const where: Prisma.DocumentoWhereInput = {
      excluido_em: null,
      ...(f.busca ? { titulo: { contains: f.busca, mode: 'insensitive' } } : {}),
      ...(f.categoria_id === undefined ? {} : { categoria_id: f.categoria_id }),
      ...(f.status === undefined ? {} : { status: f.status }),
    };
    const [linhas, total] = await Promise.all([
      tx(ctx).documento.findMany({ where, include: incluir, orderBy: [{ [f.ordenarPor]: f.direcao }, { id: 'desc' }], skip: deslocamento(f), take: f.por_pagina }),
      tx(ctx).documento.count({ where }),
    ]);
    return { itens: linhas.map(documento), total };
  }

  async publicados(ctx: ContextoTransacao): Promise<DocumentoRegistro[]> {
    const linhas = await tx(ctx).documento.findMany({
      where: { excluido_em: null, status: 'PUBLICADO' },
      include: incluir,
      orderBy: [{ publicado_em: 'desc' }, { id: 'desc' }],
    });
    return linhas.map(documento);
  }

  async versoes(ctx: ContextoTransacao, documentoId: Id): Promise<VersaoRegistro[]> {
    return (await tx(ctx).versaoDocumento.findMany({ where: { documento_id: documentoId }, orderBy: { numero: 'desc' } })).map(versao);
  }

  async novaVersao(ctx: ContextoTransacao, documentoId: Id, v: NovaVersao): Promise<void> {
    await this.gravarVersao(ctx, documentoId, v);
    await tx(ctx).documento.updateMany({ where: { id: documentoId }, data: { versao_atual: v.numero } });
  }

  async publicar(ctx: ContextoTransacao, documentoId: Id, versaoId: Id, em: Date): Promise<void> {
    await tx(ctx).versaoDocumento.updateMany({ where: { id: versaoId, publicada_em: null }, data: { publicada_em: em } });
    await tx(ctx).documento.updateMany({ where: { id: documentoId }, data: { status: 'PUBLICADO', publicado_em: em } });
  }

  async arquivar(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).documento.updateMany({ where: { id }, data: { status: 'ARQUIVADO' } });
  }

  async excluir(ctx: ContextoTransacao, id: Id, em: Date): Promise<void> {
    await tx(ctx).documento.updateMany({ where: { id }, data: { excluido_em: em } });
  }

  async registrarAbertura(ctx: ContextoTransacao, versaoId: Id, usuarioId: Id): Promise<void> {
    await tx(ctx).documentoAbertura.createMany({
      data: [{ empresa_id: ctx.empresaId, versao_id: versaoId, usuario_id: usuarioId }],
      skipDuplicates: true,
    });
  }

  async abertas(ctx: ContextoTransacao, usuarioId: Id, versoesIds: readonly Id[]): Promise<Set<Id>> {
    const linhas = await tx(ctx).documentoAbertura.findMany({ where: { usuario_id: usuarioId, versao_id: { in: [...versoesIds] } }, select: { versao_id: true } });
    return new Set(linhas.map((l) => l.versao_id));
  }

  async assinar(ctx: ContextoTransacao, a: NovaAssinatura): Promise<boolean> {
    const { count } = await tx(ctx).assinatura.createMany({
      data: [
        {
          empresa_id: ctx.empresaId,
          documento_id: a.documentoId,
          versao_id: a.versaoId,
          usuario_id: a.usuarioId,
          assinada_em: a.assinadaEm,
          ip_hash: a.ipHash,
          hash_documento: a.hashDocumento,
          codigo_verificacao: a.codigoVerificacao,
        },
      ],
      skipDuplicates: true,
    });
    return count > 0;
  }

  async assinaturas(ctx: ContextoTransacao, filtro: { documentosIds?: readonly Id[]; usuarioId?: Id }): Promise<AssinaturaRegistro[]> {
    const linhas = await tx(ctx).assinatura.findMany({
      where: {
        ...(filtro.documentosIds ? { documento_id: { in: [...filtro.documentosIds] } } : {}),
        ...(filtro.usuarioId === undefined ? {} : { usuario_id: filtro.usuarioId }),
      },
      include: incluirAssinatura,
      orderBy: [{ versao_id: 'desc' }, { id: 'desc' }],
    });
    return linhas.map(assinatura);
  }

  async assinaturaPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<AssinaturaRegistro | null> {
    const a = await tx(ctx).assinatura.findFirst({ where: { codigo_verificacao: codigo }, include: incluirAssinatura });
    return a ? assinatura(a) : null;
  }

  async desatualizarAssinaturas(ctx: ContextoTransacao, documentoId: Id, versaoVigenteId: Id, em: Date): Promise<number> {
    const { count } = await tx(ctx).assinatura.updateMany({
      where: { documento_id: documentoId, desatualizada: false, versao_id: { not: versaoVigenteId } },
      data: { desatualizada: true, desatualizada_em: em },
    });
    return count;
  }
}
