import {
  StatusVersaoFluxo,
  TipoResponsavelEtapa,
  type AreaFluxoDto,
  type CatalogoFluxosDto,
  type DefinicaoFluxoEntrada,
  type FluxoAberturaDto,
  type FluxoGestaoDto,
  type Id,
  type SalvarAreaFluxoEntrada,
  type SalvarFluxoEntrada,
  type SimulacaoFluxoDto,
  type SimularFluxoEntrada,
  type VersaoFluxoDto,
  type VersaoFluxoResumoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../../compartilhado/ports/index.js';
import { paraJson } from '../../../compartilhado/utilitarios/json.js';
import type { ServicoVisibilidade } from '../../../compartilhado/visibilidade/servicoVisibilidade.js';
import { ServicoBaseRequisicoes, type DependenciasBaseRequisicoes } from '../apoio.js';
import { proximaEtapa, validarDefinicao, validarRespostas } from '../formulario.js';
import type { FluxoRegistro, VersaoRegistro, VersaoResumo } from '../ports.js';

export interface DependenciasServicoFluxos extends DependenciasBaseRequisicoes {
  visibilidade: ServicoVisibilidade;
}

const fluxoDto = (f: FluxoRegistro): FluxoGestaoDto => ({
  id: f.id,
  area: f.area,
  gestor: f.gestor,
  nome: f.nome,
  descricao: f.descricao,
  sensibilidade: f.sensibilidade,
  permite_anexos: f.permiteAnexos,
  ativo: f.ativo,
  regra: f.regra,
  versao_publicada: f.publicada,
  rascunho: f.rascunho,
});

const resumoVersao = (v: VersaoResumo): VersaoFluxoResumoDto => ({
  id: v.id,
  numero: v.numero,
  status: v.status,
  criado_em: v.criadoEm.toISOString(),
  publicada_em: v.publicadaEm?.toISOString() ?? null,
  publicada_por: v.publicadaPor,
});

const versaoDto = (v: VersaoRegistro): VersaoFluxoDto => ({ ...resumoVersao(v), fluxo_id: v.fluxoId, etapas: v.etapas, campos: v.campos });

/** Áreas, fluxos e versões. A versão publicada é imutável: editar cria ou altera o rascunho (RF-REQ-23). */
export class ServicoFluxos extends ServicoBaseRequisicoes<DependenciasServicoFluxos> {
  // ------------------------------------------------------------- áreas
  listarAreas(ator: UsuarioAutenticado): Promise<AreaFluxoDto[]> {
    return this.executar(ator, (ctx) => this.d.fluxos.listarAreas(ctx));
  }

  salvarArea(ator: UsuarioAutenticado, id: Id | null, dados: SalvarAreaFluxoEntrada, meta: MetadadosRequisicao): Promise<AreaFluxoDto> {
    return this.executar(ator, async (ctx) => {
      const antes = id === null ? null : await this.area(ctx, id);
      const salvo = await this.d.fluxos.salvarArea(ctx, id, dados);
      await this.auditar(ctx, meta, antes ? 'fluxo.area.atualizar' : 'fluxo.area.criar', 'areas_fluxo', salvo, paraJson({ antes, depois: dados }));
      return this.area(ctx, salvo);
    });
  }

  excluirArea(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.area(ctx, id);
      if ((await this.d.fluxos.listarFluxos(ctx)).some((f) => f.area.id === id)) throw new ErroConflito('A área ainda tem fluxos.');
      await this.d.fluxos.excluirArea(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'fluxo.area.excluir', 'areas_fluxo', id);
    });
  }

  private async area(ctx: ContextoTransacao, id: Id): Promise<AreaFluxoDto> {
    const area = (await this.d.fluxos.listarAreas(ctx)).find((a) => a.id === id);
    if (!area) throw new ErroNaoEncontrado('Área não encontrada.');
    return area;
  }

  // ------------------------------------------------------------- fluxos
  /** Todos para quem gerencia o módulo; os demais veem os fluxos de que são gestores. */
  listar(ator: UsuarioAutenticado): Promise<FluxoGestaoDto[]> {
    return this.executar(ator, async (ctx) => {
      const todos = await this.d.fluxos.listarFluxos(ctx);
      return todos.filter((f) => this.gerencia(ator) || f.gestor.id === ator.usuarioId).map(fluxoDto);
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<FluxoGestaoDto> {
    return this.executar(ator, async (ctx) => fluxoDto(await this.fluxoGerido(ctx, ator, id)));
  }

  salvar(ator: UsuarioAutenticado, id: Id | null, dados: SalvarFluxoEntrada, meta: MetadadosRequisicao): Promise<FluxoGestaoDto> {
    return this.executar(ator, async (ctx) => {
      if (id === null && !this.gerencia(ator)) throw new ErroProibido();
      const antes = id === null ? null : await this.fluxoGerido(ctx, ator, id);
      if (antes && antes.gestor.id !== dados.gestor_id && !this.gerencia(ator)) throw new ErroProibido('Só o administrador do módulo troca o gestor do fluxo.');
      if (!(await this.d.fluxos.listarAreas(ctx)).some((a) => a.id === dados.area_id)) throw new ErroValidacao(undefined, { area_id: ['Área inexistente'] });
      if (antes?.gestor.id !== dados.gestor_id) await this.exigirAtivo(ctx, dados.gestor_id, 'gestor_id');
      // As respostas são cifradas conforme a sensibilidade da abertura: trocá-la exporia ou misturaria dados.
      if (antes && antes.sensibilidade !== dados.sensibilidade && (await this.d.fluxos.temRequisicoes(ctx, antes.id, false)))
        throw new ErroConflito('O fluxo já tem requisições: a sensibilidade não pode mudar.');
      const salvo = await this.d.fluxos.salvarFluxo(ctx, id, {
        areaId: dados.area_id,
        gestorId: dados.gestor_id,
        nome: dados.nome,
        descricao: dados.descricao,
        sensibilidade: dados.sensibilidade,
        permiteAnexos: dados.permite_anexos,
        ativo: dados.ativo,
        regra: dados.regra,
      });
      await this.auditar(ctx, meta, antes ? 'fluxo.atualizar' : 'fluxo.criar', 'fluxos', salvo, paraJson({ antes: antes && fluxoDto(antes), depois: dados }));
      const depois = await this.d.fluxos.buscarFluxo(ctx, salvo);
      if (!depois) throw new ErroNaoEncontrado('Fluxo não encontrado.');
      return fluxoDto(depois);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.fluxoGerido(ctx, ator, id);
      if (await this.d.fluxos.temRequisicoes(ctx, id, true)) throw new ErroConflito('O fluxo tem requisições em aberto. Desative-o e exclua depois que terminarem.');
      await this.d.fluxos.excluirFluxo(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'fluxo.excluir', 'fluxos', id);
    });
  }

  // ------------------------------------------------------------- versões
  listarVersoes(ator: UsuarioAutenticado, fluxoId: Id): Promise<VersaoFluxoResumoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.fluxoGerido(ctx, ator, fluxoId);
      return (await this.d.fluxos.listarVersoes(ctx, fluxoId)).map(resumoVersao);
    });
  }

  detalharVersao(ator: UsuarioAutenticado, fluxoId: Id, versaoId: Id): Promise<VersaoFluxoDto> {
    return this.executar(ator, async (ctx) => versaoDto(await this.versaoDoFluxo(ctx, ator, fluxoId, versaoId)));
  }

  salvarRascunho(ator: UsuarioAutenticado, fluxoId: Id, definicao: DefinicaoFluxoEntrada, meta: MetadadosRequisicao): Promise<VersaoFluxoDto> {
    return this.executar(ator, async (ctx) => {
      await this.fluxoGerido(ctx, ator, fluxoId);
      validarDefinicao(definicao.campos, definicao.etapas);
      for (const [i, e] of definicao.etapas.entries())
        if (e.tipo_responsavel === TipoResponsavelEtapa.PESSOA && e.responsavel_id !== null) await this.exigirAtivo(ctx, e.responsavel_id, `etapas.${i}.responsavel_id`);
      const id = await this.d.fluxos.salvarRascunho(ctx, fluxoId, ator.usuarioId, definicao);
      await this.auditar(ctx, meta, 'fluxo.versao.salvar', 'versoes_fluxo', id, { etapas: definicao.etapas.length, campos: definicao.campos.length });
      return versaoDto(await this.versao(ctx, id));
    });
  }

  publicar(ator: UsuarioAutenticado, fluxoId: Id, meta: MetadadosRequisicao): Promise<VersaoFluxoDto> {
    return this.executar(ator, async (ctx) => {
      const fluxo = await this.fluxoGerido(ctx, ator, fluxoId);
      if (!fluxo.rascunho) throw new ErroConflito('Não há rascunho para publicar.');
      const rascunho = await this.versao(ctx, fluxo.rascunho.id);
      if (rascunho.etapas.length === 0) throw new ErroValidacao('O fluxo precisa de pelo menos uma etapa.', { etapas: ['Inclua uma etapa'] });
      await this.d.fluxos.publicar(ctx, fluxoId, rascunho.id, ator.usuarioId, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'fluxo.versao.publicar', 'versoes_fluxo', rascunho.id, { numero: rascunho.numero, substitui: fluxo.publicada?.numero ?? null });
      return versaoDto(await this.versao(ctx, rascunho.id));
    });
  }

  /** Percorre o fluxo com respostas de exemplo, sem gravar nada. Padrão: rascunho, senão a vigente. */
  simular(ator: UsuarioAutenticado, fluxoId: Id, dados: SimularFluxoEntrada): Promise<SimulacaoFluxoDto> {
    return this.executar(ator, async (ctx) => {
      const fluxo = await this.fluxoGerido(ctx, ator, fluxoId);
      const versaoId = dados.versao_id ?? fluxo.rascunho?.id ?? fluxo.publicada?.id;
      if (versaoId === undefined) throw new ErroConflito('O fluxo ainda não tem versão.');
      const versao = await this.versaoDoFluxo(ctx, ator, fluxoId, versaoId);
      const { respostas, visiveis } = validarRespostas(versao.campos, dados.respostas, false);
      const caminho: SimulacaoFluxoDto['caminho'] = [];
      for (let e = versao.etapas[0] ?? null; e; e = proximaEtapa(versao.etapas, e, respostas))
        caminho.push({ chave: e.chave, nome: e.nome, responsavel: e.responsavel, prazo_horas_uteis: e.prazo_horas_uteis });
      return { versao_id: versao.id, campos_visiveis: visiveis.map((c) => c.chave), caminho };
    });
  }

  private async versaoDoFluxo(ctx: ContextoTransacao, ator: UsuarioAutenticado, fluxoId: Id, versaoId: Id): Promise<VersaoRegistro> {
    await this.fluxoGerido(ctx, ator, fluxoId);
    const versao = await this.versao(ctx, versaoId);
    if (versao.fluxoId !== fluxoId) throw new ErroNaoEncontrado('Versão não encontrada.');
    return versao;
  }

  // ------------------------------------------------------------- abertura
  /** Áreas com os fluxos liberados ao usuário (RF-REQ-01). */
  catalogo(ator: UsuarioAutenticado): Promise<CatalogoFluxosDto> {
    return this.executar(ator, async (ctx) => {
      const fluxos = await this.liberados(ctx, ator);
      return (await this.d.fluxos.listarAreas(ctx))
        .map((a) => ({ ...a, fluxos: fluxos.filter((f) => f.area.id === a.id).map((f) => ({ id: f.id, nome: f.nome, descricao: f.descricao })) }))
        .filter((a) => a.fluxos.length > 0);
    });
  }

  /** Formulário e "Saber mais sobre o fluxo" (RF-REQ-02/03). */
  abertura(ator: UsuarioAutenticado, id: Id): Promise<FluxoAberturaDto> {
    return this.executar(ator, async (ctx) => {
      const { fluxo, versao } = await this.liberado(ctx, ator, id);
      const nome = (await this.d.requisicoes.solicitante(ctx, ator.usuarioId))?.nome ?? '';
      return {
        id: fluxo.id,
        area: fluxo.area,
        gestor: fluxo.gestor,
        nome: fluxo.nome,
        descricao: fluxo.descricao,
        sensibilidade: fluxo.sensibilidade,
        permite_anexos: fluxo.permiteAnexos,
        versao: versao.numero,
        titulo_sugerido: tituloSugerido(fluxo.nome, nome),
        campos: versao.campos,
        etapas: versao.etapas.map(({ regras_desvio: _desvios, ...e }) => e),
      };
    });
  }

  /** Fluxo ativo, publicado e visível ao ator, com a versão vigente; senão 404. */
  async liberado(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<{ fluxo: FluxoRegistro; versao: VersaoRegistro }> {
    const fluxo = (await this.liberados(ctx, ator)).find((f) => f.id === id);
    if (!fluxo?.publicada) throw new ErroNaoEncontrado('Fluxo não encontrado.');
    const versao = await this.versao(ctx, fluxo.publicada.id);
    if (versao.status !== StatusVersaoFluxo.PUBLICADA) throw new ErroNaoEncontrado('Fluxo não encontrado.');
    return { fluxo, versao };
  }

  private async liberados(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<FluxoRegistro[]> {
    const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
    if (!perfil) return [];
    return (await this.d.fluxos.listarFluxos(ctx)).filter((f) => f.ativo && f.publicada && this.d.visibilidade.visivel(f.regra, perfil, { autorId: f.gestor.id }));
  }
}

export const tituloSugerido = (fluxo: string, solicitante: string): string => `${fluxo} - ${solicitante}`.slice(0, 200);
