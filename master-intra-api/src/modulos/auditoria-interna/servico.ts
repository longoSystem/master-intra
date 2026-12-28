import {
  AcaoPermissao,
  ModuloCodigo,
  StatusAuditoriaInterna,
  StatusNaoConformidade,
  TipoPendencia,
  type AcaoCorretivaDto,
  type AuditoriaDto,
  type ConcluirAcaoCorretivaEntrada,
  type CriarAcaoCorretivaEntrada,
  type CriarAuditoriaEntrada,
  type CriarNaoConformidadeEntrada,
  type CriarPlanoAuditoriaEntrada,
  type ExecutarAuditoriaEntrada,
  type Id,
  type ListarAuditoriasQuery,
  type ModeloChecklistDto,
  type NaoConformidadeDto,
  type PendenciaDto,
  type PlanoAuditoriaDto,
  type RelatorioAuditoriaComparativoDto,
  type SalvarModeloChecklistEntrada,
  type VerificarEficaciaEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type {
  AcaoCorretivaRegistro,
  AuditoriaRegistro,
  NaoConformidadeRegistro,
  RepositorioAuditoriaInterna,
} from './ports.js';

const ENTIDADE = 'auditorias';
const dataIso = (d: Date): string => d.toISOString().slice(0, 10);

function paraAuditoriaDto(a: AuditoriaRegistro): AuditoriaDto {
  return {
    id: a.id,
    plano_id: a.planoId,
    modelo_id: a.modeloId,
    departamento_id: a.departamentoId,
    departamento_nome: a.departamentoNome,
    auditor_id: a.auditorId,
    auditor_nome: a.auditorNome,
    titulo: a.titulo,
    data_prevista: dataIso(a.dataPrevista),
    realizada_em: a.realizadaEm?.toISOString() ?? null,
    nota_final: a.notaFinal,
    status: a.status,
    criado_em: a.criadoEm.toISOString(),
  };
}

function paraNcDto(nc: NaoConformidadeRegistro): NaoConformidadeDto {
  return {
    id: nc.id,
    auditoria_id: nc.auditoriaId,
    resposta_id: nc.respostaId,
    descricao: nc.descricao,
    responsavel_id: nc.responsavelId,
    responsavel_nome: nc.responsavelNome,
    prazo: dataIso(nc.prazo),
    verificador_id: nc.verificadorId,
    verificada_em: nc.verificadaEm?.toISOString() ?? null,
    eficaz: nc.eficaz,
    status: nc.status,
    criado_em: nc.criadoEm.toISOString(),
  };
}

function paraAcaoDto(a: AcaoCorretivaRegistro): AcaoCorretivaDto {
  return {
    id: a.id,
    nao_conformidade_id: a.naoConformidadeId,
    descricao: a.descricao,
    responsavel_id: a.responsavelId,
    prazo: dataIso(a.prazo),
    concluida_em: a.concluidaEm?.toISOString() ?? null,
    evidencia: a.evidencia,
  };
}

export interface DependenciasServicoAuditoriaInterna {
  uow: UnidadeTrabalho;
  repo: RepositorioAuditoriaInterna;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

export class ServicoAuditoriaInterna {
  constructor(private readonly d: DependenciasServicoAuditoriaInterna) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private podeGerenciar(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.AUD, AcaoPermissao.GERENCIAR);
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  listarPlanos(ator: UsuarioAutenticado): Promise<PlanoAuditoriaDto[]> {
    return this.executar(ator, (ctx) => this.d.repo.listarPlanos(ctx));
  }

  criarPlano(ator: UsuarioAutenticado, entrada: CriarPlanoAuditoriaEntrada, meta: MetadadosRequisicao): Promise<PlanoAuditoriaDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const plano = await this.d.repo.criarPlano(ctx, ator.usuarioId, entrada);
      await this.auditar(ctx, meta, 'auditoria.plano.criar', plano.id);
      return plano;
    });
  }

  listarModelos(ator: UsuarioAutenticado): Promise<ModeloChecklistDto[]> {
    return this.executar(ator, (ctx) => this.d.repo.listarModelos(ctx));
  }

  criarModelo(ator: UsuarioAutenticado, entrada: SalvarModeloChecklistEntrada, meta: MetadadosRequisicao): Promise<ModeloChecklistDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const m = await this.d.repo.criarModelo(ctx, entrada);
      await this.auditar(ctx, meta, 'auditoria.modelo.criar', m.id);
      return m;
    });
  }

  listarAuditorias(ator: UsuarioAutenticado, query: ListarAuditoriasQuery): Promise<ResultadoPaginado<AuditoriaDto>> {
    return this.executar(ator, async (ctx) => {
      const r = await this.d.repo.listarAuditorias(ctx, query);
      return { ...r, itens: r.itens.map(paraAuditoriaDto) };
    });
  }

  detalharAuditoria(ator: UsuarioAutenticado, id: Id): Promise<AuditoriaDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.d.repo.buscarAuditoria(ctx, id);
      if (!a) throw new ErroNaoEncontrado('Auditoria não encontrada.');
      return paraAuditoriaDto(a);
    });
  }

  /** RF-AUD-01 / RN-AUD-01: o auditor não audita o próprio departamento. */
  criarAuditoria(ator: UsuarioAutenticado, entrada: CriarAuditoriaEntrada, meta: MetadadosRequisicao): Promise<AuditoriaDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const modelo = await this.d.repo.buscarModelo(ctx, entrada.modelo_id);
      if (!modelo || !modelo.ativo) throw new ErroNaoEncontrado('Modelo de checklist não encontrado.');

      const depAuditor = await this.d.repo.departamentoDoUsuario(ctx, entrada.auditor_id);
      if (depAuditor !== null && depAuditor === entrada.departamento_id) {
        throw new ErroConflito('O auditor não pode auditar o próprio departamento.');
      }

      const criada = await this.d.repo.criarAuditoria(ctx, entrada);
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.AUD,
        tipo: 'auditoria.agendada',
        titulo: `Auditoria agendada: ${criada.titulo}`,
        texto: null,
        link: `/auditoria-interna/${criada.id}`,
        autorId: ator.usuarioId,
        destinatarios: [entrada.auditor_id],
      });
      await this.auditar(ctx, meta, 'auditoria.criar', criada.id);
      return paraAuditoriaDto(criada);
    });
  }

  /** RF-AUD-03: executa auditoria e calcula nota ponderada (0..100). */
  executarAuditoria(ator: UsuarioAutenticado, id: Id, entrada: ExecutarAuditoriaEntrada, meta: MetadadosRequisicao): Promise<AuditoriaDto> {
    return this.executar(ator, async (ctx) => {
      const aud = await this.d.repo.buscarAuditoria(ctx, id);
      if (!aud) throw new ErroNaoEncontrado('Auditoria não encontrada.');
      if (aud.auditorId !== ator.usuarioId && !this.podeGerenciar(ator)) throw new ErroProibido();
      if (aud.status === StatusAuditoriaInterna.CONCLUIDA || aud.status === StatusAuditoriaInterna.CANCELADA) {
        throw new ErroConflito('Auditoria já concluída ou cancelada.');
      }

      const modelo = await this.d.repo.buscarModelo(ctx, aud.modeloId);
      if (!modelo) throw new ErroNaoEncontrado('Modelo de checklist não encontrado.');

      const pesos = new Map(modelo.perguntas.map((p) => [p.id, p.peso]));
      let somaPesos = 0;
      let somaConformes = 0;
      for (const r of entrada.respostas) {
        const peso = pesos.get(r.pergunta_id);
        if (peso === undefined) throw new ErroValidacao('Pergunta não pertence ao modelo da auditoria.');
        somaPesos += peso;
        if (r.conforme) somaConformes += peso;
      }
      const notaFinal = somaPesos > 0 ? Math.round((somaConformes / somaPesos) * 10000) / 100 : 0;

      const atualizada = await this.d.repo.registrarExecucao(ctx, id, entrada.respostas, notaFinal, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'auditoria.executar', id);
      return paraAuditoriaDto(atualizada);
    });
  }

  listarNaoConformidades(ator: UsuarioAutenticado, auditoriaId: Id): Promise<NaoConformidadeDto[]> {
    return this.executar(ator, async (ctx) => {
      const aud = await this.d.repo.buscarAuditoria(ctx, auditoriaId);
      if (!aud) throw new ErroNaoEncontrado('Auditoria não encontrada.');
      return (await this.d.repo.listarNaoConformidades(ctx, auditoriaId)).map(paraNcDto);
    });
  }

  criarNaoConformidade(
    ator: UsuarioAutenticado,
    auditoriaId: Id,
    entrada: CriarNaoConformidadeEntrada,
    meta: MetadadosRequisicao,
  ): Promise<NaoConformidadeDto> {
    return this.executar(ator, async (ctx) => {
      const aud = await this.d.repo.buscarAuditoria(ctx, auditoriaId);
      if (!aud) throw new ErroNaoEncontrado('Auditoria não encontrada.');
      if (aud.auditorId !== ator.usuarioId && !this.podeGerenciar(ator)) throw new ErroProibido();

      const nc = await this.d.repo.criarNaoConformidade(ctx, auditoriaId, entrada);
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.AUD,
        tipo: 'auditoria.nc.aberta',
        titulo: 'Nova não conformidade atribuída',
        texto: nc.descricao.slice(0, 120),
        link: `/auditoria-interna/nao-conformidades/${nc.id}`,
        autorId: ator.usuarioId,
        destinatarios: [entrada.responsavel_id],
      });
      await this.auditar(ctx, meta, 'auditoria.nc.criar', nc.id);
      return paraNcDto(nc);
    });
  }

  listarAcoes(ator: UsuarioAutenticado, ncId: Id): Promise<AcaoCorretivaDto[]> {
    return this.executar(ator, async (ctx) => {
      const nc = await this.d.repo.buscarNaoConformidade(ctx, ncId);
      if (!nc) throw new ErroNaoEncontrado('Não conformidade não encontrada.');
      return (await this.d.repo.listarAcoes(ctx, ncId)).map(paraAcaoDto);
    });
  }

  criarAcao(ator: UsuarioAutenticado, ncId: Id, entrada: CriarAcaoCorretivaEntrada, meta: MetadadosRequisicao): Promise<AcaoCorretivaDto> {
    return this.executar(ator, async (ctx) => {
      const nc = await this.d.repo.buscarNaoConformidade(ctx, ncId);
      if (!nc) throw new ErroNaoEncontrado('Não conformidade não encontrada.');
      if (nc.status === StatusNaoConformidade.ENCERRADA) throw new ErroConflito('Não conformidade já encerrada.');
      if (nc.responsavelId !== ator.usuarioId && !this.podeGerenciar(ator)) throw new ErroProibido();

      const acao = await this.d.repo.criarAcao(ctx, ncId, entrada);
      if (nc.status === StatusNaoConformidade.ABERTA) {
        await this.d.repo.atualizarNaoConformidade(ctx, ncId, { status: StatusNaoConformidade.EM_TRATAMENTO });
      }
      await this.auditar(ctx, meta, 'auditoria.acao.criar', acao.id);
      return paraAcaoDto(acao);
    });
  }

  concluirAcao(ator: UsuarioAutenticado, acaoId: Id, entrada: ConcluirAcaoCorretivaEntrada, meta: MetadadosRequisicao): Promise<AcaoCorretivaDto> {
    return this.executar(ator, async (ctx) => {
      const acao = await this.d.repo.buscarAcao(ctx, acaoId);
      if (!acao) throw new ErroNaoEncontrado('Ação corretiva não encontrada.');
      if (acao.responsavelId !== ator.usuarioId && !this.podeGerenciar(ator)) throw new ErroProibido();

      const concluida = await this.d.repo.concluirAcao(ctx, acaoId, entrada.evidencia, this.d.relogio.agora());
      const todas = await this.d.repo.listarAcoes(ctx, acao.naoConformidadeId);
      if (todas.every((a) => a.concluidaEm !== null)) {
        await this.d.repo.atualizarNaoConformidade(ctx, acao.naoConformidadeId, {
          status: StatusNaoConformidade.AGUARDANDO_VERIFICACAO,
        });
      }
      await this.auditar(ctx, meta, 'auditoria.acao.concluir', acaoId);
      return paraAcaoDto(concluida);
    });
  }

  /** RN-AUD-02: encerramento só por verificador diferente do responsável e do executor. */
  verificarEficacia(
    ator: UsuarioAutenticado,
    ncId: Id,
    entrada: VerificarEficaciaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<NaoConformidadeDto> {
    return this.executar(ator, async (ctx) => {
      const nc = await this.d.repo.buscarNaoConformidade(ctx, ncId);
      if (!nc) throw new ErroNaoEncontrado('Não conformidade não encontrada.');
      if (nc.status === StatusNaoConformidade.ENCERRADA) throw new ErroConflito('Não conformidade já encerrada.');

      if (nc.responsavelId === ator.usuarioId) {
        throw new ErroProibido('O responsável pela não conformidade não pode verificar a própria eficácia.');
      }
      const acoes = await this.d.repo.listarAcoes(ctx, ncId);
      if (acoes.some((a) => a.responsavelId === ator.usuarioId)) {
        throw new ErroProibido('O executor da ação corretiva não pode verificar a própria eficácia.');
      }

      const atualizada = await this.d.repo.atualizarNaoConformidade(ctx, ncId, {
        status: entrada.eficaz ? StatusNaoConformidade.ENCERRADA : StatusNaoConformidade.EM_TRATAMENTO,
        verificadorId: ator.usuarioId,
        verificadaEm: this.d.relogio.agora(),
        eficaz: entrada.eficaz,
      });
      await this.auditar(ctx, meta, 'auditoria.nc.verificar_eficacia', ncId);
      return paraNcDto(atualizada);
    });
  }

  relatorioComparativo(ator: UsuarioAutenticado, auditoriaId: Id): Promise<RelatorioAuditoriaComparativoDto> {
    return this.executar(ator, async (ctx) => {
      const rel = await this.d.repo.relatorioComparativo(ctx, auditoriaId);
      if (!rel) throw new ErroNaoEncontrado('Auditoria não encontrada.');
      return rel;
    });
  }

  async listarPendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) => {
      const ncs = await this.d.repo.listarNaoConformidades(ctx, undefined, ator.usuarioId);
      return ncs
        .filter((nc) => nc.status !== StatusNaoConformidade.ENCERRADA)
        .map((nc) => ({
          tipo: TipoPendencia.AUDITORIA_INTERNA,
          id: nc.id,
          titulo: `Não conformidade: ${nc.descricao.slice(0, 80)}`,
          prazo: nc.prazo.toISOString(),
          link: `/auditoria-interna/nao-conformidades/${nc.id}`,
        }));
    });
  }
}

export function provedorPendenciasAuditoriaInterna(servico: ServicoAuditoriaInterna): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.AUD,
    listar: (ator) => servico.listarPendencias(ator),
  };
}
