import {
  AcaoPermissao,
  ModuloCodigo,
  StatusEmprestimo,
  StatusReservaObra,
  TipoObraBiblioteca,
  TipoPendencia,
  type AvaliarObraEntrada,
  type CriarEmprestimoEntrada,
  type CriarExemplarEntrada,
  type EmprestimoDto,
  type ExemplarDto,
  type Id,
  type ListarEmprestimosQuery,
  type ListarObrasQuery,
  type ObraAvaliacaoDto,
  type ObraDto,
  type PendenciaDto,
  type RegrasBibliotecaDto,
  type ReservaObraDto,
  type SalvarObraEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { Agendamento, LoggerWorker } from '../../compartilhado/fila/worker.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ArmazenamentoArquivos,
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type {
  EmprestimoRegistro,
  FonteRegrasBiblioteca,
  RepositorioBiblioteca,
  ReservaObraRegistro,
} from './ports.js';

const ENTIDADE = 'biblioteca';
const DIA_MS = 86_400_000;

function paraEmprestimoDto(e: EmprestimoRegistro): EmprestimoDto {
  return {
    id: e.id,
    exemplar_id: e.exemplarId,
    obra_id: e.obraId,
    obra_titulo: e.obraTitulo,
    codigo_patrimonio: e.codigoPatrimonio,
    usuario_id: e.usuarioId,
    retirado_em: e.retiradoEm.toISOString(),
    prazo_em: e.prazoEm.toISOString(),
    renovacoes: e.renovacoes,
    devolvido_em: e.devolvidoEm?.toISOString() ?? null,
    status: e.status,
  };
}

function paraReservaDto(r: ReservaObraRegistro): ReservaObraDto {
  return {
    id: r.id,
    obra_id: r.obraId,
    obra_titulo: r.obraTitulo,
    usuario_id: r.usuarioId,
    posicao_fila: r.posicaoFila,
    status: r.status,
    notificado_em: r.notificadoEm?.toISOString() ?? null,
    criado_em: r.criadoEm.toISOString(),
  };
}

export interface DependenciasServicoBiblioteca {
  uow: UnidadeTrabalho;
  repo: RepositorioBiblioteca;
  regras: FonteRegrasBiblioteca;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  verificador: VerificadorModulo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

export class ServicoBiblioteca {
  constructor(private readonly d: DependenciasServicoBiblioteca) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private podeGerenciar(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.BIB, AcaoPermissao.GERENCIAR);
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  listarObras(ator: UsuarioAutenticado, query: ListarObrasQuery): Promise<ResultadoPaginado<ObraDto>> {
    return this.executar(ator, (ctx) => this.d.repo.listarObras(ctx, query));
  }

  detalharObra(ator: UsuarioAutenticado, id: Id): Promise<ObraDto> {
    return this.executar(ator, async (ctx) => {
      const o = await this.d.repo.buscarObra(ctx, id);
      if (!o) throw new ErroNaoEncontrado('Obra não encontrada.');
      return o;
    });
  }

  salvarObra(ator: UsuarioAutenticado, entrada: SalvarObraEntrada, meta: MetadadosRequisicao, id?: Id): Promise<ObraDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const obra = id === undefined ? await this.d.repo.criarObra(ctx, entrada) : await this.d.repo.atualizarObra(ctx, id, entrada);
      await this.auditar(ctx, meta, id === undefined ? 'biblioteca.obra.criar' : 'biblioteca.obra.atualizar', obra.id);
      return obra;
    });
  }

  listarExemplares(ator: UsuarioAutenticado, obraId: Id): Promise<ExemplarDto[]> {
    return this.executar(ator, async (ctx) => {
      const o = await this.d.repo.buscarObra(ctx, obraId);
      if (!o) throw new ErroNaoEncontrado('Obra não encontrada.');
      return this.d.repo.listarExemplares(ctx, obraId);
    });
  }

  criarExemplar(ator: UsuarioAutenticado, obraId: Id, entrada: CriarExemplarEntrada, meta: MetadadosRequisicao): Promise<ExemplarDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const o = await this.d.repo.buscarObra(ctx, obraId);
      if (!o) throw new ErroNaoEncontrado('Obra não encontrada.');
      if (o.tipo !== TipoObraBiblioteca.FISICA) throw new ErroValidacao('Exemplares físicos se aplicam apenas a obras físicas.');
      const ex = await this.d.repo.criarExemplar(ctx, obraId, entrada);
      await this.auditar(ctx, meta, 'biblioteca.exemplar.criar', ex.id);
      return ex;
    });
  }

  obterRegras(ator: UsuarioAutenticado): Promise<RegrasBibliotecaDto> {
    return this.executar(ator, (ctx) => this.d.regras.obterRegras(ctx));
  }

  atualizarRegras(ator: UsuarioAutenticado, regras: RegrasBibliotecaDto, meta: MetadadosRequisicao): Promise<RegrasBibliotecaDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const salvo = await this.d.regras.salvarRegras(ctx, regras);
      await this.auditar(ctx, meta, 'biblioteca.regras.atualizar', 0);
      return salvo;
    });
  }

  listarEmprestimos(ator: UsuarioAutenticado, query: ListarEmprestimosQuery): Promise<ResultadoPaginado<EmprestimoDto>> {
    return this.executar(ator, async (ctx) => {
      const gerente = this.podeGerenciar(ator);
      const filtro: ListarEmprestimosQuery = {
        ...query,
        usuario_id: gerente ? query.usuario_id : ator.usuarioId,
      };
      const r = await this.d.repo.listarEmprestimos(ctx, filtro);
      return { ...r, itens: r.itens.map(paraEmprestimoDto) };
    });
  }

  /** RF-BIB-03 / RN-BIB-01 / RN-BIB-02: empréstimo respeitando limite e bloqueio por atraso. */
  emprestar(ator: UsuarioAutenticado, entrada: CriarEmprestimoEntrada, meta: MetadadosRequisicao): Promise<EmprestimoDto> {
    return this.executar(ator, async (ctx) => {
      const usuarioId = entrada.usuario_id && this.podeGerenciar(ator) ? entrada.usuario_id : ator.usuarioId;
      const agora = this.d.relogio.agora();

      if (await this.d.repo.possuiEmprestimoAtrasado(ctx, usuarioId, agora)) {
        throw new ErroConflito('Leitor possui empréstimo em atraso e está bloqueado para novos empréstimos.');
      }

      const regras = await this.d.regras.obterRegras(ctx);
      const ativos = await this.d.repo.contarEmprestimosAtivos(ctx, usuarioId);
      if (ativos >= regras.limite_itens) {
        throw new ErroConflito(`Limite máximo de ${regras.limite_itens} itens emprestados atingido.`);
      }

      const exemplar = await this.d.repo.buscarExemplar(ctx, entrada.exemplar_id);
      if (!exemplar) throw new ErroNaoEncontrado('Exemplar não encontrado.');
      if (!exemplar.disponivel) throw new ErroConflito('Exemplar indisponível para empréstimo.');

      const prazoEm = new Date(agora.getTime() + regras.dias_emprestimo * DIA_MS);
      await this.d.repo.definirDisponibilidadeExemplar(ctx, exemplar.id, false);
      const criado = await this.d.repo.criarEmprestimo(ctx, exemplar.id, usuarioId, agora, prazoEm);
      await this.auditar(ctx, meta, 'biblioteca.emprestimo.criar', criado.id);
      return paraEmprestimoDto(criado);
    });
  }

  /** RN-BIB-01: renovação se dentro do limite e sem fila de reserva aguardando. */
  renovar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<EmprestimoDto> {
    return this.executar(ator, async (ctx) => {
      const emp = await this.d.repo.buscarEmprestimo(ctx, id);
      if (!emp) throw new ErroNaoEncontrado('Empréstimo não encontrado.');
      if (emp.usuarioId !== ator.usuarioId && !this.podeGerenciar(ator)) throw new ErroProibido();
      if (emp.status !== StatusEmprestimo.ATIVO) throw new ErroConflito('Apenas empréstimos ativos podem ser renovados.');

      const agora = this.d.relogio.agora();
      if (emp.prazoEm < agora) throw new ErroConflito('Empréstimo em atraso não pode ser renovado.');

      const regras = await this.d.regras.obterRegras(ctx);
      if (emp.renovacoes >= regras.max_renovacoes) {
        throw new ErroConflito('Limite de renovações atingido.');
      }

      const fila = await this.d.repo.contarReservasAguardando(ctx, emp.obraId);
      if (fila > 0) {
        throw new ErroConflito('Há fila de reserva aguardando esta obra.');
      }

      const novoPrazo = new Date(emp.prazoEm.getTime() + regras.dias_emprestimo * DIA_MS);
      const atualizado = await this.d.repo.atualizarEmprestimo(ctx, id, {
        prazoEm: novoPrazo,
        renovacoes: emp.renovacoes + 1,
      });
      await this.auditar(ctx, meta, 'biblioteca.emprestimo.renovar', id);
      return paraEmprestimoDto(atualizado);
    });
  }

  devolver(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<EmprestimoDto> {
    return this.executar(ator, async (ctx) => {
      const emp = await this.d.repo.buscarEmprestimo(ctx, id);
      if (!emp) throw new ErroNaoEncontrado('Empréstimo não encontrado.');
      if (emp.usuarioId !== ator.usuarioId && !this.podeGerenciar(ator)) throw new ErroProibido();
      if (emp.status === StatusEmprestimo.DEVOLVIDO) throw new ErroConflito('Empréstimo já devolvido.');

      const agora = this.d.relogio.agora();
      await this.d.repo.definirDisponibilidadeExemplar(ctx, emp.exemplarId, true);
      const atualizado = await this.d.repo.atualizarEmprestimo(ctx, id, {
        status: StatusEmprestimo.DEVOLVIDO,
        devolvidoEm: agora,
      });

      const proxima = await this.d.repo.proximaReservaAguardando(ctx, emp.obraId);
      if (proxima) {
        await this.d.repo.atualizarReserva(ctx, proxima.id, { status: StatusReservaObra.DISPONIVEL, notificadoEm: agora });
        await this.d.notificador.notificar(ctx, {
          modulo: ModuloCodigo.BIB,
          tipo: 'biblioteca.reserva.disponivel',
          titulo: `Obra disponível: ${emp.obraTitulo}`,
          texto: 'Sua reserva está disponível para retirada.',
          link: `/biblioteca/obras/${emp.obraId}`,
          autorId: ator.usuarioId,
          destinatarios: [proxima.usuarioId],
          canalEmail: true,
        });
      }

      await this.auditar(ctx, meta, 'biblioteca.emprestimo.devolver', id);
      return paraEmprestimoDto(atualizado);
    });
  }

  reservar(ator: UsuarioAutenticado, obraId: Id, meta: MetadadosRequisicao): Promise<ReservaObraDto> {
    return this.executar(ator, async (ctx) => {
      const obra = await this.d.repo.buscarObra(ctx, obraId);
      if (!obra || !obra.ativo) throw new ErroNaoEncontrado('Obra não encontrada.');
      if (obra.tipo !== TipoObraBiblioteca.FISICA) throw new ErroValidacao('Reserva disponível apenas para obras físicas.');
      if (obra.exemplares_disponiveis > 0) throw new ErroConflito('Há exemplar disponível; solicite o empréstimo diretamente.');

      const r = await this.d.repo.criarReserva(ctx, obraId, ator.usuarioId);
      await this.auditar(ctx, meta, 'biblioteca.reserva.criar', r.id);
      return paraReservaDto(r);
    });
  }

  minhasReservas(ator: UsuarioAutenticado): Promise<ReservaObraDto[]> {
    return this.executar(ator, async (ctx) => (await this.d.repo.listarReservasUsuario(ctx, ator.usuarioId)).map(paraReservaDto));
  }

  /** RF-BIB-05: leitura/download de material digital autorizado. */
  async baixarDigital(ator: UsuarioAutenticado, obraId: Id): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const obra = await this.d.repo.buscarObra(ctx, obraId);
      if (!obra || !obra.ativo || obra.anexo_digital_id === null) {
        throw new ErroNaoEncontrado('Material digital não encontrado.');
      }
      return this.d.anexos.buscarAnexo(ctx, obra.anexo_digital_id);
    });
    if (!anexo) throw new ErroNaoEncontrado('Arquivo não encontrado.');
    const conteudo = await this.d.armazenamento.ler(anexo.chave);
    return { nome: anexo.nome_original, tipoMime: anexo.mime_real, conteudo };
  }

  listarAvaliacoes(ator: UsuarioAutenticado, obraId: Id): Promise<ObraAvaliacaoDto[]> {
    return this.executar(ator, async (ctx) => {
      const obra = await this.d.repo.buscarObra(ctx, obraId);
      if (!obra) throw new ErroNaoEncontrado('Obra não encontrada.');
      return this.d.repo.listarAvaliacoes(ctx, obraId);
    });
  }

  avaliar(ator: UsuarioAutenticado, obraId: Id, entrada: AvaliarObraEntrada, meta: MetadadosRequisicao): Promise<ObraAvaliacaoDto> {
    return this.executar(ator, async (ctx) => {
      const obra = await this.d.repo.buscarObra(ctx, obraId);
      if (!obra) throw new ErroNaoEncontrado('Obra não encontrada.');
      const av = await this.d.repo.salvarAvaliacao(ctx, obraId, ator.usuarioId, entrada.nota, entrada.comentario ?? null);
      await this.auditar(ctx, meta, 'biblioteca.obra.avaliar', av.id);
      return av;
    });
  }

  /** RF-BIB-07: marca empréstimos vencidos como ATRASADO e envia avisos. */
  async processarAvisosEmprestimos(empresaId: Id): Promise<number> {
    return this.d.uow.executar(empresaId, async (ctx) => {
      const agora = this.d.relogio.agora();
      const doisDias = new Date(agora.getTime() + 2 * DIA_MS);
      const ativos = await this.d.repo.listarEmprestimosAtivosParaAviso(ctx);
      let avisados = 0;

      for (const emp of ativos) {
        if (emp.prazoEm < agora) {
          if (emp.status !== StatusEmprestimo.ATRASADO) {
            await this.d.repo.atualizarEmprestimo(ctx, emp.id, { status: StatusEmprestimo.ATRASADO });
          }
          await this.d.notificador.notificar(ctx, {
            modulo: ModuloCodigo.BIB,
            tipo: 'biblioteca.emprestimo.atrasado',
            titulo: `Empréstimo em atraso: ${emp.obraTitulo}`,
            texto: 'Devolva o exemplar à biblioteca.',
            link: `/biblioteca/emprestimos`,
            autorId: emp.usuarioId,
            destinatarios: [emp.usuarioId],
            canalEmail: true,
          });
          avisados += 1;
        } else if (emp.prazoEm <= doisDias) {
          await this.d.notificador.notificar(ctx, {
            modulo: ModuloCodigo.BIB,
            tipo: 'biblioteca.emprestimo.vencendo',
            titulo: `Prazo próximo do vencimento: ${emp.obraTitulo}`,
            texto: null,
            link: `/biblioteca/emprestimos`,
            autorId: emp.usuarioId,
            destinatarios: [emp.usuarioId],
          });
          avisados += 1;
        }
      }
      return avisados;
    });
  }

  async listarPendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) => {
      const r = await this.d.repo.listarEmprestimos(ctx, {
        pagina: 1,
        por_pagina: 10,
        usuario_id: ator.usuarioId,
      });
      return r.itens
        .filter((e) => e.status === StatusEmprestimo.ATIVO || e.status === StatusEmprestimo.ATRASADO)
        .map((e) => ({
          tipo: TipoPendencia.BIBLIOTECA,
          id: e.id,
          titulo: `Devolução: ${e.obraTitulo}`,
          prazo: e.prazoEm.toISOString(),
          link: `/biblioteca/emprestimos`,
        }));
    });
  }
}

export function provedorPendenciasBiblioteca(servico: ServicoBiblioteca): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.BIB,
    listar: (ator) => servico.listarPendencias(ator),
  };
}

export function agendamentoAvisosBiblioteca(
  servico: ServicoBiblioteca,
  logger: LoggerWorker,
): Agendamento {
  return {
    nome: 'biblioteca.avisos_emprestimos',
    intervaloMs: 12 * 60 * 60_000,
    async executar(ctx) {
      const qtd = await servico.processarAvisosEmprestimos(ctx.empresaId).catch(() => 0);
      if (qtd > 0) logger.info({ empresaId: ctx.empresaId, avisados: qtd }, 'Avisos de biblioteca processados');
    },
  };
}
