import { AcaoPermissao, ModuloCodigo, StatusRequisicao, type Id, type PaginacaoMeta, type RequisicaoResumoDto } from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, RegistradorAuditoria, Relogio, UnidadeTrabalho, ValorJson } from '../../compartilhado/ports/index.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { AcessoRequisicoes, FluxoRegistro, Identidade, RepositorioFluxos, RepositorioRequisicoes, RequisicaoRegistro, TramiteRegistro, VersaoRegistro } from './ports.js';
import { acoesDe, etapaAtiva, participouDe, podeVer, progressoDe, STATUS_ABERTOS } from './regras.js';

export interface Pagina<T> {
  itens: T[];
  paginacao: PaginacaoMeta;
}

export interface DependenciasBaseRequisicoes {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  perfis: FontePerfilVisibilidade;
  fluxos: RepositorioFluxos;
  requisicoes: RepositorioRequisicoes;
}

export abstract class ServicoBaseRequisicoes<D extends DependenciasBaseRequisicoes> {
  constructor(protected readonly d: D) {}

  protected executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  protected auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: Id, antesDepois?: ValorJson): Promise<void> {
    return this.d.auditoria.registrar(ctx, {
      acao,
      entidade,
      entidadeId: id,
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
      ...(antesDepois === undefined ? {} : { antesDepois }),
    });
  }

  protected gerencia(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.REQ, AcaoPermissao.GERENCIAR);
  }

  /** Fluxo administrado pelo ator (gestor do fluxo ou do módulo); senão 404 (CA-04). */
  protected async fluxoGerido(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<FluxoRegistro> {
    const fluxo = await this.d.fluxos.buscarFluxo(ctx, id);
    if (!fluxo || !(fluxo.gestor.id === ator.usuarioId || this.gerencia(ator))) throw new ErroNaoEncontrado('Fluxo não encontrado.');
    return fluxo;
  }

  protected async versao(ctx: ContextoTransacao, id: Id): Promise<VersaoRegistro> {
    const versao = await this.d.fluxos.buscarVersao(ctx, id);
    if (!versao) throw new ErroNaoEncontrado('Versão não encontrada.');
    return versao;
  }

  protected async exigirAtivo(ctx: ContextoTransacao, usuarioId: Id, campo: string): Promise<void> {
    if (!(await this.d.perfis.perfil(ctx, usuarioId))) throw new ErroValidacao(undefined, { [campo]: ['Usuário inexistente ou inativo'] });
  }

  /** O ator e quem lhe delegou decisões agora (RF-REQ-22). */
  protected async acesso(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<AcessoRequisicoes> {
    const agora = this.d.relogio.agora();
    const delegacoes = await this.d.requisicoes.delegacoesVigentes(ctx, { delegadoId: ator.usuarioId }, agora);
    const identidades: Identidade[] = [];
    for (const { id, fluxoId } of [{ id: ator.usuarioId, fluxoId: null }, ...delegacoes.map((d) => ({ id: d.delegante.id, fluxoId: d.fluxo?.id ?? null }))]) {
      const perfil = await this.d.perfis.perfil(ctx, id);
      if (perfil) identidades.push({ usuarioId: id, cargoId: perfil.cargoId, segmentoIds: perfil.segmentoIds, fluxoId });
    }
    return { usuarioId: ator.usuarioId, identidades, administra: this.gerencia(ator), agora };
  }

  /** Requisição que o ator pode ver, com o histórico; senão 404 (CA-04). */
  protected async visivel(ctx: ContextoTransacao, acesso: AcessoRequisicoes, id: Id, travar = false): Promise<{ r: RequisicaoRegistro; tramites: TramiteRegistro[] }> {
    const r = await this.d.requisicoes.buscar(ctx, id, travar);
    const tramites = r ? await this.d.requisicoes.tramites(ctx, [id]) : [];
    if (!r || !podeVer(r, acesso, participouDe(tramites, acesso.usuarioId))) throw new ErroNaoEncontrado('Requisição não encontrada.');
    return { r, tramites };
  }

  protected async resumos(ctx: ContextoTransacao, acesso: AcessoRequisicoes, registros: readonly RequisicaoRegistro[]): Promise<RequisicaoResumoDto[]> {
    if (registros.length === 0) return [];
    const ids = registros.map((r) => r.id);
    const todos = await this.d.requisicoes.tramites(ctx, ids);
    const etapas = await this.d.requisicoes.etapasDasVersoes(ctx, [...new Set(registros.map((r) => r.versao.id))]);
    const etiquetas = await this.d.requisicoes.etiquetasDe(ctx, acesso.usuarioId, ids);
    return registros.map((r) => {
      const tramites = todos.filter((t) => t.requisicaoId === r.id);
      const andamento = r.status === StatusRequisicao.EM_ANDAMENTO;
      return {
        id: r.id,
        numero: r.numero,
        titulo: r.titulo,
        fluxo: { id: r.fluxo.id, nome: r.fluxo.nome },
        versao: r.versao.numero,
        status: r.status,
        solicitante: r.solicitante,
        responsavel: andamento ? r.responsavelAtual : null,
        responsavel_etapa: andamento && !r.responsavelAtual ? (r.etapaAtual?.nomeResponsavel ?? null) : null,
        etapa: etapaAtiva(r, tramites),
        progresso: progressoDe(r, etapas.filter((e) => e.versaoId === r.versao.id), tramites),
        prazo_em: r.prazoEm?.toISOString() ?? null,
        prazo_pausado: r.pausadoEm !== null,
        atrasada: atrasada(r, acesso.agora),
        criado_em: r.criadoEm.toISOString(),
        enviada_em: r.enviadaEm?.toISOString() ?? null,
        ultima_movimentacao_em: r.ultimaMovimentacaoEm.toISOString(),
        concluida_em: r.concluidaEm?.toISOString() ?? null,
        dias_sem_atualizacao: STATUS_ABERTOS.includes(r.status) ? Math.max(0, Math.floor((acesso.agora.getTime() - r.ultimaMovimentacaoEm.getTime()) / DIA_MS)) : null,
        etiquetas: etiquetas.filter((e) => e.requisicaoId === r.id).map(({ id, nome, cor }) => ({ id, nome, cor })),
        acoes: acoesDe(r, acesso),
      };
    });
  }
}

export const atrasada = (r: RequisicaoRegistro, agora: Date): boolean => r.status === StatusRequisicao.EM_ANDAMENTO && r.prazoEm !== null && r.prazoEm <= agora;
