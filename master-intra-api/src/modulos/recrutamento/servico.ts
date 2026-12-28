import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  ModuloCodigo,
  StatusCandidatura,
  StatusVaga,
  TipoDivulgacaoVaga,
  TipoPendencia,
  type AtualizarStatusCandidaturaEntrada,
  type AtualizarVagaEntrada,
  type AvaliacaoCandidatoDto,
  type CandidatoDto,
  type CandidaturaDto,
  type CandidaturaExternaEntrada,
  type CriarAvaliacaoCandidatoEntrada,
  type CriarCandidatoEntrada,
  type CriarIndicacaoEntrada,
  type CriarVagaEntrada,
  type Id,
  type IndicacaoDto,
  type ListarCandidatosQuery,
  type ListarCandidaturasQuery,
  type ListarVagasQuery,
  type MoverEtapaCandidaturaEntrada,
  type PendenciaDto,
  type QuadroVagaDto,
  type VagaDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { Agendamento, LoggerWorker } from '../../compartilhado/fila/worker.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  ServicoEmail,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type {
  AvaliacaoCandidatoRegistro,
  CandidatoRegistro,
  CandidaturaRegistro,
  EtapaVagaRegistro,
  FonteCurriculoPerfil,
  IndicacaoRegistro,
  RepositorioRecrutamento,
  VagaRegistro,
} from './ports.js';

const ENTIDADE_VAGA = 'vagas';
const ENTIDADE_CANDIDATO = 'candidatos';
const ENTIDADE_CANDIDATURA = 'candidaturas';
const ENTIDADE_INDICACAO = 'indicacoes';
const ENTIDADE_AVALIACAO = 'avaliacoes_candidato';

const ETAPAS_PADRAO = [
  { nome: 'Triagem', ordem: 1, sigilosa_gestor_atual: true },
  { nome: 'Entrevista RH', ordem: 2, sigilosa_gestor_atual: true },
  { nome: 'Entrevista Gestor', ordem: 3, sigilosa_gestor_atual: false },
  { nome: 'Proposta', ordem: 4, sigilosa_gestor_atual: false },
];

const MESES_RETENCAO_EXTERNO = 12;
const DIA_MS = 86_400_000;

function adicionarMeses(data: Date, meses: number): Date {
  const nova = new Date(data.getTime());
  nova.setUTCMonth(nova.getUTCMonth() + meses);
  return nova;
}

function calcularSigilo(vaga: VagaRegistro, etapa: EtapaVagaRegistro): boolean {
  if (etapa.sigilosaGestorAtual) return true;
  if (vaga.etapaVisivelGestorOrdem !== null && etapa.ordem < vaga.etapaVisivelGestorOrdem) {
    return true;
  }
  return false;
}

export interface DependenciasServicoRecrutamento {
  uow: UnidadeTrabalho;
  repo: RepositorioRecrutamento;
  fonteCurriculo: FonteCurriculoPerfil;
  verificador: VerificadorModulo;
  notificador: Notificador;
  email: ServicoEmail;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

export class ServicoRecrutamento {
  constructor(private readonly d: DependenciasServicoRecrutamento) {}

  // ---------------------------------------------------------------- Vagas (RF-REC-01/02)

  async criarVaga(ator: UsuarioAutenticado, entrada: CriarVagaEntrada, meta: MetadadosRequisicao): Promise<VagaDto> {
    this.exigirPermissao(ator, AcaoPermissao.CRIAR);
    const etapas = (entrada.etapas ?? ETAPAS_PADRAO).map((e) => ({
      nome: e.nome,
      ordem: e.ordem,
      sigilosaGestorAtual: e.sigilosa_gestor_atual ?? false,
    }));
    const vaga = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const criada = await this.d.repo.criarVaga(ctx, {
          titulo: entrada.titulo,
          descricaoHtml: sanitizarHtml(entrada.descricao_html),
          requisitosHtml: entrada.requisitos_html ? sanitizarHtml(entrada.requisitos_html) : null,
          tipoDivulgacao: entrada.tipo_divulgacao,
          departamentoId: entrada.departamento_id ?? null,
          cargoId: entrada.cargo_id ?? null,
          unidadeId: entrada.unidade_id ?? null,
          gestorId: entrada.gestor_id ?? ator.usuarioId,
          etapaVisivelGestorOrdem: entrada.etapa_visivel_gestor_ordem ?? null,
          etapas,
        });
        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.vaga.criar', ENTIDADE_VAGA, criada.id, null, {
          titulo: criada.titulo,
          tipo_divulgacao: criada.tipoDivulgacao,
        });
        return criada;
      },
      { usuarioId: ator.usuarioId },
    );
    return this.vagaDto(vaga);
  }

  async atualizarVaga(
    ator: UsuarioAutenticado,
    id: Id,
    entrada: AtualizarVagaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<VagaDto> {
    this.exigirPermissao(ator, AcaoPermissao.GERENCIAR);
    const agora = this.d.relogio.agora();
    const vaga = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const atual = await this.d.repo.buscarVagaPorId(ctx, id);
        if (!atual) throw new ErroNaoEncontrado();
        const publicadaEm =
          entrada.status === StatusVaga.ABERTA && atual.publicadaEm === null ? agora : atual.publicadaEm;
        const encerradaEm =
          entrada.status === StatusVaga.ENCERRADA || entrada.status === StatusVaga.CANCELADA ? agora : atual.encerradaEm;
        const atualizada = await this.d.repo.atualizarVaga(ctx, id, {
          ...(entrada.titulo !== undefined ? { titulo: entrada.titulo } : {}),
          ...(entrada.descricao_html !== undefined ? { descricaoHtml: sanitizarHtml(entrada.descricao_html) } : {}),
          ...(entrada.requisitos_html !== undefined
            ? { requisitosHtml: entrada.requisitos_html ? sanitizarHtml(entrada.requisitos_html) : null }
            : {}),
          ...(entrada.tipo_divulgacao !== undefined ? { tipoDivulgacao: entrada.tipo_divulgacao } : {}),
          ...(entrada.departamento_id !== undefined ? { departamentoId: entrada.departamento_id } : {}),
          ...(entrada.cargo_id !== undefined ? { cargoId: entrada.cargo_id } : {}),
          ...(entrada.unidade_id !== undefined ? { unidadeId: entrada.unidade_id } : {}),
          ...(entrada.gestor_id !== undefined ? { gestorId: entrada.gestor_id } : {}),
          ...(entrada.status !== undefined ? { status: entrada.status, publicadaEm, encerradaEm } : {}),
          ...(entrada.etapa_visivel_gestor_ordem !== undefined
            ? { etapaVisivelGestorOrdem: entrada.etapa_visivel_gestor_ordem }
            : {}),
        });
        if (!atualizada) throw new ErroNaoEncontrado();
        await this.auditar(
          ctx,
          ator.usuarioId,
          meta,
          'recrutamento.vaga.atualizar',
          ENTIDADE_VAGA,
          id,
          { status: atual.status },
          { status: atualizada.status },
        );
        return atualizada;
      },
      { usuarioId: ator.usuarioId },
    );
    return this.vagaDto(vaga);
  }

  async listarVagas(ator: UsuarioAutenticado, query: ListarVagasQuery): Promise<ResultadoPaginado<VagaDto>> {
    const podeGerenciar = this.podeGerenciar(ator);
    const statusFiltro = podeGerenciar ? query.status : StatusVaga.ABERTA;
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const res = await this.d.repo.listarVagas(
          ctx,
          {
            ...(statusFiltro ? { status: statusFiltro } : {}),
            ...(query.tipo_divulgacao ? { tipoDivulgacao: query.tipo_divulgacao } : {}),
            ...(query.termo ? { termo: query.termo } : {}),
          },
          query,
        );
        return { itens: res.itens.map((v) => this.vagaDto(v)), paginacao: res.paginacao };
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async obterVaga(ator: UsuarioAutenticado, id: Id): Promise<VagaDto> {
    const podeGerenciar = this.podeGerenciar(ator);
    const vaga = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.d.repo.buscarVagaPorId(ctx, id),
      { usuarioId: ator.usuarioId },
    );
    if (!vaga) throw new ErroNaoEncontrado();
    if (!podeGerenciar && vaga.status !== StatusVaga.ABERTA) throw new ErroNaoEncontrado();
    return this.vagaDto(vaga);
  }

  // ---------------------------------------------------------------- Base de Currículos (RF-REC-04, RN-REC-02)

  async cadastrarCandidatoExterno(
    ator: UsuarioAutenticado,
    entrada: CriarCandidatoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CandidatoDto> {
    this.exigirPermissao(ator, AcaoPermissao.CRIAR);
    const agora = this.d.relogio.agora();
    const eliminarEm = adicionarMeses(agora, MESES_RETENCAO_EXTERNO);
    const candidato = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const criado = await this.d.repo.criarCandidato(ctx, {
          nome: entrada.nome,
          email: entrada.email.toLowerCase(),
          telefone: entrada.telefone ?? null,
          curriculoResumo: entrada.curriculo_resumo ?? null,
          anexoCurriculoId: entrada.anexo_curriculo_id ?? null,
          aceitePrivacidadeEm: agora,
          eliminarEm,
          usuarioId: null,
        });
        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.candidato.criar', ENTIDADE_CANDIDATO, criado.id, null, {
          eliminar_em: eliminarEm.toISOString(),
        });
        return criado;
      },
      { usuarioId: ator.usuarioId },
    );
    return this.candidatoDto(candidato);
  }

  async listarCandidatos(ator: UsuarioAutenticado, query: ListarCandidatosQuery): Promise<ResultadoPaginado<CandidatoDto>> {
    this.exigirPermissao(ator, AcaoPermissao.GERENCIAR);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const res = await this.d.repo.listarCandidatos(
          ctx,
          {
            ...(query.termo ? { termo: query.termo } : {}),
            ...(query.apenas_internos !== undefined ? { apenasInternos: query.apenas_internos } : {}),
          },
          query,
        );
        return { itens: res.itens.map(this.candidatoDto), paginacao: res.paginacao };
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async renovarPrivacidadeCandidato(
    ator: UsuarioAutenticado,
    candidatoId: Id,
    meta: MetadadosRequisicao,
  ): Promise<CandidatoDto> {
    this.exigirPermissao(ator, AcaoPermissao.GERENCIAR);
    const agora = this.d.relogio.agora();
    const novoPrazo = adicionarMeses(agora, MESES_RETENCAO_EXTERNO);
    const atualizado = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const res = await this.d.repo.renovarPrivacidadeCandidato(ctx, candidatoId, agora, novoPrazo);
        if (!res) throw new ErroNaoEncontrado();
        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.candidato.renovar_lgpd', ENTIDADE_CANDIDATO, candidatoId, null, {
          eliminar_em: novoPrazo.toISOString(),
        });
        return res;
      },
      { usuarioId: ator.usuarioId },
    );
    return this.candidatoDto(atualizado);
  }

  async descartarCandidatosExpirados(ctx: ContextoTransacao, agora: Date): Promise<number> {
    return this.d.repo.eliminarCandidatosExpirados(ctx, agora);
  }

  // ---------------------------------------------------------------- Candidaturas (RF-REC-03/05/08, RN-REC-01/02)

  async candidatarInternamente(
    ator: UsuarioAutenticado,
    vagaId: Id,
    meta: MetadadosRequisicao,
  ): Promise<CandidaturaDto> {
    const agora = this.d.relogio.agora();
    const { candidatura } = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const vaga = await this.d.repo.buscarVagaPorId(ctx, vagaId);
        if (!vaga || vaga.status !== StatusVaga.ABERTA) throw new ErroNaoEncontrado();
        if (vaga.tipoDivulgacao === TipoDivulgacaoVaga.EXTERNA) {
          throw new ErroValidacao('Esta vaga é exclusiva para candidatos externos.');
        }
        const primeiraEtapa = [...vaga.etapas].sort((a, b) => a.ordem - b.ordem)[0];
        if (!primeiraEtapa) throw new ErroValidacao('A vaga não possui etapas configuradas.');

        const jaExiste = await this.d.repo.buscarCandidaturaAtivaNaVaga(ctx, vagaId, { usuarioId: ator.usuarioId });
        if (jaExiste) throw new ErroConflito('Você já se candidatou a esta vaga.');

        // Garante registro na base única de currículos usando o currículo do perfil (RF-REC-03).
        let candidato = await this.d.repo.buscarCandidatoPorUsuario(ctx, ator.usuarioId);
        if (!candidato) {
          const perfil = await this.d.fonteCurriculo.obterCurriculoColaborador(ctx, ator.usuarioId);
          if (!perfil) throw new ErroNaoEncontrado('Perfil do colaborador não encontrado.');
          candidato = await this.d.repo.criarCandidato(ctx, {
            nome: perfil.nome,
            email: perfil.email,
            telefone: null,
            curriculoResumo: perfil.resumo,
            anexoCurriculoId: null,
            aceitePrivacidadeEm: agora,
            eliminarEm: adicionarMeses(agora, 120),
            usuarioId: ator.usuarioId,
          });
        }

        const sigilosa = calcularSigilo(vaga, primeiraEtapa);
        const criada = await this.d.repo.criarCandidatura(ctx, {
          vagaId,
          etapaId: primeiraEtapa.id,
          candidatoId: candidato.id,
          usuarioId: ator.usuarioId,
          interna: true,
          sigilosa,
          status: StatusCandidatura.ATIVA,
        });

        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.candidatura.interna', ENTIDADE_CANDIDATURA, criada.id, null, {
          vaga_id: vagaId,
          sigilosa,
        });

        if (!criada.sigilosa && vaga.gestorId !== ator.usuarioId) {
          await this.d.notificador.notificar(ctx, {
            modulo: ModuloCodigo.REC,
            tipo: 'NOVA_CANDIDATURA',
            titulo: `Nova candidatura em ${vaga.titulo}`,
            texto: `${criada.nomeCandidato} candidatou-se à vaga.`,
            link: `/recrutamento/vagas/${vagaId}`,
            autorId: ator.usuarioId,
            destinatarios: [vaga.gestorId],
          });
        }

        return { candidatura: criada };
      },
      { usuarioId: ator.usuarioId },
    );

    return this.candidaturaDto(candidatura);
  }

  async registrarCandidaturaExterna(
    ator: UsuarioAutenticado,
    vagaId: Id,
    entrada: CandidaturaExternaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CandidaturaDto> {
    this.exigirPermissao(ator, AcaoPermissao.CRIAR);
    const agora = this.d.relogio.agora();
    const eliminarEm = adicionarMeses(agora, MESES_RETENCAO_EXTERNO);

    const candidatura = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const vaga = await this.d.repo.buscarVagaPorId(ctx, vagaId);
        if (!vaga || vaga.status !== StatusVaga.ABERTA) throw new ErroNaoEncontrado();
        if (vaga.tipoDivulgacao === TipoDivulgacaoVaga.INTERNA) {
          throw new ErroValidacao('Esta vaga é exclusiva para candidatos internos.');
        }
        const primeiraEtapa = [...vaga.etapas].sort((a, b) => a.ordem - b.ordem)[0];
        if (!primeiraEtapa) throw new ErroValidacao('A vaga não possui etapas configuradas.');

        let candidato = await this.d.repo.buscarCandidatoPorEmail(ctx, entrada.email.toLowerCase());
        if (!candidato) {
          candidato = await this.d.repo.criarCandidato(ctx, {
            nome: entrada.nome,
            email: entrada.email.toLowerCase(),
            telefone: entrada.telefone ?? null,
            curriculoResumo: entrada.curriculo_resumo ?? null,
            anexoCurriculoId: entrada.anexo_curriculo_id ?? null,
            aceitePrivacidadeEm: agora,
            eliminarEm,
            usuarioId: null,
          });
        }

        const jaExiste = await this.d.repo.buscarCandidaturaAtivaNaVaga(ctx, vagaId, { candidatoId: candidato.id });
        if (jaExiste) throw new ErroConflito('Este candidato já possui candidatura ativa nesta vaga.');

        const criada = await this.d.repo.criarCandidatura(ctx, {
          vagaId,
          etapaId: primeiraEtapa.id,
          candidatoId: candidato.id,
          usuarioId: null,
          interna: false,
          sigilosa: false,
          status: StatusCandidatura.ATIVA,
        });

        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.candidatura.externa', ENTIDADE_CANDIDATURA, criada.id, null, {
          vaga_id: vagaId,
          candidato_id: candidato.id,
        });
        return criada;
      },
      { usuarioId: ator.usuarioId },
    );

    return this.candidaturaDto(candidatura);
  }

  async listarMinhasCandidaturas(ator: UsuarioAutenticado): Promise<CandidaturaDto[]> {
    const lista = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.d.repo.listarMinhasCandidaturas(ctx, ator.usuarioId),
      { usuarioId: ator.usuarioId },
    );
    return lista.map(this.candidaturaDto);
  }

  async listarCandidaturasDaVaga(
    ator: UsuarioAutenticado,
    vagaId: Id,
    query: ListarCandidaturasQuery,
  ): Promise<ResultadoPaginado<CandidaturaDto>> {
    this.exigirAcessoEquipeOuRh(ator);
    const podeRh = this.podeGerenciar(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const vaga = await this.d.repo.buscarVagaPorId(ctx, vagaId);
        if (!vaga) throw new ErroNaoEncontrado();
        const todas = await this.d.repo.listarTodasCandidaturasDaVaga(ctx, vagaId);
        const filtradasPorSigilo = await this.filtrarSigiloGestor(ctx, ator, todas, podeRh);
        const filtradas = filtradasPorSigilo.filter(
          (c) =>
            (query.etapa_id === undefined || c.etapaId === query.etapa_id) &&
            (query.status === undefined || c.status === query.status),
        );
        const inicio = (query.pagina - 1) * query.por_pagina;
        return {
          itens: filtradas.slice(inicio, inicio + query.por_pagina).map(this.candidaturaDto),
          paginacao: calcularPaginacaoMeta(query, filtradas.length),
        };
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async obterQuadroVaga(ator: UsuarioAutenticado, vagaId: Id): Promise<QuadroVagaDto> {
    this.exigirAcessoEquipeOuRh(ator);
    const podeRh = this.podeGerenciar(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const vaga = await this.d.repo.buscarVagaPorId(ctx, vagaId);
        if (!vaga) throw new ErroNaoEncontrado();
        const todas = await this.d.repo.listarTodasCandidaturasDaVaga(ctx, vagaId);
        const visiveis = await this.filtrarSigiloGestor(ctx, ator, todas, podeRh);
        return {
          vaga_id: vaga.id,
          titulo: vaga.titulo,
          colunas: [...vaga.etapas]
            .sort((a, b) => a.ordem - b.ordem)
            .map((etapa) => ({
              etapa: this.etapaDto(etapa),
              candidaturas: visiveis.filter((c) => c.etapaId === etapa.id).map(this.candidaturaDto),
            })),
        };
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async moverEtapaCandidatura(
    ator: UsuarioAutenticado,
    candidaturaId: Id,
    entrada: MoverEtapaCandidaturaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CandidaturaDto> {
    this.exigirPermissao(ator, AcaoPermissao.GERENCIAR);
    const { atualizada, vagaTitulo } = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const atual = await this.d.repo.buscarCandidaturaPorId(ctx, candidaturaId);
        if (!atual) throw new ErroNaoEncontrado();
        const vaga = await this.d.repo.buscarVagaPorId(ctx, atual.vagaId);
        if (!vaga) throw new ErroNaoEncontrado();
        const etapa = await this.d.repo.buscarEtapaPorId(ctx, atual.vagaId, entrada.etapa_id);
        if (!etapa) throw new ErroNaoEncontrado('Etapa não pertence a esta vaga.');

        const sigilosa = atual.interna ? calcularSigilo(vaga, etapa) : false;
        const movida = await this.d.repo.moverEtapaCandidatura(ctx, candidaturaId, etapa.id, sigilosa);
        if (!movida) throw new ErroNaoEncontrado();

        await this.auditar(
          ctx,
          ator.usuarioId,
          meta,
          'recrutamento.candidatura.mover_etapa',
          ENTIDADE_CANDIDATURA,
          candidaturaId,
          { etapa_id: atual.etapaId, sigilosa: atual.sigilosa },
          { etapa_id: movida.etapaId, sigilosa: movida.sigilosa },
        );
        // RF-REC-08: informa o candidato sobre cada mudança de etapa.
        if (movida.usuarioId !== null) {
          await this.d.notificador.notificar(ctx, {
            modulo: ModuloCodigo.REC,
            tipo: 'CANDIDATURA_ETAPA_ALTERADA',
            titulo: `Atualização na vaga ${vaga.titulo}`,
            texto: `Sua candidatura avançou para a etapa: ${movida.etapaNome}.`,
            link: `/recrutamento/minhas-candidaturas`,
            autorId: ator.usuarioId,
            destinatarios: [movida.usuarioId],
          });
        }
        return { atualizada: movida, vagaTitulo: vaga.titulo };
      },
      { usuarioId: ator.usuarioId },
    );

    if (atualizada.usuarioId === null && atualizada.emailCandidato) {
      await this.d.email.enviar({
        para: [atualizada.emailCandidato],
        assunto: `Atualização no processo seletivo: ${vagaTitulo}`,
        texto: `Olá ${atualizada.nomeCandidato}, sua candidatura passou para a etapa: ${atualizada.etapaNome}.`,
        html: `<p>Olá ${atualizada.nomeCandidato},</p><p>Sua candidatura para <strong>${vagaTitulo}</strong> passou para a etapa: <strong>${atualizada.etapaNome}</strong>.</p>`,
      });
    }

    return this.candidaturaDto(atualizada);
  }

  async atualizarStatusCandidatura(
    ator: UsuarioAutenticado,
    candidaturaId: Id,
    entrada: AtualizarStatusCandidaturaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CandidaturaDto> {
    this.exigirPermissao(ator, AcaoPermissao.GERENCIAR);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const atual = await this.d.repo.buscarCandidaturaPorId(ctx, candidaturaId);
        if (!atual) throw new ErroNaoEncontrado();
        const atualizada = await this.d.repo.atualizarStatusCandidatura(ctx, candidaturaId, entrada.status);
        if (!atualizada) throw new ErroNaoEncontrado();
        await this.auditar(
          ctx,
          ator.usuarioId,
          meta,
          'recrutamento.candidatura.status',
          ENTIDADE_CANDIDATURA,
          candidaturaId,
          { status: atual.status },
          { status: atualizada.status },
        );
        return this.candidaturaDto(atualizada);
      },
      { usuarioId: ator.usuarioId },
    );
  }

  // ---------------------------------------------------------------- Indicações (RF-REC-06)

  async criarIndicacao(
    ator: UsuarioAutenticado,
    vagaId: Id,
    entrada: CriarIndicacaoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<IndicacaoDto> {
    const ind = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const vaga = await this.d.repo.buscarVagaPorId(ctx, vagaId);
        if (!vaga || vaga.status !== StatusVaga.ABERTA) throw new ErroNaoEncontrado();
        const candidato = await this.d.repo.buscarCandidatoPorEmail(ctx, entrada.email_indicado.toLowerCase());
        const criada = await this.d.repo.criarIndicacao(ctx, {
          vagaId,
          indicadoPorId: ator.usuarioId,
          candidatoId: candidato?.id ?? null,
          nomeIndicado: entrada.nome_indicado,
          emailIndicado: entrada.email_indicado.toLowerCase(),
          observacoes: entrada.observacoes ?? null,
        });
        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.indicacao.criar', ENTIDADE_INDICACAO, criada.id, null, {
          vaga_id: vagaId,
        });
        return criada;
      },
      { usuarioId: ator.usuarioId },
    );
    return this.indicacaoDto(ind);
  }

  async listarIndicacoesDaVaga(ator: UsuarioAutenticado, vagaId: Id): Promise<IndicacaoDto[]> {
    this.exigirPermissao(ator, AcaoPermissao.GERENCIAR);
    const lista = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.d.repo.listarIndicacoesDaVaga(ctx, vagaId),
      { usuarioId: ator.usuarioId },
    );
    return lista.map(this.indicacaoDto);
  }

  // ---------------------------------------------------------------- Avaliações (RF-REC-07)

  async avaliarCandidatura(
    ator: UsuarioAutenticado,
    candidaturaId: Id,
    entrada: CriarAvaliacaoCandidatoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<AvaliacaoCandidatoDto> {
    this.exigirAcessoEquipeOuRh(ator);
    const podeRh = this.podeGerenciar(ator);
    const av = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const cand = await this.d.repo.buscarCandidaturaPorId(ctx, candidaturaId);
        if (!cand) throw new ErroNaoEncontrado();
        if (await this.estaOcultaParaAtor(ctx, ator, cand, podeRh)) throw new ErroNaoEncontrado();
        const criada = await this.d.repo.criarAvaliacao(ctx, {
          candidaturaId,
          avaliadorId: ator.usuarioId,
          nota: entrada.nota ?? null,
          comentario: entrada.comentario ?? null,
          recomendacao: entrada.recomendacao ?? null,
        });
        await this.auditar(ctx, ator.usuarioId, meta, 'recrutamento.avaliacao.criar', ENTIDADE_AVALIACAO, criada.id, null, {
          candidatura_id: candidaturaId,
          nota: criada.nota,
        });
        return criada;
      },
      { usuarioId: ator.usuarioId },
    );
    return this.avaliacaoDto(av);
  }

  async listarAvaliacoes(ator: UsuarioAutenticado, candidaturaId: Id): Promise<AvaliacaoCandidatoDto[]> {
    this.exigirAcessoEquipeOuRh(ator);
    const podeRh = this.podeGerenciar(ator);
    const lista = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const cand = await this.d.repo.buscarCandidaturaPorId(ctx, candidaturaId);
        if (!cand) throw new ErroNaoEncontrado();
        if (await this.estaOcultaParaAtor(ctx, ator, cand, podeRh)) throw new ErroNaoEncontrado();
        return this.d.repo.listarAvaliacoesDaCandidatura(ctx, candidaturaId);
      },
      { usuarioId: ator.usuarioId },
    );
    return lista.map(this.avaliacaoDto);
  }

  // ---------------------------------------------------------------- Pendências (RF-INI-11)

  async listarPendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    if (!this.podeGerenciar(ator)) return [];
    const vagas = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.d.repo.listarVagas(ctx, { status: StatusVaga.ABERTA }, { pagina: 1, por_pagina: 5 }),
      { usuarioId: ator.usuarioId },
    );
    return vagas.itens.map((v) => ({
      tipo: TipoPendencia.RECRUTAMENTO,
      id: v.id,
      titulo: `Vaga aberta: ${v.titulo}`,
      prazo: null,
      link: `/recrutamento/vagas/${v.id}`,
    }));
  }

  // ---------------------------------------------------------------- Helpers privados

  private podeGerenciar(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.REC, AcaoPermissao.GERENCIAR);
  }

  private exigirPermissao(ator: UsuarioAutenticado, acao: AcaoPermissao): void {
    if (!this.d.verificador.podeNoModulo(ator, ModuloCodigo.REC, acao)) {
      throw new ErroProibido();
    }
  }

  private exigirAcessoEquipeOuRh(ator: UsuarioAutenticado): void {
    if (
      !this.d.verificador.podeNoModulo(ator, ModuloCodigo.REC, AcaoPermissao.GERENCIAR) &&
      !this.d.verificador.podeNoModulo(ator, ModuloCodigo.REC, AcaoPermissao.VISUALIZAR)
    ) {
      throw new ErroProibido();
    }
  }

  private async estaOcultaParaAtor(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    c: CandidaturaRegistro,
    podeRh: boolean,
  ): Promise<boolean> {
    if (podeRh) return false;
    if (!c.interna || !c.sigilosa || c.usuarioId === null) return false;
    if (c.usuarioId === ator.usuarioId) return false;
    return this.d.repo.ehGestorAtualDoColaborador(ctx, ator.usuarioId, c.usuarioId);
  }

  private async filtrarSigiloGestor(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    lista: readonly CandidaturaRegistro[],
    podeRh: boolean,
  ): Promise<CandidaturaRegistro[]> {
    if (podeRh) return [...lista];
    const resultado: CandidaturaRegistro[] = [];
    for (const c of lista) {
      if (!(await this.estaOcultaParaAtor(ctx, ator, c, false))) {
        resultado.push(c);
      }
    }
    return resultado;
  }

  private async auditar(
    ctx: ContextoTransacao,
    atorId: Id,
    meta: MetadadosRequisicao,
    acao: string,
    entidade: string,
    entidadeId: Id | null,
    antes: Record<string, unknown> | null,
    depois: Record<string, unknown> | null,
  ): Promise<void> {
    await this.d.auditoria.registrar(ctx, {
      atorId,
      acao,
      entidade,
      entidadeId,
      ...(antes !== null || depois !== null
        ? { antesDepois: paraJson({ antes, depois }) }
        : {}),
      ipHash: meta.ipHash,
      idRequisicao: meta.idRequisicao,
    });
  }

  private etapaDto = (e: EtapaVagaRegistro) => ({
    id: e.id,
    vaga_id: e.vagaId,
    nome: e.nome,
    ordem: e.ordem,
    sigilosa_gestor_atual: e.sigilosaGestorAtual,
  });

  private vagaDto = (v: VagaRegistro): VagaDto => ({
    id: v.id,
    titulo: v.titulo,
    descricao_html: v.descricaoHtml,
    requisitos_html: v.requisitosHtml,
    tipo_divulgacao: v.tipoDivulgacao,
    departamento_id: v.departamentoId,
    cargo_id: v.cargoId,
    unidade_id: v.unidadeId,
    gestor_id: v.gestorId,
    status: v.status,
    etapa_visivel_gestor_ordem: v.etapaVisivelGestorOrdem,
    publicada_em: v.publicadaEm ? v.publicadaEm.toISOString() : null,
    encerrada_em: v.encerradaEm ? v.encerradaEm.toISOString() : null,
    criado_em: v.criadoEm.toISOString(),
    etapas: v.etapas.map(this.etapaDto),
  });

  private candidatoDto = (c: CandidatoRegistro): CandidatoDto => ({
    id: c.id,
    nome: c.nome,
    email: c.email,
    telefone: c.telefone,
    curriculo_resumo: c.curriculoResumo,
    anexo_curriculo_id: c.anexoCurriculoId,
    aceite_privacidade_em: c.aceitePrivacidadeEm.toISOString(),
    eliminar_em: c.eliminarEm.toISOString(),
    usuario_id: c.usuarioId,
    criado_em: c.criadoEm.toISOString(),
  });

  private candidaturaDto = (c: CandidaturaRegistro): CandidaturaDto => ({
    id: c.id,
    vaga_id: c.vagaId,
    etapa_id: c.etapaId,
    etapa_nome: c.etapaNome,
    etapa_ordem: c.etapaOrdem,
    candidato_id: c.candidatoId,
    usuario_id: c.usuarioId,
    nome_candidato: c.nomeCandidato,
    email_candidato: c.emailCandidato,
    interna: c.interna,
    sigilosa: c.sigilosa,
    status: c.status,
    curriculo_resumo: c.curriculoResumo,
    criado_em: c.criadoEm.toISOString(),
    atualizado_em: c.atualizadoEm.toISOString(),
  });

  private indicacaoDto = (i: IndicacaoRegistro): IndicacaoDto => ({
    id: i.id,
    vaga_id: i.vagaId,
    indicado_por_id: i.indicadoPorId,
    candidato_id: i.candidatoId,
    nome_indicado: i.nomeIndicado,
    email_indicado: i.emailIndicado,
    observacoes: i.observacoes,
    criado_em: i.criadoEm.toISOString(),
  });

  private avaliacaoDto = (a: AvaliacaoCandidatoRegistro): AvaliacaoCandidatoDto => ({
    id: a.id,
    candidatura_id: a.candidaturaId,
    avaliador_id: a.avaliadorId,
    nota: a.nota,
    comentario: a.comentario,
    recomendacao: a.recomendacao,
    criado_em: a.criadoEm.toISOString(),
  });
}

export function provedorPendenciasRecrutamento(servico: ServicoRecrutamento): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.REC,
    listar: (ator) => servico.listarPendencias(ator),
  };
}

/** Job diário LGPD (RN-REC-02): elimina currículos externos após 12 meses sem renovação. */
export function agendamentoDescarteCurriculos(
  servico: ServicoRecrutamento,
  logger: LoggerWorker,
): Agendamento {
  return {
    nome: 'recrutamento.descarte_curriculos',
    intervaloMs: DIA_MS,
    async executar(ctx, agora) {
      const removidos = await servico.descartarCandidatosExpirados(ctx, agora);
      if (removidos > 0) {
        logger.info({ removidos, empresaId: ctx.empresaId }, 'currículos externos expirados eliminados');
      }
    },
  };
}
