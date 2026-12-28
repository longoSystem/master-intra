import type { Prisma } from '@prisma/client';
import { SituacaoEmpresa, SituacaoUsuario, type Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type {
  AtualizacaoCredencial,
  ConfiguracaoLogin,
  CredencialAuth,
  ModuloAtivo,
  NovaSessao,
  RepositorioAuth,
  SessaoAuth,
  TermoVigente,
  TokenRecuperacao,
  UsuarioAuth,
} from './ports.js';

const SELECAO_USUARIO = {
  id: true,
  nome: true,
  email: true,
  situacao: true,
  desligado_em: true,
  anonimizado_em: true,
} satisfies Prisma.UsuarioSelect;

const SELECAO_SESSAO = {
  id: true,
  usuario_id: true,
  familia_id: true,
  dispositivo: true,
  criado_em: true,
  ultimo_uso_em: true,
  expira_em: true,
  revogada_em: true,
} satisfies Prisma.SessaoSelect;

function paraUsuario(u: Prisma.UsuarioGetPayload<{ select: typeof SELECAO_USUARIO }>): UsuarioAuth {
  return { id: u.id, nome: u.nome, email: u.email, situacao: u.situacao, desligadoEm: u.desligado_em, anonimizadoEm: u.anonimizado_em };
}

function paraSessao(s: Prisma.SessaoGetPayload<{ select: typeof SELECAO_SESSAO }>): SessaoAuth {
  return {
    id: s.id,
    usuarioId: s.usuario_id,
    familiaId: s.familia_id,
    dispositivo: s.dispositivo,
    criadoEm: s.criado_em,
    ultimoUsoEm: s.ultimo_uso_em,
    expiraEm: s.expira_em,
    revogadaEm: s.revogada_em,
  };
}

export class RepositorioAuthPrisma implements RepositorioAuth {
  async empresaAtiva(contexto: ContextoTransacao): Promise<boolean> {
    const empresa = await obterClienteTransacao(contexto).empresa.findFirst({
      where: { id: contexto.empresaId, situacao: SituacaoEmpresa.ATIVA, excluido_em: null },
      select: { id: true },
    });
    return empresa !== null;
  }

  async buscarUsuarioPorEmail(contexto: ContextoTransacao, email: string): Promise<UsuarioAuth | null> {
    const usuario = await obterClienteTransacao(contexto).usuario.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, anonimizado_em: null },
      select: SELECAO_USUARIO,
    });
    return usuario ? paraUsuario(usuario) : null;
  }

  async buscarUsuario(contexto: ContextoTransacao, id: Id): Promise<UsuarioAuth | null> {
    const usuario = await obterClienteTransacao(contexto).usuario.findFirst({ where: { id }, select: SELECAO_USUARIO });
    return usuario ? paraUsuario(usuario) : null;
  }

  async buscarCredencial(contexto: ContextoTransacao, usuarioId: Id): Promise<CredencialAuth | null> {
    const c = await obterClienteTransacao(contexto).credencialUsuario.findFirst({ where: { usuario_id: usuarioId } });
    if (!c) return null;
    return {
      usuarioId: c.usuario_id,
      senhaHash: c.senha_hash,
      exigeTrocaSenha: c.exige_troca_senha,
      senhaAlteradaEm: c.senha_alterada_em,
      mfaSegredoCifrado: c.mfa_segredo_cifrado ? Buffer.from(c.mfa_segredo_cifrado).toString('utf8') : null,
      mfaAtivo: c.mfa_ativo,
      tentativasFalhas: c.tentativas_falhas,
      bloqueadoAte: c.bloqueado_ate,
    };
  }

  async atualizarCredencial(contexto: ContextoTransacao, usuarioId: Id, dados: AtualizacaoCredencial): Promise<void> {
    const data: Prisma.CredencialUsuarioUncheckedUpdateManyInput = {};
    if (dados.senhaHash !== undefined) data.senha_hash = dados.senhaHash;
    if (dados.exigeTrocaSenha !== undefined) data.exige_troca_senha = dados.exigeTrocaSenha;
    if (dados.senhaAlteradaEm !== undefined) data.senha_alterada_em = dados.senhaAlteradaEm;
    if (dados.mfaSegredoCifrado !== undefined) {
      data.mfa_segredo_cifrado = dados.mfaSegredoCifrado === null ? null : Buffer.from(dados.mfaSegredoCifrado, 'utf8');
    }
    if (dados.mfaAtivo !== undefined) data.mfa_ativo = dados.mfaAtivo;
    if (dados.tentativasFalhas !== undefined) data.tentativas_falhas = dados.tentativasFalhas;
    if (dados.bloqueadoAte !== undefined) data.bloqueado_ate = dados.bloqueadoAte;
    if (dados.ultimoLoginEm !== undefined) data.ultimo_login_em = dados.ultimoLoginEm;
    const cliente = obterClienteTransacao(contexto);
    const { count } = await cliente.credencialUsuario.updateMany({ where: { usuario_id: usuarioId }, data });
    // Usuário provisionado sem credencial (CRUD/importação) define a 1ª senha pela recuperação.
    if (count === 0 && dados.senhaHash !== undefined) {
      await cliente.credencialUsuario.create({
        data: {
          empresa_id: contexto.empresaId,
          usuario_id: usuarioId,
          senha_hash: dados.senhaHash,
          exige_troca_senha: dados.exigeTrocaSenha ?? false,
          senha_alterada_em: dados.senhaAlteradaEm ?? null,
        },
      });
    }
  }

  async concluirPrimeiroAcesso(contexto: ContextoTransacao, usuarioId: Id): Promise<void> {
    await obterClienteTransacao(contexto).usuario.updateMany({
      where: { id: usuarioId, situacao: SituacaoUsuario.PRIMEIRO_ACESSO },
      data: { situacao: SituacaoUsuario.ATIVO },
    });
  }

  async criarSessao(contexto: ContextoTransacao, dados: NovaSessao): Promise<SessaoAuth> {
    const sessao = await obterClienteTransacao(contexto).sessao.create({
      data: {
        empresa_id: contexto.empresaId,
        usuario_id: dados.usuarioId,
        refresh_hash: dados.refreshHash,
        familia_id: dados.familiaId,
        dispositivo: dados.dispositivo?.slice(0, 255) ?? null,
        ip_hash: dados.ipHash,
        expira_em: dados.expiraEm,
      },
      select: SELECAO_SESSAO,
    });
    return paraSessao(sessao);
  }

  async buscarSessaoPorHash(contexto: ContextoTransacao, refreshHash: string): Promise<SessaoAuth | null> {
    const sessao = await obterClienteTransacao(contexto).sessao.findFirst({ where: { refresh_hash: refreshHash }, select: SELECAO_SESSAO });
    return sessao ? paraSessao(sessao) : null;
  }

  async buscarSessao(contexto: ContextoTransacao, id: Id): Promise<SessaoAuth | null> {
    const sessao = await obterClienteTransacao(contexto).sessao.findFirst({ where: { id }, select: SELECAO_SESSAO });
    return sessao ? paraSessao(sessao) : null;
  }

  async tocarSessao(contexto: ContextoTransacao, id: Id, ultimoUsoEm: Date, expiraEm: Date): Promise<void> {
    await obterClienteTransacao(contexto).sessao.updateMany({
      where: { id, revogada_em: null },
      data: { ultimo_uso_em: ultimoUsoEm, expira_em: expiraEm },
    });
  }

  async revogarSessao(contexto: ContextoTransacao, id: Id, quando: Date, motivo: string): Promise<void> {
    await obterClienteTransacao(contexto).sessao.updateMany({
      where: { id, revogada_em: null },
      data: { revogada_em: quando, motivo_revogacao: motivo },
    });
  }

  async revogarFamilia(contexto: ContextoTransacao, familiaId: string, quando: Date, motivo: string): Promise<void> {
    await obterClienteTransacao(contexto).sessao.updateMany({
      where: { familia_id: familiaId, revogada_em: null },
      data: { revogada_em: quando, motivo_revogacao: motivo },
    });
  }

  async revogarSessoesUsuario(
    contexto: ContextoTransacao,
    usuarioId: Id,
    quando: Date,
    motivo: string,
    excetoSessaoId?: Id,
  ): Promise<number> {
    const resultado = await obterClienteTransacao(contexto).sessao.updateMany({
      where: { usuario_id: usuarioId, revogada_em: null, ...(excetoSessaoId === undefined ? {} : { id: { not: excetoSessaoId } }) },
      data: { revogada_em: quando, motivo_revogacao: motivo },
    });
    return resultado.count;
  }

  async listarSessoesAtivas(contexto: ContextoTransacao, usuarioId: Id, agora: Date): Promise<SessaoAuth[]> {
    const sessoes = await obterClienteTransacao(contexto).sessao.findMany({
      where: { usuario_id: usuarioId, revogada_em: null, expira_em: { gt: agora } },
      select: SELECAO_SESSAO,
      orderBy: { ultimo_uso_em: 'desc' },
    });
    return sessoes.map(paraSessao);
  }

  async criarTokenRecuperacao(contexto: ContextoTransacao, usuarioId: Id, tokenHash: string, expiraEm: Date): Promise<void> {
    await obterClienteTransacao(contexto).tokenRecuperacaoSenha.create({
      data: { empresa_id: contexto.empresaId, usuario_id: usuarioId, token_hash: tokenHash, expira_em: expiraEm },
    });
  }

  async invalidarTokensRecuperacao(contexto: ContextoTransacao, usuarioId: Id, quando: Date): Promise<void> {
    await obterClienteTransacao(contexto).tokenRecuperacaoSenha.updateMany({
      where: { usuario_id: usuarioId, usado_em: null },
      data: { usado_em: quando },
    });
  }

  async buscarTokenRecuperacao(contexto: ContextoTransacao, tokenHash: string): Promise<TokenRecuperacao | null> {
    const t = await obterClienteTransacao(contexto).tokenRecuperacaoSenha.findFirst({ where: { token_hash: tokenHash } });
    return t ? { id: t.id, usuarioId: t.usuario_id, expiraEm: t.expira_em, usadoEm: t.usado_em } : null;
  }

  async marcarTokenUsado(contexto: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await obterClienteTransacao(contexto).tokenRecuperacaoSenha.updateMany({ where: { id, usado_em: null }, data: { usado_em: quando } });
  }

  async listarTermosPendentes(contexto: ContextoTransacao, usuarioId: Id, agora: Date): Promise<TermoVigente[]> {
    const termos = await obterClienteTransacao(contexto).termoVersao.findMany({
      where: { vigente_desde: { lte: agora } },
      orderBy: [{ tipo: 'asc' }, { versao: 'desc' }],
      select: {
        id: true,
        tipo: true,
        versao: true,
        titulo: true,
        conteudo_html: true,
        vigente_desde: true,
        aceites_termos: { where: { usuario_id: usuarioId }, select: { id: true }, take: 1 },
      },
    });
    const vigentes = new Map<string, (typeof termos)[number]>();
    for (const termo of termos) if (!vigentes.has(termo.tipo)) vigentes.set(termo.tipo, termo);
    return [...vigentes.values()]
      .filter((t) => t.aceites_termos.length === 0)
      .map((t) => ({ id: t.id, tipo: t.tipo, versao: t.versao, titulo: t.titulo, conteudoHtml: t.conteudo_html, vigenteDesde: t.vigente_desde }));
  }

  async registrarAceites(
    contexto: ContextoTransacao,
    usuarioId: Id,
    termoIds: readonly Id[],
    ipHash: string | null,
    quando: Date,
  ): Promise<void> {
    await obterClienteTransacao(contexto).aceiteTermo.createMany({
      data: termoIds.map((termo_versao_id) => ({
        empresa_id: contexto.empresaId,
        usuario_id: usuarioId,
        termo_versao_id,
        ip_hash: ipHash,
        aceito_em: quando,
      })),
    });
  }

  async listarModulosAtivos(contexto: ContextoTransacao): Promise<ModuloAtivo[]> {
    return obterClienteTransacao(contexto).moduloConfiguracao.findMany({
      where: { ativo: true, unidade_id: null },
      select: { codigo: true, rotulo: true, icone: true, cor: true, ordem: true },
      orderBy: [{ ordem: 'asc' }, { rotulo: 'asc' }],
    });
  }

  async buscarConfiguracaoLogin(contexto: ContextoTransacao, agora: Date): Promise<ConfiguracaoLogin | null> {
    const cliente = obterClienteTransacao(contexto);
    const config = await cliente.configuracaoSistema.findFirst({
      select: { nome_exibicao: true, logo_chave: true, cor_primaria: true, cor_destaque: true },
    });
    const banners = await cliente.banner.findMany({
        where: {
          exibir_no_login: true,
          ativo: true,
          excluido_em: null,
          AND: [{ OR: [{ inicio_em: null }, { inicio_em: { lte: agora } }] }, { OR: [{ fim_em: null }, { fim_em: { gt: agora } }] }],
        },
        select: { id: true, titulo: true, imagem_chave: true, link: true, ordem: true },
        orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
        take: 10,
    });
    if (!config) return null;
    return {
      nomeExibicao: config.nome_exibicao,
      logoChave: config.logo_chave,
      corPrimaria: config.cor_primaria,
      corDestaque: config.cor_destaque,
      banners: banners.map((b) => ({ id: b.id, titulo: b.titulo, imagemChave: b.imagem_chave, link: b.link, ordem: b.ordem })),
    };
  }
}
