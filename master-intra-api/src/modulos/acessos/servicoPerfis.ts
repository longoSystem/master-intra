import {
  calcularPaginacaoMeta,
  PerfilAcessoCodigo,
  type AtribuirPerfilEntrada,
  type AtualizarPerfilEntrada,
  type CriarPerfilEntrada,
  type Id,
  type ListarEstruturaQuery,
  type PerfilAcessoDto,
  type PermissaoCatalogoDto,
  type UsuarioPerfilDto,
} from '@master-intra/contratos';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { ehAdminGeral, type MetadadosRequisicao, type UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { AtribuicaoRegistro, ColunaOrdenacaoPerfil, PerfilRegistro, RepositorioAcessos } from './ports.js';
import { RECURSO_FICHA_MEDICA } from './verificadorPermissao.js';

const COLUNAS_PERFIL: readonly ColunaOrdenacaoPerfil[] = ['nome', 'codigo', 'criado_em'];

export function codigoPermissao(p: Pick<PermissaoCatalogoDto, 'modulo' | 'recurso' | 'acao' | 'escopo'>): string {
  return `${p.modulo}.${p.recurso}.${p.acao}.${p.escopo}`;
}

/** RN-ADM-02: o ator só concede permissões que ele próprio possui (ADMIN_MODULO cobre o próprio módulo). */
export function atorPossui(ator: UsuarioAutenticado, permissao: PermissaoCatalogoDto): boolean {
  if (permissao.recurso === RECURSO_FICHA_MEDICA) return false;
  if (ator.permissoes.some((p) => codigoPermissao(p) === permissao.codigo)) return true;
  return ator.perfis.some((p) => p.codigo === PerfilAcessoCodigo.ADMIN_MODULO && p.modulo === permissao.modulo);
}

function paraDto(p: PerfilRegistro): PerfilAcessoDto {
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    descricao: p.descricao,
    sistema: p.sistema,
    ativo: p.excluidoEm === null,
    permissoes: [...p.permissoes].sort(),
  };
}

function atribuicaoDto(a: AtribuicaoRegistro): UsuarioPerfilDto {
  return { id: a.id, usuario_id: a.usuarioId, perfil_id: a.perfilId, codigo: a.codigo, nome: a.nome, modulo: a.modulo };
}

/** Casos de uso de perfis de acesso (CRUD de perfis personalizados + atribuição). */
export class ServicoPerfis {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repositorio: RepositorioAcessos,
    private readonly auditoria: RegistradorAuditoria,
    private readonly relogio: Relogio,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  listarCatalogo(ator: UsuarioAutenticado): Promise<PermissaoCatalogoDto[]> {
    return this.executar(ator, (ctx) => this.repositorio.listarCatalogo(ctx));
  }

  async listarPerfis(ator: UsuarioAutenticado, query: ListarEstruturaQuery): Promise<ResultadoPaginado<PerfilAcessoDto>> {
    const ordenarPor = resolverOrdenacao(query.ordenar_por, COLUNAS_PERFIL, 'nome');
    const pagina = await this.executar(ator, (ctx) =>
      this.repositorio.listarPerfis(ctx, {
        pagina: query.pagina,
        por_pagina: query.por_pagina,
        ordenarPor,
        direcao: query.direcao,
        busca: query.busca,
        incluirInativos: query.incluir_inativos,
      }),
    );
    return { itens: pagina.itens.map(paraDto), paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  async obterPerfil(ator: UsuarioAutenticado, id: Id): Promise<PerfilAcessoDto> {
    return paraDto(await this.executar(ator, (ctx) => this.exigirPerfil(ctx, id)));
  }

  criarPerfil(ator: UsuarioAutenticado, entrada: CriarPerfilEntrada, meta: MetadadosRequisicao): Promise<PerfilAcessoDto> {
    return this.executar(ator, async (ctx) => {
      if (Object.values(PerfilAcessoCodigo).some((c) => c === entrada.codigo)) {
        throw new ErroConflito('Este código é reservado para perfis padrão.');
      }
      await this.validarConcessao(ctx, ator, entrada.permissoes);
      const criado = await this.repositorio.criarPerfil(
        ctx,
        { codigo: entrada.codigo, nome: entrada.nome, descricao: entrada.descricao ?? null },
        entrada.permissoes,
      );
      await this.auditoria.registrar(ctx, {
        acao: 'PERFIL_CRIADO',
        entidade: 'perfis_acesso',
        entidadeId: criado.id,
        antesDepois: { depois: { codigo: criado.codigo, permissoes: criado.permissoes } },
        ...meta,
      });
      return paraDto(criado);
    });
  }

  atualizarPerfil(ator: UsuarioAutenticado, id: Id, entrada: AtualizarPerfilEntrada, meta: MetadadosRequisicao): Promise<PerfilAcessoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigirPerfil(ctx, id);
      if (atual.sistema) throw new ErroConflito('Perfis padrão do sistema não podem ser alterados.');
      if (entrada.permissoes) {
        const novas = entrada.permissoes.filter((c) => !atual.permissoes.includes(c));
        await this.validarConcessao(ctx, ator, novas);
        const removidas = atual.permissoes.filter((c) => !entrada.permissoes?.includes(c));
        await this.validarConcessao(ctx, ator, removidas);
      }
      const dados: { nome?: string; descricao?: string | null } = {};
      if (entrada.nome !== undefined) dados.nome = entrada.nome;
      if (entrada.descricao !== undefined) dados.descricao = entrada.descricao;
      const atualizado = await this.repositorio.atualizarPerfil(ctx, id, dados, entrada.permissoes);
      await this.auditoria.registrar(ctx, {
        acao: 'PERFIL_ALTERADO',
        entidade: 'perfis_acesso',
        entidadeId: id,
        antesDepois: { antes: { nome: atual.nome, permissoes: atual.permissoes }, depois: { nome: atualizado.nome, permissoes: atualizado.permissoes } },
        ...meta,
      });
      return paraDto(atualizado);
    });
  }

  definirAtivo(ator: UsuarioAutenticado, id: Id, ativo: boolean, meta: MetadadosRequisicao): Promise<PerfilAcessoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigirPerfil(ctx, id);
      if (atual.sistema) throw new ErroConflito('Perfis padrão do sistema não podem ser inativados.');
      if (!ativo && (await this.repositorio.contarUsuariosAtivosComPerfil(ctx, id)) > 0) {
        throw new ErroConflito('Há usuários ativos com este perfil. Remova as atribuições antes de inativar.');
      }
      await this.repositorio.definirExclusaoPerfil(ctx, id, ativo ? null : this.relogio.agora());
      await this.auditoria.registrar(ctx, {
        acao: ativo ? 'PERFIL_REATIVADO' : 'PERFIL_INATIVADO',
        entidade: 'perfis_acesso',
        entidadeId: id,
        ...meta,
      });
      return paraDto(await this.exigirPerfil(ctx, id));
    });
  }

  listarPerfisUsuario(ator: UsuarioAutenticado, usuarioId: Id): Promise<UsuarioPerfilDto[]> {
    return this.executar(ator, async (ctx) => {
      if (!(await this.repositorio.usuarioExiste(ctx, usuarioId))) throw new ErroNaoEncontrado();
      return (await this.repositorio.listarAtribuicoes(ctx, usuarioId)).map(atribuicaoDto);
    });
  }

  atribuirPerfil(ator: UsuarioAutenticado, usuarioId: Id, entrada: AtribuirPerfilEntrada, meta: MetadadosRequisicao): Promise<UsuarioPerfilDto> {
    return this.executar(ator, (ctx) => this.atribuirNoContexto(ctx, ator, usuarioId, entrada, meta));
  }

  /** Atribuição dentro de uma transação já aberta (reuso pelo cadastro de usuários — RN-ADM-02). */
  async atribuirNoContexto(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    usuarioId: Id,
    entrada: AtribuirPerfilEntrada,
    meta: MetadadosRequisicao,
  ): Promise<UsuarioPerfilDto> {
    {
      if (!(await this.repositorio.usuarioExiste(ctx, usuarioId))) throw new ErroNaoEncontrado();
      const perfil = await this.exigirPerfil(ctx, entrada.perfil_id);
      if (perfil.excluidoEm !== null) throw new ErroConflito('Perfil inativo.');
      const modulo = entrada.modulo ?? null;
      if (perfil.codigo === PerfilAcessoCodigo.ADMIN_MODULO) {
        if (modulo === null) throw new ErroValidacao(undefined, { modulo: ['Informe o módulo administrado.'] });
        const administraModulo = ator.perfis.some((p) => p.codigo === PerfilAcessoCodigo.ADMIN_MODULO && p.modulo === modulo);
        if (!ehAdminGeral(ator.perfis) && !administraModulo) throw new ErroProibido('Você não pode conceder a administração deste módulo.');
      } else {
        if (modulo !== null) throw new ErroValidacao(undefined, { modulo: ['Módulo só se aplica ao perfil ADMIN_MODULO.'] });
        if (perfil.codigo === PerfilAcessoCodigo.ADMIN_GERAL && !ehAdminGeral(ator.perfis)) {
          throw new ErroProibido('Somente administradores gerais concedem este perfil.');
        }
        await this.validarConcessao(ctx, ator, perfil.permissoes);
      }
      const existentes = await this.repositorio.listarAtribuicoes(ctx, usuarioId);
      if (existentes.some((a) => a.perfilId === perfil.id && a.modulo === modulo)) {
        throw new ErroConflito('O usuário já possui este perfil.');
      }
      const atribuicao = await this.repositorio.atribuirPerfil(ctx, usuarioId, perfil.id, modulo);
      await this.auditoria.registrar(ctx, {
        acao: 'PERFIL_ATRIBUIDO',
        entidade: 'usuario_perfis',
        entidadeId: atribuicao.id,
        antesDepois: { depois: { usuario_id: usuarioId, perfil: perfil.codigo, modulo } },
        ...meta,
      });
      return atribuicaoDto(atribuicao);
    }
  }

  removerPerfil(ator: UsuarioAutenticado, usuarioId: Id, atribuicaoId: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const atribuicao = (await this.repositorio.listarAtribuicoes(ctx, usuarioId)).find((a) => a.id === atribuicaoId);
      if (!atribuicao) throw new ErroNaoEncontrado();
      if (atribuicao.codigo === PerfilAcessoCodigo.ADMIN_GERAL) {
        if (!ehAdminGeral(ator.perfis)) throw new ErroProibido();
        if ((await this.repositorio.contarAdminsGeraisAtivos(ctx, usuarioId)) === 0) {
          throw new ErroConflito('A empresa precisa de pelo menos um administrador geral ativo.');
        }
      } else if (atribuicao.codigo !== PerfilAcessoCodigo.ADMIN_MODULO) {
        const perfil = await this.exigirPerfil(ctx, atribuicao.perfilId);
        await this.validarConcessao(ctx, ator, perfil.permissoes);
      }
      await this.repositorio.removerAtribuicao(ctx, atribuicaoId);
      await this.auditoria.registrar(ctx, {
        acao: 'PERFIL_REMOVIDO',
        entidade: 'usuario_perfis',
        entidadeId: atribuicaoId,
        antesDepois: { antes: { usuario_id: usuarioId, perfil: atribuicao.codigo, modulo: atribuicao.modulo } },
        ...meta,
      });
    });
  }

  private async exigirPerfil(ctx: ContextoTransacao, id: Id): Promise<PerfilRegistro> {
    const perfil = await this.repositorio.buscarPerfil(ctx, id);
    if (!perfil) throw new ErroNaoEncontrado();
    return perfil;
  }

  private async validarConcessao(ctx: ContextoTransacao, ator: UsuarioAutenticado, codigos: readonly string[]): Promise<void> {
    if (codigos.length === 0) return;
    const catalogo = new Map((await this.repositorio.listarCatalogo(ctx)).map((p) => [p.codigo, p]));
    const desconhecidas = codigos.filter((c) => !catalogo.has(c));
    if (desconhecidas.length > 0) {
      throw new ErroValidacao(undefined, { permissoes: [`Permissões inexistentes: ${desconhecidas.join(', ')}`] });
    }
    const semDireito = codigos.filter((c) => {
      const permissao = catalogo.get(c);
      return permissao === undefined || !atorPossui(ator, permissao);
    });
    if (semDireito.length > 0) {
      throw new ErroProibido('Você não pode conceder permissões que não possui.');
    }
  }
}
