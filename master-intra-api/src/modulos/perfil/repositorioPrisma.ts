import {
  contatoPerfilSchema,
  dadosItemCurriculoSchema,
  dadosPessoaisSchema,
  SituacaoUsuario,
  StatusAntivirus,
  type DadosItemCurriculo,
  type EscopoConcessaoFicha,
  type Id,
  type PrivacidadePerfilDto,
  type SugestaoEtiquetaDto,
  type TalentoDto,
  type TipoEtiqueta,
} from '@master-intra/contratos';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  CamposCifrados,
  ConcessaoRegistro,
  DadosPerfilRegistro,
  FiltroTalentos,
  ItemCurriculoRegistro,
  NoOrganogramaRegistro,
  PessoaRegistro,
  RepositorioFichaMedica,
  RepositorioPerfil,
} from './ports.js';

const tx = obterClienteTransacao;
const camposCifradosSchema = z.record(z.string(), z.string());
const PRIVACIDADE_PADRAO: PrivacidadePerfilDto = {
  exibir_aniversario: true,
  exibir_tempo_casa: true,
  exibir_telefone: true,
  exibir_email: true,
  exibir_curriculo: true,
};

/** Colaborador ativo = não inativo, não desligado e não anonimizado. */
const ATIVO = { situacao: { not: SituacaoUsuario.INATIVO }, desligado_em: null, anonimizado_em: null } satisfies Prisma.UsuarioWhereInput;

const like = (termo: string): string => `%${termo.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const selecaoNo = {
  id: true,
  nome: true,
  superior_id: true,
  cargo: { select: { nome: true } },
  departamento: { select: { nome: true } },
  _count: { select: { subordinados: { where: ATIVO } } },
} satisfies Prisma.UsuarioSelect;

type LinhaNo = Prisma.UsuarioGetPayload<{ select: typeof selecaoNo }>;

function no(l: LinhaNo): NoOrganogramaRegistro {
  return {
    id: l.id,
    nome: l.nome,
    superiorId: l.superior_id,
    cargo: l.cargo?.nome ?? null,
    departamento: l.departamento?.nome ?? null,
    subordinadosTotal: l._count.subordinados,
  };
}

function itemCurriculo(l: { id: number; usuario_id: number; tipo: ItemCurriculoRegistro['tipo']; ordem: number; dados: Prisma.JsonValue; atualizado_em: Date }): ItemCurriculoRegistro | null {
  const dados = dadosItemCurriculoSchema.safeParse(l.dados);
  return dados.success ? { id: l.id, usuarioId: l.usuario_id, tipo: l.tipo, ordem: l.ordem, dados: dados.data, atualizadoEm: l.atualizado_em } : null;
}

function jsonItem(dados: DadosItemCurriculo): Prisma.InputJsonValue {
  return paraJson(dados) as Prisma.InputJsonValue;
}

/** Bytes ↔ mapa de campos cifrados (cada valor já é texto cifrado por `CifraCampos`). */
function paraBytes(campos: CamposCifrados): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(JSON.stringify(campos));
}

function deBytes(bytes: Uint8Array): CamposCifrados {
  try {
    const r = camposCifradosSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
    return r.success ? r.data : {};
  } catch {
    return {};
  }
}

export class RepositorioPerfilPrisma implements RepositorioPerfil {
  async pessoa(ctx: ContextoTransacao, id: Id): Promise<PessoaRegistro | null> {
    const u = await tx(ctx).usuario.findFirst({
      where: { id, anonimizado_em: null },
      select: {
        id: true,
        nome: true,
        email: true,
        situacao: true,
        desligado_em: true,
        externo: true,
        nascimento: true,
        admissao: true,
        ramal: true,
        telefone: true,
        avatar_chave: true,
        superior: { select: { id: true, nome: true } },
        cargo: { select: { id: true, nome: true } },
        departamento: { select: { id: true, nome: true } },
        unidade: { select: { id: true, nome: true } },
      },
    });
    if (!u) return null;
    return {
      id: u.id,
      nome: u.nome,
      email: u.email,
      ativo: u.situacao !== SituacaoUsuario.INATIVO && u.desligado_em === null,
      externo: u.externo,
      nascimento: u.nascimento,
      admissao: u.admissao,
      ramal: u.ramal,
      telefone: u.telefone,
      avatarChave: u.avatar_chave,
      superior: u.superior,
      cargo: u.cargo,
      departamento: u.departamento,
      unidade: u.unidade,
    };
  }

  async dadosPerfil(ctx: ContextoTransacao, usuarioId: Id): Promise<DadosPerfilRegistro> {
    const l = await tx(ctx).perfilDadosPessoais.findFirst({ where: { usuario_id: usuarioId } });
    if (!l) return { dadosPessoais: {}, contato: {} };
    const dp = dadosPessoaisSchema.safeParse(l.dados_pessoais ?? {});
    const ct = contatoPerfilSchema.safeParse(l.contato ?? {});
    return {
      dadosPessoais: { ...(dp.success ? dp.data : {}), apelido: l.apelido, sobre: l.sobre, linkedin_url: l.linkedin_url, cidade: l.cidade, uf: l.uf },
      contato: ct.success ? ct.data : {},
    };
  }

  async salvarDadosPerfil(ctx: ContextoTransacao, usuarioId: Id, dados: DadosPerfilRegistro): Promise<void> {
    const dp = dados.dadosPessoais;
    const valores = {
      apelido: dp.apelido ?? null,
      sobre: dp.sobre ?? null,
      linkedin_url: dp.linkedin_url ?? null,
      cidade: dp.cidade ?? null,
      uf: dp.uf ?? null,
      dados_pessoais: paraJson(dp) as Prisma.InputJsonValue,
      contato: paraJson(dados.contato) as Prisma.InputJsonValue,
    };
    await tx(ctx).perfilDadosPessoais.upsert({
      where: { empresa_id_usuario_id: { empresa_id: ctx.empresaId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, usuario_id: usuarioId, ...valores },
      update: valores,
    });
  }

  async privacidade(ctx: ContextoTransacao, usuarioId: Id): Promise<PrivacidadePerfilDto> {
    const l = await tx(ctx).preferenciaPrivacidade.findFirst({ where: { usuario_id: usuarioId } });
    if (!l) return { ...PRIVACIDADE_PADRAO };
    return {
      exibir_aniversario: l.exibir_aniversario,
      exibir_tempo_casa: l.exibir_tempo_casa,
      exibir_telefone: l.exibir_telefone,
      exibir_email: l.exibir_email,
      exibir_curriculo: l.exibir_curriculo,
    };
  }

  async salvarPrivacidade(ctx: ContextoTransacao, usuarioId: Id, p: PrivacidadePerfilDto): Promise<void> {
    await tx(ctx).preferenciaPrivacidade.upsert({
      where: { empresa_id_usuario_id: { empresa_id: ctx.empresaId, usuario_id: usuarioId } },
      create: { empresa_id: ctx.empresaId, usuario_id: usuarioId, ...p },
      update: p,
    });
  }

  async etiquetas(ctx: ContextoTransacao, usuarioId: Id): Promise<{ tipo: TipoEtiqueta; nome: string }[]> {
    const linhas = await tx(ctx).usuarioEtiqueta.findMany({
      where: { usuario_id: usuarioId },
      select: { etiqueta: { select: { tipo: true, nome: true } } },
      orderBy: { etiqueta: { nome: 'asc' } },
    });
    return linhas.map((l) => l.etiqueta);
  }

  async substituirEtiquetas(ctx: ContextoTransacao, usuarioId: Id, tipo: TipoEtiqueta, nomes: readonly string[]): Promise<void> {
    const c = tx(ctx);
    await c.usuarioEtiqueta.deleteMany({ where: { usuario_id: usuarioId, etiqueta: { tipo } } });
    for (const nome of nomes) {
      const etiqueta = await c.etiqueta.upsert({
        where: { empresa_id_tipo_nome: { empresa_id: ctx.empresaId, tipo, nome } },
        create: { empresa_id: ctx.empresaId, tipo, nome },
        update: {},
        select: { id: true },
      });
      await c.usuarioEtiqueta.create({ data: { empresa_id: ctx.empresaId, usuario_id: usuarioId, etiqueta_id: etiqueta.id } });
    }
  }

  async sugestoesEtiqueta(ctx: ContextoTransacao, tipo: TipoEtiqueta, departamentoId: Id | null, termo: string | undefined, limite: number): Promise<SugestaoEtiquetaDto[]> {
    const conds: Prisma.Sql[] = [Prisma.sql`e.tipo::text = ${tipo}`];
    if (departamentoId !== null) conds.push(Prisma.sql`u.departamento_id = ${departamentoId}`);
    if (termo) conds.push(Prisma.sql`unaccent(e.nome) ILIKE unaccent(${like(termo)})`);
    const linhas = await tx(ctx).$queryRaw<{ nome: string; total: bigint }[]>`
      SELECT e.nome, COUNT(ue.usuario_id) AS total
        FROM etiquetas e
        JOIN usuario_etiquetas ue ON ue.empresa_id = e.empresa_id AND ue.etiqueta_id = e.id
        JOIN usuarios u ON u.empresa_id = ue.empresa_id AND u.id = ue.usuario_id
       WHERE ${Prisma.join(conds, ' AND ')}
       GROUP BY e.nome
       ORDER BY total DESC, e.nome ASC
       LIMIT ${limite}`;
    return linhas.map((l) => ({ nome: l.nome, total: Number(l.total) }));
  }

  async curriculo(ctx: ContextoTransacao, usuarioId: Id): Promise<ItemCurriculoRegistro[]> {
    const linhas = await tx(ctx).itemCurriculo.findMany({ where: { usuario_id: usuarioId }, orderBy: [{ tipo: 'asc' }, { ordem: 'asc' }, { id: 'asc' }] });
    return linhas.map(itemCurriculo).filter((i): i is ItemCurriculoRegistro => i !== null);
  }

  async itemCurriculo(ctx: ContextoTransacao, id: Id): Promise<ItemCurriculoRegistro | null> {
    const l = await tx(ctx).itemCurriculo.findFirst({ where: { id } });
    return l ? itemCurriculo(l) : null;
  }

  async criarItemCurriculo(ctx: ContextoTransacao, usuarioId: Id, ordem: number, dados: DadosItemCurriculo): Promise<Id> {
    const l = await tx(ctx).itemCurriculo.create({
      data: { empresa_id: ctx.empresaId, usuario_id: usuarioId, tipo: dados.tipo, ordem, dados: jsonItem(dados) },
      select: { id: true },
    });
    return l.id;
  }

  async atualizarItemCurriculo(ctx: ContextoTransacao, id: Id, ordem: number, dados: DadosItemCurriculo): Promise<void> {
    await tx(ctx).itemCurriculo.updateMany({ where: { id }, data: { ordem, dados: jsonItem(dados) } });
  }

  async excluirItemCurriculo(ctx: ContextoTransacao, id: Id): Promise<void> {
    await tx(ctx).itemCurriculo.deleteMany({ where: { id } });
  }

  async anexoDoUsuario(ctx: ContextoTransacao, anexoId: Id, usuarioId: Id): Promise<{ mime: string } | null> {
    const a = await tx(ctx).anexo.findFirst({
      where: { id: anexoId, enviado_por_id: usuarioId, excluido_em: null, status_antivirus: { in: [StatusAntivirus.LIMPO, StatusAntivirus.NAO_VERIFICADO] } },
      select: { mime_real: true },
    });
    return a ? { mime: a.mime_real } : null;
  }

  async no(ctx: ContextoTransacao, id: Id): Promise<NoOrganogramaRegistro | null> {
    const l = await tx(ctx).usuario.findFirst({ where: { id, ...ATIVO }, select: selecaoNo });
    return l ? no(l) : null;
  }

  async subordinados(ctx: ContextoTransacao, superiorId: Id): Promise<NoOrganogramaRegistro[]> {
    const linhas = await tx(ctx).usuario.findMany({ where: { superior_id: superiorId, ...ATIVO }, select: selecaoNo, orderBy: { nome: 'asc' } });
    return linhas.map(no);
  }

  async buscarPessoas(ctx: ContextoTransacao, termo: string, limite: number): Promise<NoOrganogramaRegistro[]> {
    const linhas = await tx(ctx).usuario.findMany({
      where: {
        ...ATIVO,
        externo: false,
        OR: [
          { nome: { contains: termo, mode: 'insensitive' } },
          { cargo: { nome: { contains: termo, mode: 'insensitive' } } },
          { departamento: { nome: { contains: termo, mode: 'insensitive' } } },
        ],
      },
      select: selecaoNo,
      orderBy: { nome: 'asc' },
      take: limite,
    });
    return linhas.map(no);
  }

  async buscarTalentos(ctx: ContextoTransacao, f: FiltroTalentos): Promise<PaginaRegistros<TalentoDto>> {
    const conds: Prisma.UsuarioWhereInput[] = [ATIVO, { externo: false }];
    if (f.habilidade) conds.push({ usuario_etiquetas: { some: { etiqueta: { tipo: 'HABILIDADE', nome: { contains: f.habilidade, mode: 'insensitive' } } } } });
    if (f.formacao) conds.push({ itens_curriculo: { some: { tipo: 'FORMACAO', dados: { path: ['curso'], string_contains: f.formacao } } } });
    if (f.experiencia) conds.push({ itens_curriculo: { some: { tipo: 'EXPERIENCIA', dados: { path: ['cargo'], string_contains: f.experiencia } } } });
    const where: Prisma.UsuarioWhereInput = { AND: conds };
    const c = tx(ctx);
    const [total, linhas] = await Promise.all([
      c.usuario.count({ where }),
      c.usuario.findMany({
        where,
        select: {
          id: true,
          nome: true,
          cargo: { select: { nome: true } },
          departamento: { select: { nome: true } },
          usuario_etiquetas: { where: { etiqueta: { tipo: 'HABILIDADE' } }, select: { etiqueta: { select: { nome: true } } } },
        },
        orderBy: { nome: 'asc' },
        skip: deslocamento(f),
        take: f.por_pagina,
      }),
    ]);
    return {
      total,
      itens: linhas.map((l) => ({
        id: l.id,
        nome: l.nome,
        cargo: l.cargo?.nome ?? null,
        departamento: l.departamento?.nome ?? null,
        habilidades: l.usuario_etiquetas.map((e) => e.etiqueta.nome),
      })),
    };
  }

  async ativos(ctx: ContextoTransacao, departamentoIds: readonly Id[]): Promise<Id[]> {
    const linhas = await tx(ctx).usuario.findMany({
      where: { ...ATIVO, externo: false, ...(departamentoIds.length > 0 ? { departamento_id: { in: [...departamentoIds] } } : {}) },
      select: { id: true },
    });
    return linhas.map((l) => l.id);
  }
}

/**
 * Ficha médica: a RLS (000200) já limita as linhas ao titular ou a autorizado com
 * concessão válida; aqui a regra é reforçada explicitamente (defesa em profundidade).
 */
export class RepositorioFichaMedicaPrisma implements RepositorioFichaMedica {
  async ficha(ctx: ContextoTransacao, titularId: Id): Promise<{ id: Id; campos: CamposCifrados; atualizadoEm: Date } | null> {
    const l = await tx(ctx).fichaMedica.findFirst({ where: { usuario_id: titularId } });
    return l ? { id: l.id, campos: deBytes(l.dados_cifrados), atualizadoEm: l.atualizado_em } : null;
  }

  async salvarFicha(ctx: ContextoTransacao, titularId: Id, campos: CamposCifrados): Promise<Id> {
    const l = await tx(ctx).fichaMedica.upsert({
      where: { empresa_id_usuario_id: { empresa_id: ctx.empresaId, usuario_id: titularId } },
      create: { empresa_id: ctx.empresaId, usuario_id: titularId, dados_cifrados: paraBytes(campos) },
      update: { dados_cifrados: paraBytes(campos) },
      select: { id: true },
    });
    return l.id;
  }

  async contatos(ctx: ContextoTransacao, titularId: Id): Promise<CamposCifrados[]> {
    const linhas = await tx(ctx).contatoEmergencia.findMany({ where: { usuario_id: titularId }, orderBy: [{ ordem: 'asc' }, { id: 'asc' }] });
    return linhas.map((l) => deBytes(l.dados_cifrados));
  }

  async substituirContatos(ctx: ContextoTransacao, titularId: Id, contatos: readonly CamposCifrados[]): Promise<void> {
    const c = tx(ctx);
    await c.contatoEmergencia.deleteMany({ where: { usuario_id: titularId } });
    if (contatos.length > 0)
      await c.contatoEmergencia.createMany({
        data: contatos.map((campos, ordem) => ({ empresa_id: ctx.empresaId, usuario_id: titularId, dados_cifrados: paraBytes(campos), ordem })),
      });
  }

  async concessaoVigente(ctx: ContextoTransacao, titularId: Id, autorizadoId: Id, agora: Date): Promise<EscopoConcessaoFicha | null> {
    const l = await tx(ctx).autorizacaoFichaMedica.findFirst({
      where: {
        titular_id: titularId,
        autorizado_id: autorizadoId,
        revogado_em: null,
        OR: [{ expira_em: null }, { expira_em: { gt: agora } }],
        titular: ATIVO,
        autorizado: ATIVO,
      },
      select: { escopo: true },
      orderBy: { concedido_em: 'desc' },
    });
    return l?.escopo ?? null;
  }

  private static readonly selecao = {
    id: true,
    titular_id: true,
    escopo: true,
    concedido_em: true,
    expira_em: true,
    revogado_em: true,
    autorizado: { select: { id: true, nome: true } },
  } satisfies Prisma.AutorizacaoFichaMedicaSelect;

  private static registro(l: Prisma.AutorizacaoFichaMedicaGetPayload<{ select: typeof RepositorioFichaMedicaPrisma.selecao }>): ConcessaoRegistro {
    return { id: l.id, titularId: l.titular_id, autorizado: l.autorizado, escopo: l.escopo, concedidoEm: l.concedido_em, expiraEm: l.expira_em, revogadoEm: l.revogado_em };
  }

  async concessoes(ctx: ContextoTransacao, titularId: Id): Promise<ConcessaoRegistro[]> {
    const linhas = await tx(ctx).autorizacaoFichaMedica.findMany({
      where: { titular_id: titularId },
      select: RepositorioFichaMedicaPrisma.selecao,
      orderBy: { concedido_em: 'desc' },
    });
    return linhas.map((l) => RepositorioFichaMedicaPrisma.registro(l));
  }

  async concessao(ctx: ContextoTransacao, id: Id): Promise<ConcessaoRegistro | null> {
    const l = await tx(ctx).autorizacaoFichaMedica.findFirst({ where: { id }, select: RepositorioFichaMedicaPrisma.selecao });
    return l ? RepositorioFichaMedicaPrisma.registro(l) : null;
  }

  async existeConcessaoAtiva(ctx: ContextoTransacao, titularId: Id, autorizadoId: Id, agora: Date): Promise<boolean> {
    return (await tx(ctx).autorizacaoFichaMedica.count({ where: { titular_id: titularId, autorizado_id: autorizadoId, revogado_em: null, OR: [{ expira_em: null }, { expira_em: { gt: agora } }] } })) > 0;
  }

  async criarConcessao(ctx: ContextoTransacao, d: { titularId: Id; autorizadoId: Id; escopo: EscopoConcessaoFicha; expiraEm: Date | null; concedidoEm: Date }): Promise<Id> {
    // Encerra concessões já expiradas do par: o índice parcial uq_autorizacoes_ficha_medica_titular_autorizado_ativa só considera revogado_em.
    await tx(ctx).autorizacaoFichaMedica.updateMany({
      where: { titular_id: d.titularId, autorizado_id: d.autorizadoId, revogado_em: null, expira_em: { lte: d.concedidoEm } },
      data: { revogado_em: d.concedidoEm },
    });
    const l = await tx(ctx).autorizacaoFichaMedica.create({
      data: { empresa_id: ctx.empresaId, titular_id: d.titularId, autorizado_id: d.autorizadoId, escopo: d.escopo, expira_em: d.expiraEm, concedido_em: d.concedidoEm },
      select: { id: true },
    });
    return l.id;
  }

  async revogarConcessao(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).autorizacaoFichaMedica.updateMany({ where: { id, revogado_em: null }, data: { revogado_em: quando } });
  }
}
