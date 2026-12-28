import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  dadosHoleriteSchema,
  FormatoExportacao,
  FormatoImportacaoHolerite,
  ModuloCodigo,
  StatusDivergenciaHolerite,
  StatusImportacaoHolerite,
  TipoPendencia,
  type AtualizarTipoHoleriteEntrada,
  type CriarDivergenciaEntrada,
  type CriarTipoHoleriteEntrada,
  type DadosHoleriteDto,
  type DivergenciaHoleriteDto,
  type HoleriteDetalheDto,
  type HoleriteResumoDto,
  type Id,
  type ImportacaoHoleriteDto,
  type ImportarHoleriteApiEntrada,
  type ImportarHoleriteEntrada,
  type InconsistenciaHoleriteDto,
  type ListarDivergenciasQuery,
  type ListarHoleritesQuery,
  type ListarImportacoesQuery,
  type PendenciaDto,
  type ReautenticarHoleriteResposta,
  type ResponderDivergenciaEntrada,
  type TipoHoleriteDto,
} from '@master-intra/contratos';
import { ehAdminGeral, type MetadadosRequisicao, type UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  CifraCampos,
  ContextoTransacao,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { assinarJwt, verificarJwt } from '../../compartilhado/seguranca/jwt.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type {
  ConfirmadorIdentidade,
  DivergenciaHoleriteRegistro,
  GeradorPdfHolerite,
  HoleriteParser,
  HoleriteRegistro,
  ImportacaoHoleriteRegistro,
  RepositorioHolerites,
  TipoHoleriteRegistro,
} from './ports.js';

const ENTIDADE_TIPO = 'tipos_holerite';
const ENTIDADE_IMPORTACAO = 'importacoes_holerite';
const ENTIDADE_HOLERITE = 'holerites';
const ENTIDADE_DIVERGENCIA = 'holerite_divergencias';
const MINUTOS_REAUTENTICACAO_PADRAO = 15;

export interface DependenciasServicoHolerites {
  uow: UnidadeTrabalho;
  repo: RepositorioHolerites;
  parsers: readonly HoleriteParser[];
  cifra: CifraCampos;
  pdf: GeradorPdfHolerite;
  identidade: ConfirmadorIdentidade;
  verificador: VerificadorModulo & {
    pode(
      sujeito: UsuarioAutenticado,
      modulo: ModuloCodigo,
      acao: AcaoPermissao,
      recurso?: { nome?: string; donoId?: Id },
    ): Promise<boolean>;
  };
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  segredoReautenticacao: string;
  minutosReautenticacao?: number | undefined;
}

export class ServicoHolerites {
  private readonly parsersPorFormato: ReadonlyMap<FormatoImportacaoHolerite, HoleriteParser>;
  private readonly minutosReautenticacao: number;

  constructor(private readonly d: DependenciasServicoHolerites) {
    this.parsersPorFormato = new Map(d.parsers.map((p) => [p.formato, p]));
    this.minutosReautenticacao = d.minutosReautenticacao ?? MINUTOS_REAUTENTICACAO_PADRAO;
  }

  // ---------------------------------------------------------------- Tipos (RF-HOL-05)

  async listarTipos(ator: UsuarioAutenticado): Promise<TipoHoleriteDto[]> {
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => (await this.d.repo.listarTipos(ctx)).map(this.tipoDto),
      { usuarioId: ator.usuarioId },
    );
  }

  async criarTipo(ator: UsuarioAutenticado, entrada: CriarTipoHoleriteEntrada, meta: MetadadosRequisicao): Promise<TipoHoleriteDto> {
    this.exigirRh(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const existente = await this.d.repo.buscarTipoPorCodigo(ctx, entrada.codigo);
        if (existente) throw new ErroConflito('Já existe um tipo de holerite com este código.');
        const criado = await this.d.repo.criarTipo(ctx, entrada);
        await this.auditar(ctx, ator.usuarioId, meta, 'holerite.tipo.criar', ENTIDADE_TIPO, criado.id, null, {
          codigo: criado.codigo,
          nome: criado.nome,
        });
        return this.tipoDto(criado);
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async atualizarTipo(
    ator: UsuarioAutenticado,
    id: Id,
    entrada: AtualizarTipoHoleriteEntrada,
    meta: MetadadosRequisicao,
  ): Promise<TipoHoleriteDto> {
    this.exigirRh(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const atual = await this.d.repo.buscarTipoPorId(ctx, id);
        if (!atual) throw new ErroNaoEncontrado();
        const atualizado = await this.d.repo.atualizarTipo(ctx, id, entrada);
        if (!atualizado) throw new ErroNaoEncontrado();
        await this.auditar(
          ctx,
          ator.usuarioId,
          meta,
          'holerite.tipo.atualizar',
          ENTIDADE_TIPO,
          id,
          { nome: atual.nome, ativo: atual.ativo, ordem: atual.ordem },
          { nome: atualizado.nome, ativo: atualizado.ativo, ordem: atualizado.ordem },
        );
        return this.tipoDto(atualizado);
      },
      { usuarioId: ator.usuarioId },
    );
  }

  // ---------------------------------------------------------------- Importação e Conferência (RF-HOL-03/04/06, RN-HOL-03, RF-API-04)

  async importar(
    ator: UsuarioAutenticado,
    entrada: ImportarHoleriteEntrada,
    meta: MetadadosRequisicao,
    opcoes: { publicarAutomaticamente?: boolean; viaApi?: boolean } = {},
  ): Promise<ImportacaoHoleriteDto> {
    if (!opcoes.viaApi) this.exigirRh(ator);
    this.validarCompetenciaNaoFutura(entrada.competencia);

    const parser = this.parsersPorFormato.get(entrada.formato);
    if (!parser) throw new ErroValidacao('Formato de importação não suportado.');
    const resultadoParse = parser.parse(entrada.conteudo);

    const agora = this.d.relogio.agora();
    const publicar = Boolean(opcoes.publicarAutomaticamente);

    const importacao = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const tipo = await this.d.repo.buscarTipoPorId(ctx, entrada.tipo_holerite_id);
        if (!tipo || !tipo.ativo) throw new ErroNaoEncontrado('Tipo de holerite não encontrado ou inativo.');

        const inconsistencias: InconsistenciaHoleriteDto[] = [...resultadoParse.inconsistencias];
        const validos: Array<{ usuarioId: Id; dados: DadosHoleriteDto }> = [];
        let totalProventos = 0;
        let totalDescontos = 0;
        let totalLiquido = 0;

        for (const reg of resultadoParse.registros) {
          const usuario = await this.d.repo.resolverUsuario(ctx, reg.identificador);
          if (!usuario) {
            inconsistencias.push({
              linha: reg.linha,
              identificador: reg.identificador,
              motivo: 'Colaborador não encontrado na empresa.',
            });
            continue;
          }
          totalProventos += reg.dados.total_proventos;
          totalDescontos += reg.dados.total_descontos;
          totalLiquido += reg.dados.valor_liquido;
          validos.push({ usuarioId: usuario.id, dados: reg.dados });
        }

        const totais = {
          total_proventos: Math.round(totalProventos * 100) / 100,
          total_descontos: Math.round(totalDescontos * 100) / 100,
          total_liquido: Math.round(totalLiquido * 100) / 100,
        };

        const status =
          validos.length === 0
            ? StatusImportacaoHolerite.ERRO
            : publicar
              ? StatusImportacaoHolerite.PUBLICADA
              : StatusImportacaoHolerite.CONFERENCIA;

        const imp = await this.d.repo.criarImportacao(ctx, {
          tipoHoleriteId: tipo.id,
          competencia: entrada.competencia,
          formato: entrada.formato,
          status,
          totalRegistros: resultadoParse.registros.length + resultadoParse.inconsistencias.length,
          totalValidos: validos.length,
          totalInconsistencias: inconsistencias.length,
          totaisConferencia: totais,
          inconsistencias,
          anexoId: entrada.anexo_id ?? null,
          importadoPorId: ator.usuarioId,
        });

        for (const item of validos) {
          const anterior = await this.d.repo.buscarHoleriteAtivo(ctx, item.usuarioId, tipo.id, entrada.competencia);
          const versao = anterior ? anterior.versao + 1 : 1;
          const cifrado = Buffer.from(this.d.cifra.cifrar(JSON.stringify(item.dados)), 'utf8');
          const novo = await this.d.repo.criarHolerite(ctx, {
            usuarioId: item.usuarioId,
            tipoHoleriteId: tipo.id,
            importacaoId: imp.id,
            competencia: entrada.competencia,
            versao,
            dadosCifrados: cifrado,
            publicado: publicar,
            publicadoEm: publicar ? agora : null,
          });
          if (anterior) {
            await this.d.repo.marcarSubstituido(ctx, anterior.id, novo.id);
          }
        }

        if (publicar && validos.length > 0) {
          await this.d.repo.publicarImportacao(ctx, imp.id, ator.usuarioId, agora);
        }

        await this.auditar(ctx, ator.usuarioId, meta, 'holerite.importar', ENTIDADE_IMPORTACAO, imp.id, null, {
          competencia: entrada.competencia,
          tipo_holerite_id: tipo.id,
          total_validos: validos.length,
          total_inconsistencias: inconsistencias.length,
          publicado: publicar,
        });

        const atualizada = (await this.d.repo.buscarImportacao(ctx, imp.id)) ?? imp;
        if (publicar && validos.length > 0) {
          await this.notificarDisponibilidade(
            ctx,
            atualizada.competencia,
            atualizada.tipoNome,
            validos.map((v) => v.usuarioId),
          );
        }
        return atualizada;
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerites'] },
    );

    return this.importacaoDto(importacao);
  }

  /** RF-API-04: endpoint de integração reutilizando o mesmo caso de uso de importação. */
  async importarPorCodigoApi(
    ator: UsuarioAutenticado,
    entrada: ImportarHoleriteApiEntrada,
    meta: MetadadosRequisicao,
  ): Promise<ImportacaoHoleriteDto> {
    const tipo = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.d.repo.buscarTipoPorCodigo(ctx, entrada.tipo_codigo),
      { usuarioId: ator.usuarioId },
    );
    if (!tipo || !tipo.ativo) throw new ErroNaoEncontrado('Tipo de holerite não encontrado ou inativo.');
    return this.importar(
      ator,
      {
        tipo_holerite_id: tipo.id,
        competencia: entrada.competencia,
        formato: entrada.formato,
        conteudo: entrada.conteudo,
      },
      meta,
      { publicarAutomaticamente: entrada.publicar_automaticamente, viaApi: true },
    );
  }

  async listarImportacoes(
    ator: UsuarioAutenticado,
    query: ListarImportacoesQuery,
  ): Promise<ResultadoPaginado<ImportacaoHoleriteDto>> {
    this.exigirRh(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const res = await this.d.repo.listarImportacoes(
          ctx,
          {
            ...(query.competencia ? { competencia: query.competencia } : {}),
            ...(query.tipo_holerite_id ? { tipoHoleriteId: query.tipo_holerite_id } : {}),
            ...(query.status ? { status: query.status } : {}),
          },
          query,
        );
        return { itens: res.itens.map((i) => this.importacaoDto(i)), paginacao: res.paginacao };
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async obterImportacao(ator: UsuarioAutenticado, id: Id): Promise<ImportacaoHoleriteDto> {
    this.exigirRh(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const imp = await this.d.repo.buscarImportacao(ctx, id);
        if (!imp) throw new ErroNaoEncontrado();
        return this.importacaoDto(imp);
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async publicarImportacao(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ImportacaoHoleriteDto> {
    this.exigirRh(ator);
    const agora = this.d.relogio.agora();
    const importacao = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const imp = await this.d.repo.buscarImportacao(ctx, id);
        if (!imp) throw new ErroNaoEncontrado();
        if (imp.status === StatusImportacaoHolerite.PUBLICADA) {
          throw new ErroConflito('Esta importação já foi publicada.');
        }
        if (imp.totalValidos === 0) {
          throw new ErroValidacao('Não há holerites válidos para publicar nesta importação.');
        }
        await this.d.repo.publicarImportacao(ctx, id, ator.usuarioId, agora);
        const titulares = await this.d.repo.listarTitularesDaImportacao(ctx, id);
        await this.auditar(ctx, ator.usuarioId, meta, 'holerite.publicar', ENTIDADE_IMPORTACAO, id, { status: imp.status }, { status: StatusImportacaoHolerite.PUBLICADA });
        const atualizada = (await this.d.repo.buscarImportacao(ctx, id)) ?? imp;
        await this.notificarDisponibilidade(ctx, atualizada.competencia, atualizada.tipoNome, titulares);
        return atualizada;
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerites'] },
    );

    return this.importacaoDto(importacao);
  }

  async exportarConferencia(
    ator: UsuarioAutenticado,
    importacaoId: Id,
    formato: FormatoExportacao,
  ): Promise<ArquivoExportado> {
    this.exigirRh(ator);
    const imp = await this.obterImportacao(ator, importacaoId);
    return exportarPlanilha(
      formato,
      'Conferencia_Holerites',
      [
        { titulo: 'Linha', valor: (l) => l.linha, largura: 10 },
        { titulo: 'Identificador', valor: (l) => l.identificador ?? '', largura: 28 },
        { titulo: 'Motivo', valor: (l) => l.motivo, largura: 50 },
      ],
      imp.inconsistencias,
    );
  }

  // ---------------------------------------------------------------- Consulta, Reautenticação e PDF (RF-HOL-01/02, RN-HOL-01/02, CA-07)

  async reautenticar(
    ator: UsuarioAutenticado,
    senha: string,
    meta: MetadadosRequisicao,
  ): Promise<ReautenticarHoleriteResposta> {
    const ok = await this.d.identidade.verificarSenha(ator.empresaId, ator.usuarioId, senha);
    if (!ok) {
      await this.d.uow.executar(
        ator.empresaId,
        (ctx) => this.auditar(ctx, ator.usuarioId, meta, 'holerite.reautenticacao_falhou', ENTIDADE_HOLERITE, null, null, null),
        { usuarioId: ator.usuarioId },
      );
      throw new ErroProibido('Senha incorreta para confirmar sua identidade.');
    }
    const agora = this.d.relogio.agora();
    const validadeSegundos = this.minutosReautenticacao * 60;
    const expiraEm = new Date(agora.getTime() + validadeSegundos * 1000);
    const token = assinarJwt(
      { tipo: 'reauth_holerite', sub: ator.usuarioId, empresa_id: ator.empresaId, sid: ator.sessaoId },
      this.d.segredoReautenticacao,
      validadeSegundos,
      agora,
    );
    await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.auditar(ctx, ator.usuarioId, meta, 'holerite.reautenticacao_ok', ENTIDADE_HOLERITE, null, null, null),
      { usuarioId: ator.usuarioId },
    );
    return { token_reautenticacao: token, expira_em: expiraEm.toISOString() };
  }

  async listarHolerites(ator: UsuarioAutenticado, query: ListarHoleritesQuery): Promise<ResultadoPaginado<HoleriteResumoDto>> {
    const querOutroUsuario = query.usuario_id !== undefined && query.usuario_id !== ator.usuarioId;
    if (querOutroUsuario) {
      this.exigirRh(ator);
    }
    const usuarioIdFiltro = query.usuario_id ?? ator.usuarioId;
    const apenasPublicados = usuarioIdFiltro === ator.usuarioId && !this.ehRhAutorizado(ator);

    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const res = await this.d.repo.listarHolerites(
          ctx,
          {
            usuarioId: usuarioIdFiltro,
            ...(query.competencia ? { competencia: query.competencia } : {}),
            ...(query.tipo_holerite_id ? { tipoHoleriteId: query.tipo_holerite_id } : {}),
            apenasPublicados,
          },
          query,
        );
        return { itens: res.itens.map((h) => this.holeriteResumoDto(h)), paginacao: res.paginacao };
      },
      { usuarioId: ator.usuarioId, ...(querOutroUsuario ? { escopoAmpliado: ['holerites'] } : {}) },
    );
  }

  async obterHolerite(
    ator: UsuarioAutenticado,
    id: Id,
    tokenReauth: string | undefined,
    meta: MetadadosRequisicao,
  ): Promise<HoleriteDetalheDto> {
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const holerite = await this.carregarHoleriteComAutorizacao(ctx, ator, id, meta);
        await this.exigirReautenticacaoRecente(ator, tokenReauth);
        const divergencias = await this.d.repo.listarDivergenciasDoHolerite(ctx, holerite.id);
        return {
          ...this.holeriteResumoDto(holerite),
          dados: this.decifrarDados(holerite.dadosCifrados),
          divergencias: divergencias.map(this.divergenciaDto),
        };
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerites', 'holerite_divergencias'] },
    );
  }

  async baixarPdf(
    ator: UsuarioAutenticado,
    id: Id,
    tokenReauth: string | undefined,
    meta: MetadadosRequisicao,
  ): Promise<{ nomeArquivo: string; conteudo: Buffer }> {
    const holerite = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.carregarHoleriteComAutorizacao(ctx, ator, id, meta),
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerites'] },
    );
    await this.exigirReautenticacaoRecente(ator, tokenReauth);
    const dados = this.decifrarDados(holerite.dadosCifrados);
    const conteudo = await this.d.pdf.gerar({
      competencia: holerite.competencia,
      tipoNome: holerite.tipoNome,
      versao: holerite.versao,
      dados,
    });
    return { nomeArquivo: `holerite-${holerite.competencia}-v${holerite.versao}.pdf`, conteudo };
  }

  // ---------------------------------------------------------------- Ciência e Divergências (RF-HOL-07)

  async registrarCiencia(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    const agora = this.d.relogio.agora();
    await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const holerite = await this.d.repo.buscarHoleritePorId(ctx, id);
        if (!holerite) throw new ErroNaoEncontrado();
        if (holerite.usuarioId !== ator.usuarioId || !holerite.publicado) {
          await this.auditar(ctx, ator.usuarioId, meta, 'holerite.acesso_negado', ENTIDADE_HOLERITE, id, null, {
            motivo: 'CIENCIA_NAO_TITULAR',
          });
          throw new ErroNaoEncontrado();
        }
        await this.d.repo.registrarCiencia(ctx, id, ator.usuarioId, agora, meta.ipHash);
        await this.auditar(ctx, ator.usuarioId, meta, 'holerite.ciencia', ENTIDADE_HOLERITE, id, null, {
          ciente_em: agora.toISOString(),
        });
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerites', 'holerite_ciencias'] },
    );
  }

  async apontarDivergencia(
    ator: UsuarioAutenticado,
    holeriteId: Id,
    entrada: CriarDivergenciaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<DivergenciaHoleriteDto> {
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const holerite = await this.d.repo.buscarHoleritePorId(ctx, holeriteId);
        if (!holerite) throw new ErroNaoEncontrado();
        if (holerite.usuarioId !== ator.usuarioId || !holerite.publicado) {
          await this.auditar(ctx, ator.usuarioId, meta, 'holerite.acesso_negado', ENTIDADE_HOLERITE, holeriteId, null, {
            motivo: 'DIVERGENCIA_NAO_TITULAR',
          });
          throw new ErroNaoEncontrado();
        }
        const div = await this.d.repo.criarDivergencia(ctx, holeriteId, ator.usuarioId, entrada.descricao);
        await this.auditar(ctx, ator.usuarioId, meta, 'holerite.divergencia.criar', ENTIDADE_DIVERGENCIA, div.id, null, {
          holerite_id: holeriteId,
        });
        return this.divergenciaDto(div);
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerites', 'holerite_divergencias'] },
    );
  }

  async listarDivergencias(
    ator: UsuarioAutenticado,
    query: ListarDivergenciasQuery,
  ): Promise<ResultadoPaginado<DivergenciaHoleriteDto>> {
    this.exigirRh(ator);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const res = await this.d.repo.listarDivergencias(
          ctx,
          { ...(query.status ? { status: query.status } : {}) },
          query,
        );
        return { itens: res.itens.map(this.divergenciaDto), paginacao: res.paginacao };
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerite_divergencias'] },
    );
  }

  async responderDivergencia(
    ator: UsuarioAutenticado,
    divergenciaId: Id,
    entrada: ResponderDivergenciaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<DivergenciaHoleriteDto> {
    this.exigirRh(ator);
    const agora = this.d.relogio.agora();
    const divergencia = await this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const atual = await this.d.repo.buscarDivergenciaPorId(ctx, divergenciaId);
        if (!atual) throw new ErroNaoEncontrado();
        const atualizada = await this.d.repo.responderDivergencia(ctx, divergenciaId, {
          status: entrada.status,
          respostaRh: entrada.resposta_rh,
          respondidoPorId: ator.usuarioId,
          respondidoEm: agora,
        });
        if (!atualizada) throw new ErroNaoEncontrado();
        await this.auditar(
          ctx,
          ator.usuarioId,
          meta,
          'holerite.divergencia.responder',
          ENTIDADE_DIVERGENCIA,
          divergenciaId,
          { status: atual.status },
          { status: atualizada.status },
        );
        if (atualizada.usuarioId !== ator.usuarioId) {
          await this.d.notificador.notificar(ctx, {
            modulo: ModuloCodigo.HOL,
            tipo: 'HOLERITE_DIVERGENCIA_RESPONDIDA',
            titulo: 'Sua divergência de holerite foi analisada',
            texto: `Status atualizado para ${atualizada.status}.`,
            link: `/holerites/${atualizada.holeriteId}`,
            autorId: ator.usuarioId,
            destinatarios: [atualizada.usuarioId],
          });
        }
        return atualizada;
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['holerite_divergencias'] },
    );

    return this.divergenciaDto(divergencia);
  }

  // ---------------------------------------------------------------- Pendências (RF-INI-11)

  async listarPendenciasCiencia(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    const pendentes = await this.d.uow.executar(
      ator.empresaId,
      (ctx) => this.d.repo.listarHoleritesPendentesCiencia(ctx, ator.usuarioId, 10),
      { usuarioId: ator.usuarioId },
    );
    return pendentes.map((h) => ({
      tipo: TipoPendencia.HOLERITE,
      id: h.id,
      titulo: `Holerite ${h.competencia} (${h.tipoNome})`,
      prazo: null,
      link: `/holerites/${h.id}`,
    }));
  }

  // ---------------------------------------------------------------- Regras internas

  private ehRhAutorizado(ator: UsuarioAutenticado): boolean {
    if (ehAdminGeral(ator.perfis)) return false;
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.HOL, AcaoPermissao.GERENCIAR);
  }

  private exigirRh(ator: UsuarioAutenticado): void {
    if (!this.ehRhAutorizado(ator)) {
      throw new ErroProibido('Acesso restrito ao RH autorizado.');
    }
  }

  private async carregarHoleriteComAutorizacao(
    ctx: ContextoTransacao,
    ator: UsuarioAutenticado,
    id: Id,
    meta: MetadadosRequisicao,
  ): Promise<HoleriteRegistro> {
    const holerite = await this.d.repo.buscarHoleritePorId(ctx, id);
    if (!holerite) {
      await this.auditar(ctx, ator.usuarioId, meta, 'holerite.acesso_negado', ENTIDADE_HOLERITE, id, null, {
        motivo: 'NAO_ENCONTRADO',
      });
      throw new ErroNaoEncontrado();
    }

    const ehTitular = holerite.usuarioId === ator.usuarioId;
    if (ehTitular) {
      if (!holerite.publicado) throw new ErroNaoEncontrado();
      return holerite;
    }

    // CA-07 / RN-HOL-01: Administrador geral sem acesso; RH só com permissão específica + registro.
    if (ehAdminGeral(ator.perfis)) {
      await this.auditar(ctx, ator.usuarioId, meta, 'holerite.acesso_negado', ENTIDADE_HOLERITE, id, null, {
        motivo: 'ADMIN_GERAL_BLOQUEADO',
        titular_id: holerite.usuarioId,
      });
      throw new ErroNaoEncontrado();
    }

    const podeRh = await this.d.verificador.pode(ator, ModuloCodigo.HOL, AcaoPermissao.GERENCIAR, {
      donoId: holerite.usuarioId,
    });
    if (!podeRh) {
      await this.auditar(ctx, ator.usuarioId, meta, 'holerite.acesso_negado', ENTIDADE_HOLERITE, id, null, {
        motivo: 'IDOR_SEM_PERMISSAO',
        titular_id: holerite.usuarioId,
      });
      throw new ErroNaoEncontrado();
    }

    await this.auditar(ctx, ator.usuarioId, meta, 'holerite.acesso_rh', ENTIDADE_HOLERITE, id, null, {
      titular_id: holerite.usuarioId,
    });
    return holerite;
  }

  private async exigirReautenticacaoRecente(ator: UsuarioAutenticado, tokenReauth: string | undefined): Promise<void> {
    const agora = this.d.relogio.agora();
    const idadeMin = await this.d.identidade.idadeSessaoMinutos(ator.empresaId, ator.usuarioId, ator.sessaoId, agora);
    if (idadeMin !== null && idadeMin <= this.minutosReautenticacao) return;

    if (tokenReauth) {
      const claims = verificarJwt(tokenReauth, this.d.segredoReautenticacao, agora);
      if (
        claims?.['tipo'] === 'reauth_holerite' &&
        claims['sub'] === ator.usuarioId &&
        claims['empresa_id'] === ator.empresaId &&
        claims['sid'] === ator.sessaoId
      ) {
        return;
      }
    }
    throw new ErroProibido('Confirme sua identidade novamente para acessar o holerite.');
  }

  private validarCompetenciaNaoFutura(competencia: string): void {
    const agora = this.d.relogio.agora();
    const atual = `${agora.getUTCFullYear()}-${String(agora.getUTCMonth() + 1).padStart(2, '0')}`;
    if (competencia > atual) {
      throw new ErroValidacao('A competência do holerite não pode ser futura.');
    }
  }

  private decifrarDados(cifrado: Buffer): DadosHoleriteDto {
    const bruto = this.d.cifra.decifrar(cifrado.toString('utf8'));
    return dadosHoleriteSchema.parse(JSON.parse(bruto));
  }

  private async notificarDisponibilidade(
    ctx: ContextoTransacao,
    competencia: string,
    tipoNome: string,
    titulares: readonly Id[],
  ): Promise<void> {
    if (titulares.length === 0) return;
    await this.d.notificador.notificar(ctx, {
      modulo: ModuloCodigo.HOL,
      tipo: 'HOLERITE_DISPONIVEL',
      titulo: `Holerite disponível: ${competencia}`,
      texto: `Seu demonstrativo (${tipoNome}) da competência ${competencia} está disponível para consulta.`,
      link: '/holerites',
      autorId: null,
      destinatarios: [...new Set(titulares)],
    });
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

  private tipoDto = (t: TipoHoleriteRegistro): TipoHoleriteDto => ({
    id: t.id,
    codigo: t.codigo,
    nome: t.nome,
    ativo: t.ativo,
    ordem: t.ordem,
    criado_em: t.criadoEm.toISOString(),
  });

  private importacaoDto(i: ImportacaoHoleriteRegistro): ImportacaoHoleriteDto {
    return {
      id: i.id,
      tipo_holerite_id: i.tipoHoleriteId,
      tipo_codigo: i.tipoCodigo,
      tipo_nome: i.tipoNome,
      competencia: i.competencia,
      formato: i.formato,
      status: i.status,
      total_registros: i.totalRegistros,
      total_validos: i.totalValidos,
      total_inconsistencias: i.totalInconsistencias,
      totais_conferencia: i.totaisConferencia,
      inconsistencias: i.inconsistencias,
      importado_por_id: i.importadoPorId,
      publicado_por_id: i.publicadoPorId,
      publicado_em: i.publicadoEm ? i.publicadoEm.toISOString() : null,
      criado_em: i.criadoEm.toISOString(),
    };
  }

  private holeriteResumoDto(h: HoleriteRegistro): HoleriteResumoDto {
    return {
      id: h.id,
      usuario_id: h.usuarioId,
      tipo_holerite_id: h.tipoHoleriteId,
      tipo_codigo: h.tipoCodigo,
      tipo_nome: h.tipoNome,
      competencia: h.competencia,
      versao: h.versao,
      publicado: h.publicado,
      publicado_em: h.publicadoEm ? h.publicadoEm.toISOString() : null,
      ciente: h.ciente,
      ciente_em: h.cienteEm ? h.cienteEm.toISOString() : null,
      divergencias_abertas: h.divergenciasAbertas,
    };
  }

  private divergenciaDto = (d: DivergenciaHoleriteRegistro): DivergenciaHoleriteDto => ({
    id: d.id,
    holerite_id: d.holeriteId,
    usuario_id: d.usuarioId,
    descricao: d.descricao,
    status: d.status,
    resposta_rh: d.respostaRh,
    respondido_por_id: d.respondidoPorId,
    respondido_em: d.respondidoEm ? d.respondidoEm.toISOString() : null,
    criado_em: d.criadoEm.toISOString(),
  });
}

export function provedorPendenciasHolerite(servico: ServicoHolerites): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.HOL,
    listar: (ator) => servico.listarPendenciasCiencia(ator),
  };
}

export function paginarMemoria<T>(itens: readonly T[], pag: { pagina: number; por_pagina: number }): ResultadoPaginado<T> {
  const inicio = (pag.pagina - 1) * pag.por_pagina;
  return {
    itens: itens.slice(inicio, inicio + pag.por_pagina),
    paginacao: calcularPaginacaoMeta(pag, itens.length),
  };
}
