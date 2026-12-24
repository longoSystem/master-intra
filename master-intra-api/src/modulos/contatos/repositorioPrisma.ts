import { Prisma } from '@prisma/client';
import { dadosComplementaresSchema, type Id, type TipoContatoExterno } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { deslocamento, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type {
  CandidatoDuplicado,
  ColaboradorRegistro,
  ContatoAgendaRegistro,
  DadosContatoAgenda,
  FiltroAgenda,
  FiltroDiretorio,
  RepositorioAgenda,
  RepositorioDiretorio,
} from './ports.js';

const tx = obterClienteTransacao;
const ref = { select: { id: true, nome: true } } as const;

const SELECT_COLABORADOR = {
  id: true,
  nome: true,
  email: true,
  telefone: true,
  ramal: true,
  avatar_chave: true,
  nascimento: true,
  cargo: ref,
  departamento: ref,
  unidade: ref,
  superior: ref,
  preferencias_privacidade: { select: { exibir_email: true, exibir_telefone: true, exibir_aniversario: true } },
} satisfies Prisma.UsuarioSelect;

type LinhaColaborador = Prisma.UsuarioGetPayload<{ select: typeof SELECT_COLABORADOR }>;

function colaborador(u: LinhaColaborador): ColaboradorRegistro {
  const p = u.preferencias_privacidade;
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    telefone: u.telefone,
    ramal: u.ramal,
    avatarChave: u.avatar_chave,
    cargo: u.cargo,
    departamento: u.departamento,
    unidade: u.unidade,
    superior: u.superior,
    nascimento: u.nascimento,
    // Sem linha de preferências = padrão do schema (tudo visível).
    exibirEmail: p?.exibir_email ?? true,
    exibirTelefone: p?.exibir_telefone ?? true,
    exibirAniversario: p?.exibir_aniversario ?? true,
  };
}

const ATIVO: Prisma.UsuarioWhereInput = { situacao: 'ATIVO', externo: false, anonimizado_em: null, desligado_em: null };
const contem = (termo: string) => ({ contains: termo, mode: 'insensitive' as const });

export class RepositorioDiretorioPrisma implements RepositorioDiretorio {
  async listar(ctx: ContextoTransacao, f: FiltroDiretorio): Promise<PaginaRegistros<ColaboradorRegistro> & { letras: string[] }> {
    const escopo: Prisma.UsuarioWhereInput = {
      ...ATIVO,
      ...(f.escopo.departamentoId !== undefined ? { departamento_id: f.escopo.departamentoId } : {}),
      ...(f.escopo.unidadeId !== undefined ? { unidade_id: f.escopo.unidadeId } : {}),
    };
    const filtros: Prisma.UsuarioWhereInput[] = [escopo];
    if (f.letra) filtros.push({ nome: { startsWith: f.letra, mode: 'insensitive' } });
    if (f.nome) filtros.push({ nome: contem(f.nome) });
    // RN-CTT-01: busca por e-mail não revela quem o ocultou.
    if (f.email) filtros.push({ email: contem(f.email), OR: [{ preferencias_privacidade: null }, { preferencias_privacidade: { exibir_email: true } }] });
    if (f.palavraChave) {
      filtros.push({
        OR: [
          { nome: contem(f.palavraChave) },
          { cargo: { nome: contem(f.palavraChave) } },
          { departamento: { nome: contem(f.palavraChave) } },
          { usuario_etiquetas: { some: { etiqueta: { nome: contem(f.palavraChave) } } } },
        ],
      });
    }
    if (f.cargoId !== undefined) filtros.push({ cargo_id: f.cargoId });
    if (f.departamentoId !== undefined) filtros.push({ departamento_id: f.departamentoId });
    if (f.unidadeId !== undefined) filtros.push({ unidade_id: f.unidadeId });
    const where: Prisma.UsuarioWhereInput = { AND: filtros };
    const [linhas, total, letras] = await Promise.all([
      tx(ctx).usuario.findMany({ where, select: SELECT_COLABORADOR, orderBy: [{ nome: f.direcao }, { id: 'asc' }], skip: deslocamento(f), take: f.por_pagina }),
      tx(ctx).usuario.count({ where }),
      tx(ctx).$queryRaw<{ letra: string }[]>`
        SELECT DISTINCT upper(left(unaccent(u.nome), 1)) AS letra
          FROM usuarios u
         WHERE u.situacao = 'ATIVO' AND u.externo = false AND u.anonimizado_em IS NULL AND u.desligado_em IS NULL
           ${f.escopo.departamentoId !== undefined ? Prisma.sql`AND u.departamento_id = ${f.escopo.departamentoId}` : Prisma.empty}
           ${f.escopo.unidadeId !== undefined ? Prisma.sql`AND u.unidade_id = ${f.escopo.unidadeId}` : Prisma.empty}
         ORDER BY 1`,
    ]);
    return { itens: linhas.map(colaborador), total, letras: letras.map((l) => l.letra).filter((l) => /^[A-Z]$/.test(l)) };
  }

  async buscar(ctx: ContextoTransacao, usuarioId: Id): Promise<ColaboradorRegistro | null> {
    const u = await tx(ctx).usuario.findFirst({ where: { id: usuarioId, ...ATIVO }, select: SELECT_COLABORADOR });
    return u ? colaborador(u) : null;
  }
}

const SELECT_CONTATO = {
  id: true,
  tipo: true,
  nome: true,
  organizacao: true,
  cargo: true,
  email: true,
  telefone: true,
  celular: true,
  ramal: true,
  endereco: true,
  cidade: true,
  estado: true,
  observacoes: true,
  dados_complementares: true,
  finalidade_complementares: true,
  criado_em: true,
  atualizado_em: true,
  contato_etiquetas: { select: { nome: true }, orderBy: { nome: 'asc' } },
} satisfies Prisma.ContatoExternoSelect;

type LinhaContato = Prisma.ContatoExternoGetPayload<{ select: typeof SELECT_CONTATO }>;

function contato(c: LinhaContato): ContatoAgendaRegistro {
  const complementares = dadosComplementaresSchema.safeParse(c.dados_complementares);
  return {
    id: c.id,
    tipo: c.tipo,
    nome: c.nome,
    organizacao: c.organizacao,
    cargo: c.cargo,
    email: c.email,
    telefone: c.telefone,
    celular: c.celular,
    ramal: c.ramal,
    endereco: c.endereco,
    cidade: c.cidade,
    estado: c.estado,
    observacoes: c.observacoes,
    etiquetas: c.contato_etiquetas.map((e) => e.nome),
    dadosComplementares: c.dados_complementares !== null && complementares.success ? complementares.data : null,
    finalidadeComplementares: c.finalidade_complementares,
    criadoEm: c.criado_em,
    atualizadoEm: c.atualizado_em,
  };
}

function colunas(d: DadosContatoAgenda, chave: string) {
  return {
    tipo: d.tipo,
    nome: d.nome,
    organizacao: d.organizacao,
    cargo: d.cargo,
    email: d.email,
    telefone: d.telefone,
    celular: d.celular,
    ramal: d.ramal,
    endereco: d.endereco,
    cidade: d.cidade,
    estado: d.estado,
    observacoes: d.observacoes,
    dados_complementares: d.dadosComplementares ?? Prisma.DbNull,
    finalidade_complementares: d.finalidadeComplementares,
    chave_duplicidade: chave,
  };
}

export class RepositorioAgendaPrisma implements RepositorioAgenda {
  async criar(ctx: ContextoTransacao, dados: DadosContatoAgenda, chave: string): Promise<Id> {
    const c = await tx(ctx).contatoExterno.create({ data: { empresa_id: ctx.empresaId, ...colunas(dados, chave) }, select: { id: true } });
    if (dados.etiquetas.length > 0) {
      await tx(ctx).contatoEtiqueta.createMany({ data: dados.etiquetas.map((nome) => ({ empresa_id: ctx.empresaId, contato_id: c.id, nome })) });
    }
    return c.id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosContatoAgenda, chave: string): Promise<void> {
    await tx(ctx).contatoExterno.updateMany({ where: { id, excluido_em: null }, data: colunas(dados, chave) });
    await tx(ctx).contatoEtiqueta.deleteMany({ where: { contato_id: id } });
    if (dados.etiquetas.length > 0) {
      await tx(ctx).contatoEtiqueta.createMany({ data: dados.etiquetas.map((nome) => ({ empresa_id: ctx.empresaId, contato_id: id, nome })) });
    }
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<ContatoAgendaRegistro | null> {
    const c = await tx(ctx).contatoExterno.findFirst({ where: { id, excluido_em: null }, select: SELECT_CONTATO });
    return c ? contato(c) : null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroAgenda): Promise<PaginaRegistros<ContatoAgendaRegistro>> {
    const filtros: Prisma.ContatoExternoWhereInput[] = [{ excluido_em: null }];
    if (f.tipo) filtros.push({ tipo: f.tipo });
    if (f.letra) filtros.push({ nome: { startsWith: f.letra, mode: 'insensitive' } });
    if (f.busca) filtros.push({ OR: [{ nome: contem(f.busca) }, { organizacao: contem(f.busca) }, { email: contem(f.busca) }, { cargo: contem(f.busca) }] });
    if (f.etiqueta) filtros.push({ contato_etiquetas: { some: { nome: { equals: f.etiqueta, mode: 'insensitive' } } } });
    const where: Prisma.ContatoExternoWhereInput = { AND: filtros };
    const orderBy: Prisma.ContatoExternoOrderByWithRelationInput[] = [{ [f.ordenarPor]: f.direcao }, { id: 'asc' }];
    const [linhas, total] = await Promise.all([
      tx(ctx).contatoExterno.findMany({ where, select: SELECT_CONTATO, orderBy, skip: deslocamento(f), take: f.por_pagina }),
      tx(ctx).contatoExterno.count({ where }),
    ]);
    return { itens: linhas.map(contato), total };
  }

  async todos(ctx: ContextoTransacao, tipo?: TipoContatoExterno): Promise<ContatoAgendaRegistro[]> {
    const linhas = await tx(ctx).contatoExterno.findMany({ where: { excluido_em: null, ...(tipo ? { tipo } : {}) }, select: SELECT_CONTATO, orderBy: [{ nome: 'asc' }, { id: 'asc' }] });
    return linhas.map(contato);
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).contatoExterno.updateMany({ where: { id, excluido_em: null }, data: { excluido_em: quando } });
  }

  async candidatosDuplicidade(ctx: ContextoTransacao, emails: readonly string[], telefones: readonly string[]): Promise<CandidatoDuplicado[]> {
    const ou: Prisma.ContatoExternoWhereInput[] = [];
    if (emails.length > 0) ou.push({ email: { in: [...emails], mode: 'insensitive' } });
    if (telefones.length > 0) ou.push({ telefone: { in: [...telefones] } }, { celular: { in: [...telefones] } });
    if (ou.length === 0) return [];
    const linhas = await tx(ctx).contatoExterno.findMany({
      where: { excluido_em: null, OR: ou },
      select: { id: true, nome: true, email: true, telefone: true, celular: true },
      take: 20,
    });
    return linhas.map((l) => ({
      id: l.id,
      nome: l.nome,
      email: l.email?.toLowerCase() ?? null,
      telefones: [l.telefone, l.celular].filter((t): t is string => t !== null),
    }));
  }
}
