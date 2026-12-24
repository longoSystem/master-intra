import { createHash, randomUUID } from 'node:crypto';
import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  PerfilAcessoCodigo,
  SituacaoUsuario,
  type AplicarImportacaoEntrada,
  type AtribuirPerfilEntrada,
  type AtualizarUsuarioEntrada,
  type CriarUsuarioEntrada,
  type Id,
  type ImportacaoEntrada,
  type ListarUsuariosQuery,
  type MovimentacaoDto,
  type ResultadoImportacao,
  type SimulacaoImportacao,
  type UsuarioDetalheDto,
  type UsuarioDto,
  type UsuarioPerfilDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  CifraCampos,
  ContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { hmacComPepper } from '../../compartilhado/utilitarios/hash.js';
import { filtroDe, paraData } from '../../compartilhado/utilitarios/listagem.js';
import type { RepositorioAcessos } from '../acessos/ports.js';
import { lerCsv, planejarImportacao, type PlanoImportacao } from './importacaoCsv.js';
import type { ColunaOrdenacaoUsuario, DadosUsuario, PosicaoUsuario, RepositorioUsuarios, UsuarioRegistro } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoUsuario[] = ['nome', 'email', 'criado_em', 'admissao'];
const TIPO_APROVACAO = 'IMPORTACAO_USUARIOS_PENDENTE';
const PROFUNDIDADE_MAXIMA_HIERARQUIA = 500;

/** Port do serviço de perfis usado para atribuir perfis no cadastro (mesma transação, RN-ADM-02). */
export interface AtribuidorPerfis {
  atribuirNoContexto(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    usuarioId: Id,
    entrada: AtribuirPerfilEntrada,
    meta: MetadadosRequisicao,
  ): Promise<UsuarioPerfilDto>;
}

export interface DependenciasServicoUsuarios {
  uow: UnidadeTrabalho;
  repo: RepositorioUsuarios;
  acessos: Pick<RepositorioAcessos, 'listarAtribuicoes' | 'contarAdminsGeraisAtivos'>;
  perfis: AtribuidorPerfis;
  verificador: VerificadorModulo;
  cifra: CifraCampos;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  pepper: string;
}

function semDetalhe(u: UsuarioRegistro): UsuarioDto {
  const { cpfCifrado: _c, cpfHash: _h, unidadesAcesso: _u, ...dto } = u;
  return dto;
}

function posicaoDe(u: Pick<UsuarioDto, 'cargo_id' | 'departamento_id' | 'unidade_id' | 'superior_id'>): PosicaoUsuario {
  return { cargoId: u.cargo_id, departamentoId: u.departamento_id, unidadeId: u.unidade_id, superiorId: u.superior_id };
}

function mesmaPosicao(a: PosicaoUsuario, b: PosicaoUsuario): boolean {
  return a.cargoId === b.cargoId && a.departamentoId === b.departamentoId && a.unidadeId === b.unidadeId && a.superiorId === b.superiorId;
}

function data(valor: string | null | undefined): Date | null | undefined {
  return valor === undefined ? undefined : valor === null ? null : paraData(valor);
}

/** Casos de uso de usuários (RF-ADM-01..03, RN-ADM-01/03). */
export class ServicoUsuarios {
  constructor(private readonly d: DependenciasServicoUsuarios) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>, revogaSessoes = false): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, {
      usuarioId: ator.usuarioId,
      ...(revogaSessoes ? { escopoAmpliado: ['sessoes'] as const } : {}),
    });
  }

  private hoje(): Date {
    return paraData(this.d.relogio.agora().toISOString().slice(0, 10));
  }

  private hashCpf(cpf: string): string {
    return hmacComPepper(cpf, this.d.pepper);
  }

  private async exigir(ctx: ContextoTransacao, id: Id): Promise<UsuarioRegistro> {
    const usuario = await this.d.repo.buscar(ctx, id);
    if (!usuario) throw new ErroNaoEncontrado();
    return usuario;
  }

  private detalhe(ator: UsuarioAutenticado, u: UsuarioRegistro): UsuarioDetalheDto {
    const podeVerCpf = this.d.verificador.podeNoModulo(ator, ModuloCodigo.ADM, AcaoPermissao.GERENCIAR, 'USUARIOS');
    return {
      ...semDetalhe(u),
      cpf: podeVerCpf && u.cpfCifrado !== null ? this.d.cifra.decifrar(u.cpfCifrado) : null,
      unidades_acesso: u.unidadesAcesso,
    };
  }

  private async garantirUnicos(ctx: ContextoTransacao, dados: DadosUsuario, ignorarId?: Id): Promise<void> {
    const emUso = await this.d.repo.camposEmUso(
      ctx,
      {
        ...(dados.email === undefined ? {} : { email: dados.email }),
        ...(dados.cpfHash === undefined ? {} : { cpfHash: dados.cpfHash }),
        ...(dados.matricula === undefined ? {} : { matricula: dados.matricula }),
      },
      ignorarId,
    );
    if (emUso.length > 0) {
      throw new ErroConflito('Já existe um usuário com estes dados.', Object.fromEntries(emUso.map((c) => [c, ['Já utilizado por outro usuário.']])));
    }
  }

  /** Superior precisa existir, estar ativo e não pode gerar ciclo na hierarquia. */
  private async validarSuperior(ctx: ContextoTransacao, usuarioId: Id | null, superiorId: Id | null | undefined): Promise<void> {
    if (superiorId === undefined || superiorId === null) return;
    if (superiorId === usuarioId) throw new ErroValidacao(undefined, { superior_id: ['O usuário não pode ser superior de si mesmo.'] });
    if (!(await this.d.repo.usuarioAtivo(ctx, superiorId))) throw new ErroValidacao(undefined, { superior_id: ['Superior inexistente ou inativo.'] });
    if (usuarioId === null) return;
    let atual: Id | null = superiorId;
    for (let i = 0; atual !== null && i < PROFUNDIDADE_MAXIMA_HIERARQUIA; i++) {
      if (atual === usuarioId) throw new ErroConflito('A atribuição deste superior criaria um ciclo na hierarquia.');
      atual = await this.d.repo.superiorDe(ctx, atual);
    }
  }

  private dadosDe(entrada: AtualizarUsuarioEntrada): DadosUsuario {
    const cpf = entrada.cpf;
    return {
      ...(entrada.nome === undefined ? {} : { nome: entrada.nome }),
      ...(entrada.email === undefined ? {} : { email: entrada.email }),
      ...(cpf === undefined ? {} : { cpfCifrado: cpf === null ? null : this.d.cifra.cifrar(cpf), cpfHash: cpf === null ? null : this.hashCpf(cpf) }),
      ...(entrada.matricula === undefined ? {} : { matricula: entrada.matricula }),
      ...(entrada.nascimento === undefined ? {} : { nascimento: data(entrada.nascimento) ?? null }),
      ...(entrada.admissao === undefined ? {} : { admissao: data(entrada.admissao) ?? null }),
      ...(entrada.superior_id === undefined ? {} : { superiorId: entrada.superior_id }),
      ...(entrada.unidade_id === undefined ? {} : { unidadeId: entrada.unidade_id }),
      ...(entrada.departamento_id === undefined ? {} : { departamentoId: entrada.departamento_id }),
      ...(entrada.cargo_id === undefined ? {} : { cargoId: entrada.cargo_id }),
      ...(entrada.ramal === undefined ? {} : { ramal: entrada.ramal }),
      ...(entrada.telefone === undefined ? {} : { telefone: entrada.telefone }),
      ...(entrada.externo === undefined ? {} : { externo: entrada.externo }),
    };
  }

  // ------------------------------------------------------------------ consultas

  async listar(ator: UsuarioAutenticado, query: ListarUsuariosQuery): Promise<ResultadoPaginado<UsuarioDto>> {
    const filtro = {
      ...filtroDe({ ...query, incluir_inativos: true }, COLUNAS, 'nome'),
      situacao: query.situacao,
      unidadeId: query.unidade_id,
      departamentoId: query.departamento_id,
      cargoId: query.cargo_id,
    };
    const pagina = await this.executar(ator, (ctx) => this.d.repo.listar(ctx, filtro));
    return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  obter(ator: UsuarioAutenticado, id: Id): Promise<UsuarioDetalheDto> {
    return this.executar(ator, async (ctx) => this.detalhe(ator, await this.exigir(ctx, id)));
  }

  movimentacoes(ator: UsuarioAutenticado, id: Id): Promise<MovimentacaoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigir(ctx, id);
      return this.d.repo.listarMovimentacoes(ctx, id);
    });
  }

  // ------------------------------------------------------------------ mutações

  criar(ator: UsuarioAutenticado, entrada: CriarUsuarioEntrada, meta: MetadadosRequisicao): Promise<UsuarioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { perfil_ids: perfilIds, unidades_acesso: unidadesAcesso, ...campos } = entrada;
      const dados = this.dadosDe(campos);
      await this.garantirUnicos(ctx, dados);
      await this.validarSuperior(ctx, null, dados.superiorId);
      const id = await this.d.repo.criar(ctx, { ...dados, nome: entrada.nome, email: entrada.email });
      const unidades = new Set(unidadesAcesso ?? []);
      if (dados.unidadeId) unidades.add(dados.unidadeId);
      if (unidades.size > 0) await this.d.repo.definirUnidadesAcesso(ctx, id, [...unidades]);
      const posicao: PosicaoUsuario = {
        cargoId: dados.cargoId ?? null,
        departamentoId: dados.departamentoId ?? null,
        unidadeId: dados.unidadeId ?? null,
        superiorId: dados.superiorId ?? null,
      };
      if (Object.values(posicao).some((v) => v !== null)) {
        await this.d.repo.registrarMovimentacao(ctx, id, posicao, dados.admissao ?? this.hoje(), ator.usuarioId);
      }
      for (const perfilId of new Set(perfilIds ?? [])) {
        await this.d.perfis.atribuirNoContexto(ctx, ator, id, { perfil_id: perfilId }, meta);
      }
      const criado = await this.exigir(ctx, id);
      await this.d.auditoria.registrar(ctx, {
        acao: 'USUARIO_CRIADO',
        entidade: 'usuarios',
        entidadeId: id,
        antesDepois: { depois: { nome: criado.nome, email: criado.email, ...posicaoJson(posicao) } },
        ...meta,
      });
      return this.detalhe(ator, criado);
    });
  }

  atualizar(ator: UsuarioAutenticado, id: Id, entrada: AtualizarUsuarioEntrada, meta: MetadadosRequisicao): Promise<UsuarioDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(ctx, id);
      const { vigente_desde: vigenteDesde, unidades_acesso: unidadesAcesso, ...campos } = entrada;
      const dados = this.dadosDe(campos);
      await this.garantirUnicos(ctx, dados, id);
      await this.validarSuperior(ctx, id, dados.superiorId);

      const novaPosicao: PosicaoUsuario = {
        cargoId: dados.cargoId === undefined ? atual.cargo_id : dados.cargoId,
        departamentoId: dados.departamentoId === undefined ? atual.departamento_id : dados.departamentoId,
        unidadeId: dados.unidadeId === undefined ? atual.unidade_id : dados.unidadeId,
        superiorId: dados.superiorId === undefined ? atual.superior_id : dados.superiorId,
      };
      // usuarios.unidade_id precisa constar em usuario_unidades (gatilho diferido).
      if (unidadesAcesso !== undefined || novaPosicao.unidadeId !== atual.unidade_id) {
        const unidades = new Set(unidadesAcesso ?? atual.unidadesAcesso);
        if (novaPosicao.unidadeId !== null) unidades.add(novaPosicao.unidadeId);
        await this.d.repo.definirUnidadesAcesso(ctx, id, [...unidades]);
      }
      await this.d.repo.atualizar(ctx, id, dados);
      const posicaoAnterior = posicaoDe(atual);
      if (!mesmaPosicao(posicaoAnterior, novaPosicao)) {
        await this.d.repo.registrarMovimentacao(ctx, id, novaPosicao, vigenteDesde ? paraData(vigenteDesde) : this.hoje(), ator.usuarioId);
      }
      await this.d.auditoria.registrar(ctx, {
        acao: 'USUARIO_ATUALIZADO',
        entidade: 'usuarios',
        entidadeId: id,
        antesDepois: { campos: Object.keys(campos).filter((c) => c !== 'cpf'), antes: posicaoJson(posicaoAnterior), depois: posicaoJson(novaPosicao) },
        ...meta,
      });
      return this.detalhe(ator, await this.exigir(ctx, id));
    });
  }

  /** Inativa, revoga sessões (≤ 5 min: o access token é revalidado a cada requisição) e concessões de ficha (gatilho). */
  inativar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(
      ator,
      async (ctx) => {
        const usuario = await this.exigir(ctx, id);
        if (usuario.situacao === SituacaoUsuario.INATIVO) return;
        if (id === ator.usuarioId) throw new ErroConflito('Você não pode inativar o próprio usuário.');
        await this.inativarNoContexto(ctx, id, 'USUARIO_INATIVADO');
        await this.d.auditoria.registrar(ctx, { acao: 'USUARIO_INATIVADO', entidade: 'usuarios', entidadeId: id, ...meta });
      },
      true,
    );
  }

  reativar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const usuario = await this.exigir(ctx, id);
      if (usuario.situacao !== SituacaoUsuario.INATIVO) return;
      await this.d.repo.definirSituacao(ctx, id, SituacaoUsuario.ATIVO);
      await this.d.auditoria.registrar(ctx, { acao: 'USUARIO_REATIVADO', entidade: 'usuarios', entidadeId: id, ...meta });
    });
  }

  /** RN-ADM-01: nunca deixa a empresa sem administrador geral ativo. */
  private async inativarNoContexto(ctx: ContextoTransacao, id: Id, motivo: string): Promise<void> {
    const ehAdminGeral = (await this.d.acessos.listarAtribuicoes(ctx, id)).some((a) => a.codigo === PerfilAcessoCodigo.ADMIN_GERAL);
    if (ehAdminGeral && (await this.d.acessos.contarAdminsGeraisAtivos(ctx, id)) === 0) {
      throw new ErroConflito('A empresa precisa de pelo menos um administrador geral ativo.');
    }
    await this.d.repo.definirSituacao(ctx, id, SituacaoUsuario.INATIVO);
    await this.d.repo.revogarSessoes(ctx, id, this.d.relogio.agora(), motivo);
  }

  // ------------------------------------------------------------------ importação CSV

  private async planejar(ctx: ContextoTransacao, ator: UsuarioAutenticado, entrada: ImportacaoEntrada): Promise<PlanoImportacao> {
    const { linhas, erros } = lerCsv(entrada.csv);
    const existentes = await this.d.repo.listarParaImportacao(ctx);
    return planejarImportacao(linhas, erros, existentes, {
      chave: entrada.chave,
      inativarAusentes: entrada.inativar_ausentes,
      atorId: ator.usuarioId,
      hashCpf: (cpf) => this.hashCpf(cpf),
    });
  }

  simularImportacao(ator: UsuarioAutenticado, entrada: ImportacaoEntrada): Promise<SimulacaoImportacao> {
    return this.executar(ator, async (ctx) => simulacaoDto(await this.planejar(ctx, ator, entrada)));
  }

  /**
   * Aplica a importação. Acima de 10% de inativações (RN-ADM-03) registra uma aprovação pendente
   * que só pode ser confirmada por OUTRO administrador reenviando o mesmo arquivo com `aprovacao_id`.
   */
  aplicarImportacao(ator: UsuarioAutenticado, entrada: AplicarImportacaoEntrada, meta: MetadadosRequisicao): Promise<ResultadoImportacao> {
    return this.executar(
      ator,
      async (ctx) => {
        const plano = await this.planejar(ctx, ator, entrada);
        if (plano.erros.length > 0) {
          throw new ErroValidacao('O arquivo possui linhas inválidas. Corrija e simule novamente.', {
            csv: plano.erros.map((e) => `Linha ${e.linha}: ${e.mensagens.join('; ')}`),
          });
        }
        const assinatura = createHash('sha256')
          .update(JSON.stringify({ csv: entrada.csv, chave: entrada.chave, inativar: entrada.inativar_ausentes }))
          .digest('hex');

        if (plano.exigeSegundaAprovacao) {
          if (entrada.aprovacao_id === undefined) {
            const aprovacaoId = randomUUID();
            await this.d.repo.criarAprovacao(ctx, aprovacaoId, TIPO_APROVACAO, { solicitante_id: ator.usuarioId, assinatura });
            await this.d.auditoria.registrar(ctx, {
              acao: 'IMPORTACAO_USUARIOS_SOLICITADA',
              entidade: 'tarefas_fila',
              entidadeId: aprovacaoId,
              antesDepois: { inativacoes: plano.inativacoes.length, total_ativos: plano.totalAtivos },
              ...meta,
            });
            return {
              status: 'AGUARDANDO_SEGUNDA_APROVACAO',
              aprovacao_id: aprovacaoId,
              mensagem: 'A inativação ultrapassa 10% dos usuários ativos. Outro administrador precisa aprovar.',
            };
          }
          const aprovacao = await this.d.repo.buscarAprovacao(ctx, entrada.aprovacao_id, TIPO_APROVACAO);
          if (!aprovacao) throw new ErroNaoEncontrado('Aprovação não encontrada ou já utilizada.');
          if (aprovacao.solicitanteId === ator.usuarioId) throw new ErroProibido('A segunda aprovação deve ser feita por outro administrador.');
          if (aprovacao.assinatura !== assinatura) throw new ErroConflito('O arquivo difere do que foi enviado para aprovação.');
          await this.d.repo.concluirAprovacao(ctx, entrada.aprovacao_id, TIPO_APROVACAO, this.d.relogio.agora());
        }

        for (const l of plano.inclusoes) {
          await this.d.repo.criar(ctx, {
            nome: l.nome,
            email: l.email,
            ...this.dadosDe({
              ...(l.cpf === undefined ? {} : { cpf: l.cpf }),
              ...(l.matricula === undefined ? {} : { matricula: l.matricula }),
              ...(l.nascimento === undefined ? {} : { nascimento: l.nascimento }),
              ...(l.admissao === undefined ? {} : { admissao: l.admissao }),
              ...(l.ramal === undefined ? {} : { ramal: l.ramal }),
              ...(l.telefone === undefined ? {} : { telefone: l.telefone }),
            }),
          });
        }
        for (const { linha: l, id, campos } of plano.alteracoes) {
          const parcial: AtualizarUsuarioEntrada = {};
          for (const campo of campos) Object.assign(parcial, { [campo]: l[campo as keyof typeof l] });
          await this.d.repo.atualizar(ctx, id, this.dadosDe(parcial));
        }
        for (const u of plano.inativacoes) await this.inativarNoContexto(ctx, u.id, 'IMPORTACAO_USUARIOS');

        const resultado = { incluidos: plano.inclusoes.length, alterados: plano.alteracoes.length, inativados: plano.inativacoes.length };
        await this.d.auditoria.registrar(ctx, {
          acao: 'IMPORTACAO_USUARIOS_APLICADA',
          entidade: 'usuarios',
          antesDepois: { ...resultado, chave: entrada.chave, aprovacao_id: entrada.aprovacao_id ?? null },
          ...meta,
        });
        return { status: 'APLICADA', ...resultado };
      },
      true,
    );
  }
}

function posicaoJson(p: PosicaoUsuario) {
  return { cargo_id: p.cargoId, departamento_id: p.departamentoId, unidade_id: p.unidadeId, superior_id: p.superiorId };
}

function simulacaoDto(plano: PlanoImportacao): SimulacaoImportacao {
  return {
    inclusoes: plano.inclusoes.map((l) => ({ linha: l.linha, email: l.email, nome: l.nome, campos_alterados: [] })),
    alteracoes: plano.alteracoes.map((a) => ({ linha: a.linha.linha, email: a.linha.email, nome: a.linha.nome, campos_alterados: a.campos })),
    inativacoes: plano.inativacoes,
    erros: plano.erros,
    total_usuarios_ativos: plano.totalAtivos,
    exige_segunda_aprovacao: plano.exigeSegundaAprovacao,
  };
}
