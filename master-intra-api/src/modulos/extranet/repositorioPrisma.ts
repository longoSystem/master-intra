import {
  calcularPaginacaoMeta,
  campoFormularioPublicoSchema,
  SituacaoUsuario,
  StatusPublicacao,
  StatusVaga,
  TipoConteudo,
  TipoDivulgacaoVaga,
  type AtualizarDenunciaEntrada,
  type CandidaturaPublicaEntrada,
  type CriarCompartilhamentoExternoEntrada,
  type DenunciaGestaoDto,
  type DenunciaPublicaDto,
  type Id,
  type ListarDenunciasQuery,
  type NoticiaResumoDto,
  type SalvarFormularioPublicoEntrada,
  type VagaDto,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { ErroConflito, ErroNaoEncontrado } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import type { FontePerfilVisibilidade, ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { leitorPode, type RepositorioConteudos } from '../comum/conteudos.js';
import type {
  CompartilhamentoExternoRegistro,
  ConviteExternoRegistro,
  FonteNoticiasExternas,
  FonteVagasPublicas,
  FormularioPublicoRegistro,
  RepositorioExtranet,
} from './ports.js';

const tx = obterClienteTransacao;
const camposArraySchema = z.array(campoFormularioPublicoSchema);
const DIA_MS = 86_400_000;

export class FonteVagasPublicasPrisma implements FonteVagasPublicas {
  async listarVagasExternas(ctx: ContextoTransacao): Promise<VagaDto[]> {
    const linhas = await tx(ctx).vaga.findMany({
      where: {
        excluido_em: null,
        status: StatusVaga.ABERTA,
        tipo_divulgacao: { in: [TipoDivulgacaoVaga.EXTERNA, TipoDivulgacaoVaga.AMBAS] },
      },
      include: { etapas: { orderBy: { ordem: 'asc' } } },
      orderBy: { publicada_em: 'desc' },
    });
    return linhas.map((v) => ({
      id: v.id,
      titulo: v.titulo,
      descricao_html: v.descricao_html,
      requisitos_html: v.requisitos_html,
      tipo_divulgacao: v.tipo_divulgacao,
      departamento_id: v.departamento_id,
      cargo_id: v.cargo_id,
      unidade_id: v.unidade_id,
      gestor_id: v.gestor_id,
      status: v.status,
      etapa_visivel_gestor_ordem: v.etapa_visivel_gestor_ordem,
      publicada_em: v.publicada_em?.toISOString() ?? null,
      encerrada_em: v.encerrada_em?.toISOString() ?? null,
      criado_em: v.criado_em.toISOString(),
      etapas: v.etapas.map((e) => ({
        id: e.id,
        vaga_id: e.vaga_id,
        nome: e.nome,
        ordem: e.ordem,
        sigilosa_gestor_atual: e.sigilosa_gestor_atual,
      })),
    }));
  }

  async registrarCandidaturaPublica(
    ctx: ContextoTransacao,
    vagaId: Id,
    entrada: CandidaturaPublicaEntrada,
    agora: Date,
  ): Promise<{ id: Id }> {
    const vaga = await tx(ctx).vaga.findFirst({
      where: {
        id: vagaId,
        excluido_em: null,
        status: StatusVaga.ABERTA,
        tipo_divulgacao: { in: [TipoDivulgacaoVaga.EXTERNA, TipoDivulgacaoVaga.AMBAS] },
      },
      include: { etapas: { orderBy: { ordem: 'asc' } } },
    });
    if (!vaga || vaga.etapas.length === 0) throw new ErroNaoEncontrado('Vaga externa não encontrada.');
    const primeiraEtapa = vaga.etapas[0]!;

    const candidato = await tx(ctx).candidato.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: entrada.nome,
        email: entrada.email.toLowerCase(),
        telefone: entrada.telefone ?? null,
        curriculo_resumo: entrada.curriculo_resumo ?? null,
        aceite_privacidade_em: agora,
        eliminar_em: new Date(agora.getTime() + 180 * DIA_MS),
      },
    });
    const cand = await tx(ctx).candidatura.create({
      data: {
        empresa_id: ctx.empresaId,
        vaga_id: vaga.id,
        etapa_id: primeiraEtapa.id,
        candidato_id: candidato.id,
        interna: false,
      },
    });
    return { id: cand.id };
  }
}

export class FonteNoticiasExternasPrisma implements FonteNoticiasExternas {
  constructor(
    private readonly conteudos: RepositorioConteudos,
    private readonly perfis: FontePerfilVisibilidade,
    private readonly visibilidade: ServicoVisibilidade,
  ) {}

  async listarNoticiasExternas(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<NoticiaResumoDto[]> {
    const detalhes = await tx(ctx).noticiaDetalhe.findMany({
      where: { externa: true },
      select: { conteudo_id: true, idioma: true, aprovacao_pendente: true },
    });
    if (detalhes.length === 0) return [];
    const mapaDet = new Map(detalhes.map((d) => [d.conteudo_id, d]));
    const perfil = await this.perfis.perfil(ctx, usuarioId);
    if (!perfil) return [];
    const pagina = await this.conteudos.listar(ctx, {
      tipo: TipoConteudo.NOTICIA,
      leitor: { perfil, incluirExpirados: false },
      agora,
      pagina: 1,
      por_pagina: 50,
      ordenarPor: 'publicado_em',
      direcao: 'desc',
    });
    return pagina.itens
      .filter((c) => mapaDet.has(c.id) && leitorPode(c, perfil, this.visibilidade, agora, false))
      .map((c) => ({
        id: c.id,
        titulo: c.titulo,
        resumo: c.resumo,
        autor: { id: c.autorId, nome: c.autorNome },
        categoria: c.categoriaId === null ? null : { id: c.categoriaId, nome: c.categoriaNome ?? '' },
        status: StatusPublicacao.PUBLICADO,
        aprovacao_pendente: mapaDet.get(c.id)?.aprovacao_pendente ?? false,
        idioma: mapaDet.get(c.id)?.idioma ?? 'pt-BR',
        destaque: c.destaque,
        possui_imagem: c.imagemChave !== null,
        publicado_em: c.publicadoEm?.toISOString() ?? null,
        total_comentarios: 0,
      }));
  }
}

export class RepositorioExtranetPrisma implements RepositorioExtranet {
  async criarConvite(
    ctx: ContextoTransacao,
    dados: { email: string; nome: string; perfilId: Id; tokenHash: string; expiraEm: Date; convidadoPorId: Id },
  ): Promise<ConviteExternoRegistro> {
    const c = await tx(ctx).conviteExterno.create({
      data: {
        empresa_id: ctx.empresaId,
        email: dados.email,
        nome: dados.nome,
        perfil_id: dados.perfilId,
        token_hash: dados.tokenHash,
        expira_em: dados.expiraEm,
        convidado_por_id: dados.convidadoPorId,
      },
    });
    return {
      id: c.id,
      email: c.email,
      nome: c.nome,
      perfilId: c.perfil_id,
      tokenHash: c.token_hash,
      expiraEm: c.expira_em,
      aceitoEm: c.aceito_em,
      criadoEm: c.criado_em,
    };
  }

  async buscarConvitePorTokenHash(ctx: ContextoTransacao, tokenHash: string): Promise<ConviteExternoRegistro | null> {
    const c = await tx(ctx).conviteExterno.findFirst({ where: { token_hash: tokenHash } });
    return c
      ? {
          id: c.id,
          email: c.email,
          nome: c.nome,
          perfilId: c.perfil_id,
          tokenHash: c.token_hash,
          expiraEm: c.expira_em,
          aceitoEm: c.aceito_em,
          criadoEm: c.criado_em,
        }
      : null;
  }

  async aceitarConviteEAtivarUsuario(
    ctx: ContextoTransacao,
    conviteId: Id,
    dadosUsuario: { email: string; nome: string; perfilId: Id; senhaHash: string; agora: Date },
  ): Promise<Id> {
    const existente = await tx(ctx).usuario.findFirst({ where: { email: dadosUsuario.email } });
    if (existente) throw new ErroConflito('Já existe usuário cadastrado com este e-mail.');

    const usuario = await tx(ctx).usuario.create({
      data: {
        empresa_id: ctx.empresaId,
        nome: dadosUsuario.nome,
        email: dadosUsuario.email,
        externo: true,
        ultimo_acesso_externo: dadosUsuario.agora,
        situacao: SituacaoUsuario.ATIVO,
      },
    });
    await tx(ctx).credencialUsuario.create({
      data: {
        empresa_id: ctx.empresaId,
        usuario_id: usuario.id,
        senha_hash: dadosUsuario.senhaHash,
      },
    });
    await tx(ctx).usuarioPerfil.create({
      data: {
        empresa_id: ctx.empresaId,
        usuario_id: usuario.id,
        perfil_id: dadosUsuario.perfilId,
      },
    });
    await tx(ctx).conviteExterno.update({
      where: { id: conviteId },
      data: { aceito_em: dadosUsuario.agora },
    });
    return usuario.id;
  }

  async expirarUsuariosExternosInativos(ctx: ContextoTransacao, limiteInatividade: Date): Promise<number> {
    const res = await tx(ctx).usuario.updateMany({
      where: {
        externo: true,
        situacao: SituacaoUsuario.ATIVO,
        OR: [
          { ultimo_acesso_externo: { lt: limiteInatividade } },
          { ultimo_acesso_externo: null, criado_em: { lt: limiteInatividade } },
        ],
      },
      data: { situacao: SituacaoUsuario.INATIVO },
    });
    return res.count;
  }

  private mapearComp(c: {
    id: Id;
    anexo_id: Id;
    titulo: string;
    perfil_id: Id | null;
    expira_em: Date | null;
    max_downloads: number | null;
    downloads: number;
    ativo: boolean;
    criado_em: Date;
  }): CompartilhamentoExternoRegistro {
    return {
      id: c.id,
      anexoId: c.anexo_id,
      titulo: c.titulo,
      perfilId: c.perfil_id,
      expiraEm: c.expira_em,
      maxDownloads: c.max_downloads,
      downloads: c.downloads,
      ativo: c.ativo,
      criadoEm: c.criado_em,
    };
  }

  async listarCompartilhamentos(ctx: ContextoTransacao, perfilIds?: readonly Id[]): Promise<CompartilhamentoExternoRegistro[]> {
    const linhas = await tx(ctx).compartilhamentoExterno.findMany({
      where: {
        ativo: true,
        ...(perfilIds ? { OR: [{ perfil_id: null }, { perfil_id: { in: [...perfilIds] } }] } : {}),
      },
      orderBy: { criado_em: 'desc' },
    });
    return linhas.map((c) => this.mapearComp(c));
  }

  async buscarCompartilhamento(ctx: ContextoTransacao, id: Id): Promise<CompartilhamentoExternoRegistro | null> {
    const c = await tx(ctx).compartilhamentoExterno.findFirst({ where: { id } });
    return c ? this.mapearComp(c) : null;
  }

  async criarCompartilhamento(
    ctx: ContextoTransacao,
    criadoPorId: Id,
    tokenHash: string,
    dados: CriarCompartilhamentoExternoEntrada,
  ): Promise<CompartilhamentoExternoRegistro> {
    const c = await tx(ctx).compartilhamentoExterno.create({
      data: {
        empresa_id: ctx.empresaId,
        anexo_id: dados.anexo_id,
        titulo: dados.titulo,
        perfil_id: dados.perfil_id ?? null,
        token_hash: tokenHash,
        expira_em: dados.expira_em ? new Date(dados.expira_em) : null,
        max_downloads: dados.max_downloads ?? null,
        criado_por_id: criadoPorId,
      },
    });
    return this.mapearComp(c);
  }

  async incrementarDownload(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    const comp = await tx(ctx).compartilhamentoExterno.findFirst({
      where: { id, ativo: true },
      select: { downloads: true, max_downloads: true },
    });
    if (!comp) return false;
    if (comp.max_downloads !== null && comp.downloads >= comp.max_downloads) return false;
    await tx(ctx).compartilhamentoExterno.update({ where: { id }, data: { downloads: { increment: 1 } } });
    return true;
  }

  private mapearForm(f: {
    id: Id;
    titulo: string;
    slug: string;
    descricao: string | null;
    campos_json: Prisma.JsonValue;
    ativo: boolean;
    expira_em: Date | null;
    criado_em: Date;
  }): FormularioPublicoRegistro {
    const parsed = camposArraySchema.safeParse(f.campos_json);
    return {
      id: f.id,
      titulo: f.titulo,
      slug: f.slug,
      descricao: f.descricao,
      campos: parsed.success ? parsed.data : [],
      ativo: f.ativo,
      expiraEm: f.expira_em,
      criadoEm: f.criado_em,
    };
  }

  async listarFormularios(ctx: ContextoTransacao): Promise<FormularioPublicoRegistro[]> {
    const linhas = await tx(ctx).formularioPublico.findMany({ where: { excluido_em: null }, orderBy: { criado_em: 'desc' } });
    return linhas.map((f) => this.mapearForm(f));
  }

  async buscarFormularioPorSlug(ctx: ContextoTransacao, slug: string): Promise<FormularioPublicoRegistro | null> {
    const f = await tx(ctx).formularioPublico.findFirst({ where: { slug, excluido_em: null } });
    return f ? this.mapearForm(f) : null;
  }

  async criarFormulario(ctx: ContextoTransacao, criadoPorId: Id, dados: SalvarFormularioPublicoEntrada): Promise<FormularioPublicoRegistro> {
    const f = await tx(ctx).formularioPublico.create({
      data: {
        empresa_id: ctx.empresaId,
        titulo: dados.titulo,
        slug: dados.slug,
        descricao: dados.descricao ?? null,
        campos_json: (paraJson(dados.campos) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        ativo: dados.ativo,
        expira_em: dados.expira_em ? new Date(dados.expira_em) : null,
        criado_por_id: criadoPorId,
      },
    });
    return this.mapearForm(f);
  }

  async registrarRespostaFormulario(
    ctx: ContextoTransacao,
    formularioId: Id,
    respostas: Record<string, unknown>,
    ipHash: string | null,
  ): Promise<Id> {
    const r = await tx(ctx).respostaFormularioPublico.create({
      data: {
        empresa_id: ctx.empresaId,
        formulario_id: formularioId,
        respostas_json: (paraJson(respostas) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        ip_hash: ipHash,
      },
    });
    return r.id;
  }

  async criarDenuncia(
    ctx: ContextoTransacao,
    protocolo: string,
    categoria: string,
    descricao: string,
    anexoId: Id | null,
  ): Promise<DenunciaPublicaDto> {
    const d = await tx(ctx).denuncia.create({
      data: {
        empresa_id: ctx.empresaId,
        protocolo,
        categoria,
        descricao,
        anexo_id: anexoId,
      },
    });
    return {
      protocolo: d.protocolo,
      categoria: d.categoria,
      status: d.status,
      resposta_publica: d.resposta_publica,
      criado_em: d.criado_em.toISOString(),
      atualizado_em: d.atualizado_em.toISOString(),
    };
  }

  async buscarDenunciaPorProtocolo(ctx: ContextoTransacao, protocolo: string): Promise<DenunciaPublicaDto | null> {
    const d = await tx(ctx).denuncia.findFirst({ where: { protocolo } });
    return d
      ? {
          protocolo: d.protocolo,
          categoria: d.categoria,
          status: d.status,
          resposta_publica: d.resposta_publica,
          criado_em: d.criado_em.toISOString(),
          atualizado_em: d.atualizado_em.toISOString(),
        }
      : null;
  }

  async listarDenuncias(ctx: ContextoTransacao, query: ListarDenunciasQuery): Promise<ResultadoPaginado<DenunciaGestaoDto>> {
    const where: Prisma.DenunciaWhereInput = { ...(query.status ? { status: query.status } : {}) };
    const [total, linhas] = await Promise.all([
      tx(ctx).denuncia.count({ where }),
      tx(ctx).denuncia.findMany({
        where,
        orderBy: { criado_em: 'desc' },
        skip: (query.pagina - 1) * query.por_pagina,
        take: query.por_pagina,
      }),
    ]);
    return {
      itens: linhas.map((d) => ({
        id: d.id,
        protocolo: d.protocolo,
        categoria: d.categoria,
        descricao: d.descricao,
        anexo_id: d.anexo_id,
        status: d.status,
        resposta_publica: d.resposta_publica,
        criado_em: d.criado_em.toISOString(),
        atualizado_em: d.atualizado_em.toISOString(),
      })),
      paginacao: calcularPaginacaoMeta(query, total),
    };
  }

  async atualizarDenuncia(ctx: ContextoTransacao, id: Id, dados: AtualizarDenunciaEntrada): Promise<DenunciaGestaoDto | null> {
    const d = await tx(ctx).denuncia.update({
      where: { id },
      data: {
        status: dados.status,
        ...(dados.resposta_publica !== undefined ? { resposta_publica: dados.resposta_publica } : {}),
      },
    });
    return {
      id: d.id,
      protocolo: d.protocolo,
      categoria: d.categoria,
      descricao: d.descricao,
      anexo_id: d.anexo_id,
      status: d.status,
      resposta_publica: d.resposta_publica,
      criado_em: d.criado_em.toISOString(),
      atualizado_em: d.atualizado_em.toISOString(),
    };
  }
}
