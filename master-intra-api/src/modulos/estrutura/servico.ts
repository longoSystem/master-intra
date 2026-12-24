import {
  calcularPaginacaoMeta,
  TipoSegmento,
  TipoUnidade,
  type AtualizarCargoEntrada,
  type AtualizarCompetenciaEntrada,
  type AtualizarDepartamentoEntrada,
  type AtualizarSegmentoEntrada,
  type AtualizarUnidadeEntrada,
  type CargoDetalheDto,
  type CargoDto,
  type CompetenciaDto,
  type CriarCargoEntrada,
  type CriarCompetenciaEntrada,
  type CriarDepartamentoEntrada,
  type CriarSegmentoEntrada,
  type CriarUnidadeEntrada,
  type DefinirCompetenciasCargoEntrada,
  type DepartamentoDto,
  type Id,
  type ListarEstruturaQuery,
  type MeuCargoResposta,
  type PreviaSegmentoResposta,
  type RegraSegmento,
  type SegmentoDto,
  type UnidadeDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type {
  ContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
  ValorJson,
} from '../../compartilhado/ports/index.js';
import { filtroDe, type PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { avaliarRegra } from './avaliadorRegra.js';
import type { ColunaOrdenacaoEstrutura, EntidadeEstrutura, Filtro, RepositorioEstrutura } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoEstrutura[] = ['nome', 'criado_em'];
const TAMANHO_AMOSTRA = 20;

const ROTULOS: Record<EntidadeEstrutura, string> = {
  unidades: 'Unidade',
  departamentos: 'Departamento',
  cargos: 'Cargo',
  competencias: 'Competência',
  segmentos: 'Segmento',
};

/** Converte DTO em JSON de auditoria (remove `undefined`). */
function json(valor: object): ValorJson {
  return JSON.parse(JSON.stringify(valor)) as ValorJson;
}

/** Casos de uso da estrutura organizacional (RF-EST-01..08). */
export class ServicoEstrutura {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: RepositorioEstrutura,
    private readonly auditoria: RegistradorAuditoria,
    private readonly relogio: Relogio,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private async listar<T>(
    ator: UsuarioAutenticado,
    query: ListarEstruturaQuery,
    fn: (ctx: ContextoTransacao, filtro: Filtro) => Promise<PaginaRegistros<T>>,
  ): Promise<ResultadoPaginado<T>> {
    const filtro = filtroDe(query, COLUNAS, 'nome');
    const pagina = await this.executar(ator, (ctx) => fn(ctx, filtro));
    return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
  }

  private async exigir<T>(valor: Promise<T | null>): Promise<T> {
    const encontrado = await valor;
    if (encontrado === null) throw new ErroNaoEncontrado();
    return encontrado;
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: EntidadeEstrutura, id: Id, antesDepois?: ValorJson) {
    return this.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, ...(antesDepois === undefined ? {} : { antesDepois }), ...meta });
  }

  // ------------------------------------------------------------ ciclo de vida comum

  /** Inativa (excluido_em) ou reativa; reativar unidade respeita o limite contratado. */
  definirAtivo(ator: UsuarioAutenticado, entidade: EntidadeEstrutura, id: Id, ativo: boolean, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(this.buscarGenerico(ctx, entidade, id));
      if (atual.ativo === ativo) return;
      if (entidade === 'unidades' && ativo) await this.garantirLimiteUnidades(ctx);
      await this.repo.definirExclusao(ctx, entidade, id, ativo ? null : this.relogio.agora());
      await this.auditar(ctx, meta, ativo ? 'ESTRUTURA_REATIVADA' : 'ESTRUTURA_INATIVADA', entidade, id);
    });
  }

  /** Exclusão física só sem vínculos; caso contrário a orientação é inativar. */
  excluir(ator: UsuarioAutenticado, entidade: EntidadeEstrutura, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigir(this.buscarGenerico(ctx, entidade, id));
      if ((await this.repo.contarVinculos(ctx, entidade, id)) > 0) {
        throw new ErroConflito(`${ROTULOS[entidade]} possui pessoas ou registros vinculados. Inative em vez de excluir.`);
      }
      await this.repo.excluir(ctx, entidade, id);
      await this.auditar(ctx, meta, 'ESTRUTURA_EXCLUIDA', entidade, id);
    });
  }

  private buscarGenerico(ctx: ContextoTransacao, entidade: EntidadeEstrutura, id: Id): Promise<{ ativo: boolean } | null> {
    switch (entidade) {
      case 'unidades':
        return this.repo.buscarUnidade(ctx, id);
      case 'departamentos':
        return this.repo.buscarDepartamento(ctx, id);
      case 'cargos':
        return this.repo.buscarCargo(ctx, id);
      case 'competencias':
        return this.repo.buscarCompetencia(ctx, id);
      case 'segmentos':
        return this.repo.buscarSegmento(ctx, id);
    }
  }

  // ------------------------------------------------------------ unidades

  listarUnidades(ator: UsuarioAutenticado, query: ListarEstruturaQuery): Promise<ResultadoPaginado<UnidadeDto>> {
    return this.listar(ator, query, (ctx, f) => this.repo.listarUnidades(ctx, f));
  }

  obterUnidade(ator: UsuarioAutenticado, id: Id): Promise<UnidadeDto> {
    return this.executar(ator, (ctx) => this.exigir(this.repo.buscarUnidade(ctx, id)));
  }

  criarUnidade(ator: UsuarioAutenticado, entrada: CriarUnidadeEntrada, meta: MetadadosRequisicao): Promise<UnidadeDto> {
    return this.executar(ator, async (ctx) => {
      await this.validarMatriz(ctx, entrada.tipo, entrada.matriz_id ?? null, null);
      await this.garantirLimiteUnidades(ctx);
      const criada = await this.repo.criarUnidade(ctx, { ...entrada, matriz_id: entrada.matriz_id ?? null });
      await this.auditar(ctx, meta, 'UNIDADE_CRIADA', 'unidades', criada.id, { depois: json(criada) });
      return criada;
    });
  }

  atualizarUnidade(ator: UsuarioAutenticado, id: Id, entrada: AtualizarUnidadeEntrada, meta: MetadadosRequisicao): Promise<UnidadeDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(this.repo.buscarUnidade(ctx, id));
      const tipo = entrada.tipo ?? atual.tipo;
      const matriz = entrada.matriz_id === undefined ? (tipo === TipoUnidade.MATRIZ ? null : atual.matriz_id) : entrada.matriz_id;
      await this.validarMatriz(ctx, tipo, matriz, id);
      const atualizada = await this.repo.atualizarUnidade(ctx, id, { ...entrada, matriz_id: matriz });
      await this.auditar(ctx, meta, 'UNIDADE_ALTERADA', 'unidades', id, { antes: json(atual), depois: json(atualizada) });
      return atualizada;
    });
  }

  private async validarMatriz(ctx: ContextoTransacao, tipo: TipoUnidade, matrizId: Id | null, proprioId: Id | null): Promise<void> {
    if (tipo === TipoUnidade.MATRIZ) {
      if (matrizId !== null) throw new ErroValidacao(undefined, { matriz_id: ['Uma matriz não possui matriz superior.'] });
      return;
    }
    if (matrizId === null) throw new ErroValidacao(undefined, { matriz_id: ['Informe a matriz da filial.'] });
    const matriz = matrizId === proprioId ? null : await this.repo.buscarUnidade(ctx, matrizId);
    if (!matriz || !matriz.ativo || matriz.tipo !== TipoUnidade.MATRIZ) {
      throw new ErroValidacao(undefined, { matriz_id: ['Matriz inexistente ou inativa.'] });
    }
  }

  private async garantirLimiteUnidades(ctx: ContextoTransacao): Promise<void> {
    if ((await this.repo.contarUnidadesAtivas(ctx)) >= (await this.repo.limiteUnidades(ctx))) {
      throw new ErroConflito('Limite de unidades ativas da empresa atingido.');
    }
  }

  // ------------------------------------------------------------ departamentos

  listarDepartamentos(ator: UsuarioAutenticado, query: ListarEstruturaQuery): Promise<ResultadoPaginado<DepartamentoDto>> {
    return this.listar(ator, query, (ctx, f) => this.repo.listarDepartamentos(ctx, f));
  }

  obterDepartamento(ator: UsuarioAutenticado, id: Id): Promise<DepartamentoDto> {
    return this.executar(ator, (ctx) => this.exigir(this.repo.buscarDepartamento(ctx, id)));
  }

  criarDepartamento(ator: UsuarioAutenticado, entrada: CriarDepartamentoEntrada, meta: MetadadosRequisicao): Promise<DepartamentoDto> {
    return this.executar(ator, async (ctx) => {
      await this.validarDepartamento(ctx, null, entrada.superior_id ?? null, entrada.responsavel_id ?? null);
      const criado = await this.repo.criarDepartamento(ctx, entrada);
      await this.auditar(ctx, meta, 'DEPARTAMENTO_CRIADO', 'departamentos', criado.id, { depois: json(criado) });
      return criado;
    });
  }

  atualizarDepartamento(
    ator: UsuarioAutenticado,
    id: Id,
    entrada: AtualizarDepartamentoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<DepartamentoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(this.repo.buscarDepartamento(ctx, id));
      await this.validarDepartamento(
        ctx,
        id,
        entrada.superior_id === undefined ? null : entrada.superior_id,
        entrada.responsavel_id === undefined ? null : entrada.responsavel_id,
      );
      const atualizado = await this.repo.atualizarDepartamento(ctx, id, entrada);
      await this.auditar(ctx, meta, 'DEPARTAMENTO_ALTERADO', 'departamentos', id, { antes: json(atual), depois: json(atualizado) });
      return atualizado;
    });
  }

  private async validarDepartamento(ctx: ContextoTransacao, id: Id | null, superiorId: Id | null, responsavelId: Id | null): Promise<void> {
    if (responsavelId !== null && !(await this.repo.usuarioAtivoExiste(ctx, responsavelId))) {
      throw new ErroValidacao(undefined, { responsavel_id: ['Responsável inexistente ou inativo.'] });
    }
    if (superiorId === null) return;
    const hierarquia = await this.repo.hierarquiaDepartamentos(ctx);
    if (!hierarquia.has(superiorId)) throw new ErroValidacao(undefined, { superior_id: ['Departamento superior inexistente.'] });
    // Sobe a cadeia a partir do novo superior: encontrar o próprio id indica ciclo.
    const visitados = new Set<Id>();
    for (let atual: Id | null | undefined = superiorId; atual != null; atual = hierarquia.get(atual)) {
      if (atual === id || visitados.has(atual)) {
        throw new ErroValidacao(undefined, { superior_id: ['A hierarquia de departamentos não pode formar ciclos.'] });
      }
      visitados.add(atual);
    }
  }

  // ------------------------------------------------------------ cargos e competências

  listarCargos(ator: UsuarioAutenticado, query: ListarEstruturaQuery): Promise<ResultadoPaginado<CargoDto>> {
    return this.listar(ator, query, (ctx, f) => this.repo.listarCargos(ctx, f));
  }

  obterCargo(ator: UsuarioAutenticado, id: Id): Promise<CargoDetalheDto> {
    return this.executar(ator, (ctx) => this.exigir(this.repo.buscarCargo(ctx, id)));
  }

  criarCargo(ator: UsuarioAutenticado, entrada: CriarCargoEntrada, meta: MetadadosRequisicao): Promise<CargoDto> {
    return this.executar(ator, async (ctx) => {
      const criado = await this.repo.criarCargo(ctx, entrada);
      await this.auditar(ctx, meta, 'CARGO_CRIADO', 'cargos', criado.id, { depois: json(criado) });
      return criado;
    });
  }

  atualizarCargo(ator: UsuarioAutenticado, id: Id, entrada: AtualizarCargoEntrada, meta: MetadadosRequisicao): Promise<CargoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(this.repo.buscarCargo(ctx, id));
      const atualizado = await this.repo.atualizarCargo(ctx, id, entrada);
      await this.auditar(ctx, meta, 'CARGO_ALTERADO', 'cargos', id, { antes: json(atual), depois: json(atualizado) });
      return atualizado;
    });
  }

  definirCompetenciasCargo(
    ator: UsuarioAutenticado,
    cargoId: Id,
    entrada: DefinirCompetenciasCargoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CargoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigir(this.repo.buscarCargo(ctx, cargoId));
      const ids = [...new Set(entrada.competencias.map((c) => c.competencia_id))];
      if (ids.length !== entrada.competencias.length) {
        throw new ErroValidacao(undefined, { competencias: ['Competência repetida.'] });
      }
      if ((await this.repo.contarCompetenciasAtivas(ctx, ids)) !== ids.length) {
        throw new ErroValidacao(undefined, { competencias: ['Competência inexistente ou inativa.'] });
      }
      await this.repo.definirCompetenciasCargo(
        ctx,
        cargoId,
        entrada.competencias.map((c) => ({ competenciaId: c.competencia_id, nivelEsperado: c.nivel_esperado ?? null })),
      );
      await this.auditar(ctx, meta, 'CARGO_COMPETENCIAS_DEFINIDAS', 'cargos', cargoId, { competencias: ids });
      return this.exigir(this.repo.buscarCargo(ctx, cargoId));
    });
  }

  listarCompetencias(ator: UsuarioAutenticado, query: ListarEstruturaQuery): Promise<ResultadoPaginado<CompetenciaDto>> {
    return this.listar(ator, query, (ctx, f) => this.repo.listarCompetencias(ctx, f));
  }

  obterCompetencia(ator: UsuarioAutenticado, id: Id): Promise<CompetenciaDto> {
    return this.executar(ator, (ctx) => this.exigir(this.repo.buscarCompetencia(ctx, id)));
  }

  criarCompetencia(ator: UsuarioAutenticado, entrada: CriarCompetenciaEntrada, meta: MetadadosRequisicao): Promise<CompetenciaDto> {
    return this.executar(ator, async (ctx) => {
      const criada = await this.repo.criarCompetencia(ctx, entrada);
      await this.auditar(ctx, meta, 'COMPETENCIA_CRIADA', 'competencias', criada.id, { depois: json(criada) });
      return criada;
    });
  }

  atualizarCompetencia(
    ator: UsuarioAutenticado,
    id: Id,
    entrada: AtualizarCompetenciaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CompetenciaDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(this.repo.buscarCompetencia(ctx, id));
      const atualizada = await this.repo.atualizarCompetencia(ctx, id, entrada);
      await this.auditar(ctx, meta, 'COMPETENCIA_ALTERADA', 'competencias', id, { antes: json(atual), depois: json(atualizada) });
      return atualizada;
    });
  }

  // ------------------------------------------------------------ segmentos

  listarSegmentos(ator: UsuarioAutenticado, query: ListarEstruturaQuery): Promise<ResultadoPaginado<SegmentoDto>> {
    return this.listar(ator, query, (ctx, f) => this.repo.listarSegmentos(ctx, f));
  }

  obterSegmento(ator: UsuarioAutenticado, id: Id): Promise<SegmentoDto> {
    return this.executar(ator, (ctx) => this.exigir(this.repo.buscarSegmento(ctx, id)));
  }

  criarSegmento(ator: UsuarioAutenticado, entrada: CriarSegmentoEntrada, meta: MetadadosRequisicao): Promise<SegmentoDto> {
    return this.executar(ator, async (ctx) => {
      if (entrada.tipo === TipoSegmento.REGRA && entrada.membros?.length) {
        throw new ErroValidacao(undefined, { membros: ['Segmento por regra não aceita membros manuais.'] });
      }
      const criado = await this.repo.criarSegmento(ctx, {
        nome: entrada.nome,
        descricao: entrada.descricao ?? null,
        tipo: entrada.tipo,
        regra: entrada.regra ?? null,
      });
      if (entrada.membros) await this.definirMembros(ctx, criado.id, entrada.membros);
      await this.auditar(ctx, meta, 'SEGMENTO_CRIADO', 'segmentos', criado.id, { depois: json(criado) });
      return criado;
    });
  }

  atualizarSegmento(ator: UsuarioAutenticado, id: Id, entrada: AtualizarSegmentoEntrada, meta: MetadadosRequisicao): Promise<SegmentoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(this.repo.buscarSegmento(ctx, id));
      if (atual.tipo === TipoSegmento.MANUAL && entrada.regra !== undefined) {
        throw new ErroValidacao(undefined, { regra: ['Segmento manual não aceita regra.'] });
      }
      if (atual.tipo === TipoSegmento.REGRA && entrada.membros !== undefined) {
        throw new ErroValidacao(undefined, { membros: ['Segmento por regra não aceita membros manuais.'] });
      }
      const dados: { nome?: string; descricao?: string | null; regra?: RegraSegmento } = {};
      if (entrada.nome !== undefined) dados.nome = entrada.nome;
      if (entrada.descricao !== undefined) dados.descricao = entrada.descricao;
      if (entrada.regra !== undefined) dados.regra = entrada.regra;
      const atualizado = await this.repo.atualizarSegmento(ctx, id, dados);
      if (entrada.membros) await this.definirMembros(ctx, id, entrada.membros);
      await this.auditar(ctx, meta, 'SEGMENTO_ALTERADO', 'segmentos', id, { antes: json(atual), depois: json(atualizado) });
      return atualizado;
    });
  }

  private async definirMembros(ctx: ContextoTransacao, segmentoId: Id, membros: readonly Id[]): Promise<void> {
    const ids = [...new Set(membros)];
    if ((await this.repo.contarUsuariosExistentes(ctx, ids)) !== ids.length) {
      throw new ErroValidacao(undefined, { membros: ['Há usuários inexistentes na lista de membros.'] });
    }
    await this.repo.definirMembrosSegmento(ctx, segmentoId, ids);
  }

  /** Prévia de membros: regra (salva ou informada) avaliada sobre usuários ativos; manual lista os membros. */
  previaSegmento(ator: UsuarioAutenticado, alvo: { segmentoId: Id } | { regra: RegraSegmento }): Promise<PreviaSegmentoResposta> {
    return this.executar(ator, async (ctx) => {
      let regra: RegraSegmento;
      if ('segmentoId' in alvo) {
        const segmento = await this.exigir(this.repo.buscarSegmento(ctx, alvo.segmentoId));
        if (segmento.tipo === TipoSegmento.MANUAL || !segmento.regra) {
          const membros = await this.repo.listarMembrosManuais(ctx, segmento.id);
          return { total: membros.length, amostra: membros.slice(0, TAMANHO_AMOSTRA) };
        }
        regra = segmento.regra;
      } else {
        regra = alvo.regra;
      }
      const agora = this.relogio.agora();
      const membros = (await this.repo.listarSegmentaveis(ctx)).filter((u) => avaliarRegra(regra, u, agora));
      return { total: membros.length, amostra: membros.slice(0, TAMANHO_AMOSTRA).map((u) => ({ id: u.id, nome: u.nome, email: u.email })) };
    });
  }

  // ------------------------------------------------------------ meu cargo

  meuCargo(ator: UsuarioAutenticado): Promise<MeuCargoResposta> {
    return this.executar(ator, (ctx) => this.repo.meuCargo(ctx, ator.usuarioId));
  }
}
