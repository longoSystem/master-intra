import {
  AgrupamentoAcessos,
  calcularPaginacaoMeta,
  CampoPerfilIndicador,
  EscopoIndicador,
  ModuloCodigo,
  TipoIndicador,
  type AcessosQuery,
  type AcessosRespostaDto,
  type ContagemPrazosDto,
  type DistribuicaoPerfilDto,
  type EngajamentoAreaDto,
  type EngajamentoRespostaDto,
  type ExportarIndicadoresQuery,
  type FiltroIndicadoresQuery,
  type GrupoAcessosDto,
  type Id,
  type IndicadorDto,
  type PaginacaoEntrada,
  type PainelIndicadoresDto,
  type PerfilIndicadoresDto,
  type PrazosRespostaDto,
  type ReferenciaDto,
  type RelatorioAgendadoDto,
  type SalvarRelatorioEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { alcancaEmpresa, equipeDe, type DiretorioPessoas, type PessoaAtiva } from '../../compartilhado/pessoas/diretorio.js';
import type {
  ContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  ServicoEmail,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { deslocamento } from '../../compartilhado/utilitarios/listagem.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { exportarIndicadores } from './exportador.js';
import type { AcessoBruto, DadosPerfilBruto, NovoAgregado, RelatorioRegistro, RepositorioIndicadores } from './ports.js';
import { calcularProximoEnvio, grupoSuprimido, META_ENGAJAMENTO_PADRAO, percentual, resolverEscopoIndicador, resolverPeriodo } from './regras.js';

export interface DependenciasServicoIndicadores {
  uow: UnidadeTrabalho;
  repo: RepositorioIndicadores;
  pessoas: DiretorioPessoas;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  email?: ServicoEmail;
}

const TIPOS_PAINEL: readonly TipoIndicador[] = [
  TipoIndicador.ACESSOS,
  TipoIndicador.USUARIOS_ATIVOS_DIA,
  TipoIndicador.USUARIOS_ATIVOS_MES,
  TipoIndicador.ADESAO,
  TipoIndicador.ENGAJAMENTO,
  TipoIndicador.ALCANCE_COMUNICADOS,
];

const VAZIO_PRAZOS: ContagemPrazosDto = { abertas: 0, no_prazo: 0, vencidas: 0, sem_prazo: 0, concluidas_no_periodo: 0 };

const relatorioDto = (r: RelatorioRegistro): RelatorioAgendadoDto => ({
  id: r.id,
  nome: r.nome,
  tipo: r.tipo,
  filtros: r.filtros,
  formato: r.formato,
  frequencia: r.frequencia,
  ativo: r.ativo,
  proximo_envio_em: r.proximoEnvioEm.toISOString(),
  ultimo_envio_em: r.ultimoEnvioEm?.toISOString() ?? null,
  destinatarios: r.destinatarios,
});

function filtrarPessoas(
  todas: readonly PessoaAtiva[],
  escopo: EscopoIndicador,
  atorId: Id,
  unidadeId?: Id,
  departamentoId?: Id,
): PessoaAtiva[] {
  const equipe = escopo === EscopoIndicador.EQUIPE ? equipeDe(todas, atorId) : null;
  return todas.filter(
    (p) =>
      (equipe === null || equipe.has(p.id)) &&
      (unidadeId === undefined || p.unidade?.id === unidadeId) &&
      (departamentoId === undefined || p.departamento?.id === departamentoId),
  );
}

/** Indicadores e relatórios gerenciais (RF-IND-01..08, RN-IND-01..03). */
export class ServicoIndicadores {
  constructor(private readonly d: DependenciasServicoIndicadores) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  /** Registro leve de acesso (RF-IND-01): 1 linha por usuário+dia+módulo. */
  async registrarAcesso(empresaId: Id, usuarioId: Id, modulo: ModuloCodigo, unidadeId: Id | null, departamentoId: Id | null): Promise<void> {
    const agora = this.d.relogio.agora();
    const data = new Date(`${diaLocal(agora)}T00:00:00.000Z`);
    await this.d.uow.executar(empresaId, (ctx) => this.d.repo.registrarAcesso(ctx, { data, usuarioId, modulo, unidadeId, departamentoId }), {
      usuarioId,
    });
  }

  /** Agregação periódica (RN-IND-03): mantém atraso máximo <= 1h com timestamp `atualizado_em`. */
  async agregar(ctx: ContextoTransacao, agora: Date): Promise<void> {
    const hoje = diaLocal(agora);
    const dataReferencia = new Date(`${hoje}T00:00:00.000Z`);
    const inicio30d = diaLocal(new Date(agora.getTime() - 29 * DIA_MS));
    const pessoas = await this.d.pessoas.ativas(ctx);
    const acessosDia = await this.d.repo.listarAcessos(ctx, { de: hoje, ate: hoje });
    const acessosMes = await this.d.repo.listarAcessos(ctx, { de: inicio30d, ate: hoje });
    const eng = await this.d.repo.contarEngajamento(ctx, { de: inicio30d, ate: hoje });
    const prazos = await this.d.repo.contarPrazos(ctx, { de: inicio30d, ate: hoje }, agora);
    const perfil = await this.d.repo.dadosPerfil(ctx);

    const totalPessoas = pessoas.length;
    const totalAcessos = acessosDia.reduce((s, a) => s + a.quantidade, 0);
    const dau = new Set(acessosDia.map((a) => a.usuarioId)).size;
    const mau = new Set(acessosMes.map((a) => a.usuarioId)).size;
    const preenchimentoMedio =
      perfil.length === 0
        ? 0
        : Math.round(
            (perfil.reduce((s, p) => {
              const campos = [p.temFoto, p.temSobre, p.temTelefone, p.temNascimento, p.temCidade, p.temCurriculo].filter(Boolean).length;
              return s + (campos / 6) * 100;
            }, 0) /
              perfil.length) *
              100,
          ) / 100;

    const itens: NovoAgregado[] = [
      { tipo: TipoIndicador.ACESSOS, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: totalAcessos, tamanhoGrupo: totalPessoas },
      { tipo: TipoIndicador.USUARIOS_ATIVOS_DIA, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: dau, tamanhoGrupo: totalPessoas },
      { tipo: TipoIndicador.USUARIOS_ATIVOS_MES, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: mau, tamanhoGrupo: totalPessoas },
      { tipo: TipoIndicador.ADESAO, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: percentual(mau, totalPessoas), tamanhoGrupo: totalPessoas },
      { tipo: TipoIndicador.ENGAJAMENTO, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: percentual(eng.interagiram, mau), tamanhoGrupo: totalPessoas },
      {
        tipo: TipoIndicador.ALCANCE_COMUNICADOS,
        dataReferencia,
        unidadeId: null,
        departamentoId: null,
        modulo: null,
        valor: percentual(eng.comunicadosLidos, eng.comunicadosRecebidos),
        tamanhoGrupo: totalPessoas,
      },
      { tipo: TipoIndicador.PRAZOS_REQUISICOES, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: prazos.requisicoes.no_prazo, tamanhoGrupo: totalPessoas },
      { tipo: TipoIndicador.PRAZOS_TAREFAS, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: prazos.tarefas.no_prazo, tamanhoGrupo: totalPessoas },
      { tipo: TipoIndicador.PREENCHIMENTO_PERFIL, dataReferencia, unidadeId: null, departamentoId: null, modulo: null, valor: preenchimentoMedio, tamanhoGrupo: totalPessoas },
    ];
    await this.d.repo.gravarAgregados(ctx, itens);
  }

  private async construirPainel(
    ctx: ContextoTransacao,
    escopo: EscopoIndicador,
    atorId: Id,
    q: FiltroIndicadoresQuery,
    tipos: readonly TipoIndicador[] = TIPOS_PAINEL,
  ): Promise<PainelIndicadoresDto> {
    const agora = this.d.relogio.agora();
    const { de, ate } = resolverPeriodo(q.de, q.ate, agora);
    const todas = await this.d.pessoas.ativas(ctx);
    const grupo = filtrarPessoas(todas, escopo, atorId, q.unidade_id, q.departamento_id);
    const tamanho = grupo.length;
    const suprimido = grupoSuprimido(tamanho);
    const atualizadoEm = (await this.d.repo.ultimaAtualizacao(ctx))?.toISOString() ?? null;

    if (suprimido) {
      return {
        escopo,
        de,
        ate,
        atualizado_em: atualizadoEm,
        indicadores: tipos.map((tipo) => ({ tipo, valor: null, tamanho_grupo: null, suprimido: true, serie: [] })),
      };
    }

    const usuariosIds = grupo.map((p) => p.id);
    const acessos = await this.d.repo.listarAcessos(ctx, {
      de,
      ate,
      ...(q.unidade_id !== undefined ? { unidadeId: q.unidade_id } : {}),
      ...(q.departamento_id !== undefined ? { departamentoId: q.departamento_id } : {}),
      usuariosIds,
    });
    const eng = await this.d.repo.contarEngajamento(ctx, { de, ate, usuariosIds });
    const agregados = await this.d.repo.listarAgregados(ctx, { de, ate, tipos });

    const porDia = new Map<string, AcessoBruto[]>();
    for (const a of acessos) porDia.set(a.data, [...(porDia.get(a.data) ?? []), a]);
    const diasOrdenados = [...porDia.keys()].sort();

    const serieAcessos = diasOrdenados.map((data) => ({ data, valor: (porDia.get(data) ?? []).reduce((s, x) => s + x.quantidade, 0) }));
    const serieDau = diasOrdenados.map((data) => ({ data, valor: new Set((porDia.get(data) ?? []).map((x) => x.usuarioId)).size }));
    const totalAcessos = acessos.reduce((s, a) => s + a.quantidade, 0);
    const mau = new Set(acessos.map((a) => a.usuarioId)).size;
    const dauAtual = serieDau.at(-1)?.valor ?? 0;

    const serieDe = (tipo: TipoIndicador) =>
      agregados
        .filter((p) => p.tipo === tipo && !grupoSuprimido(p.tamanhoGrupo))
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((p) => ({ data: p.data, valor: p.valor }));

    const valorDe = (tipo: TipoIndicador): IndicadorDto => {
      if (tipo === TipoIndicador.ACESSOS) return { tipo, valor: totalAcessos, tamanho_grupo: tamanho, suprimido: false, serie: serieAcessos };
      if (tipo === TipoIndicador.USUARIOS_ATIVOS_DIA) return { tipo, valor: dauAtual, tamanho_grupo: tamanho, suprimido: false, serie: serieDau };
      if (tipo === TipoIndicador.USUARIOS_ATIVOS_MES) return { tipo, valor: mau, tamanho_grupo: tamanho, suprimido: false, serie: serieDe(tipo) };
      if (tipo === TipoIndicador.ADESAO) return { tipo, valor: percentual(mau, tamanho), tamanho_grupo: tamanho, suprimido: false, serie: serieDe(tipo) };
      if (tipo === TipoIndicador.ENGAJAMENTO) return { tipo, valor: percentual(eng.interagiram, mau), tamanho_grupo: tamanho, suprimido: false, serie: serieDe(tipo) };
      return { tipo, valor: percentual(eng.comunicadosLidos, eng.comunicadosRecebidos), tamanho_grupo: tamanho, suprimido: false, serie: serieDe(tipo) };
    };

    return { escopo, de, ate, atualizado_em: atualizadoEm, indicadores: tipos.map(valorDe) };
  }

  painel(ator: UsuarioAutenticado, q: FiltroIndicadoresQuery): Promise<PainelIndicadoresDto> {
    return this.executar(ator, (ctx) => this.construirPainel(ctx, resolverEscopoIndicador(ator), ator.usuarioId, q));
  }

  acessos(ator: UsuarioAutenticado, q: AcessosQuery): Promise<AcessosRespostaDto> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const { de, ate } = resolverPeriodo(q.de, q.ate, agora);
      const escopo = resolverEscopoIndicador(ator);
      const todas = await this.d.pessoas.ativas(ctx);
      const grupo = filtrarPessoas(todas, escopo, ator.usuarioId, q.unidade_id, q.departamento_id);
      const atualizadoEm = (await this.d.repo.ultimaAtualizacao(ctx))?.toISOString() ?? null;
      const acessos = await this.d.repo.listarAcessos(ctx, {
        de,
        ate,
        ...(q.unidade_id !== undefined ? { unidadeId: q.unidade_id } : {}),
        ...(q.departamento_id !== undefined ? { departamentoId: q.departamento_id } : {}),
        usuariosIds: grupo.map((p) => p.id),
      });

      const grupos: GrupoAcessosDto[] = [];
      if (q.agrupar === AgrupamentoAcessos.MODULO) {
        const porMod = new Map<ModuloCodigo, { total: number; usuarios: Set<Id> }>();
        for (const a of acessos) {
          const item = porMod.get(a.modulo) ?? { total: 0, usuarios: new Set<Id>() };
          item.total += a.quantidade;
          item.usuarios.add(a.usuarioId);
          porMod.set(a.modulo, item);
        }
        for (const [modulo, info] of porMod) {
          const sup = grupoSuprimido(grupo.length);
          grupos.push({ id: null, modulo, nome: modulo, acessos: sup ? null : info.total, tamanho_grupo: sup ? null : grupo.length, suprimido: sup });
        }
      } else {
        const porChave = new Map<Id, { nome: string; pessoas: number; total: number }>();
        for (const p of grupo) {
          const ref = q.agrupar === AgrupamentoAcessos.UNIDADE ? p.unidade : p.departamento;
          if (!ref) continue;
          const cur = porChave.get(ref.id) ?? { nome: ref.nome, pessoas: 0, total: 0 };
          cur.pessoas += 1;
          porChave.set(ref.id, cur);
        }
        for (const a of acessos) {
          const id = q.agrupar === AgrupamentoAcessos.UNIDADE ? a.unidadeId : a.departamentoId;
          if (id === null) continue;
          const cur = porChave.get(id);
          if (cur) cur.total += a.quantidade;
        }
        for (const [id, info] of porChave) {
          const sup = grupoSuprimido(info.pessoas);
          grupos.push({ id, modulo: null, nome: info.nome, acessos: sup ? null : info.total, tamanho_grupo: sup ? null : info.pessoas, suprimido: sup });
        }
      }
      return { escopo, de, ate, atualizado_em: atualizadoEm, grupos };
    });
  }

  engajamento(ator: UsuarioAutenticado, q: FiltroIndicadoresQuery): Promise<EngajamentoRespostaDto> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const { de, ate } = resolverPeriodo(q.de, q.ate, agora);
      const escopo = resolverEscopoIndicador(ator);
      const todas = await this.d.pessoas.ativas(ctx);
      const grupo = filtrarPessoas(todas, escopo, ator.usuarioId, q.unidade_id, q.departamento_id);
      const atualizadoEm = (await this.d.repo.ultimaAtualizacao(ctx))?.toISOString() ?? null;

      const porDept = new Map<Id, { ref: ReferenciaDto; pessoas: PessoaAtiva[] }>();
      for (const p of grupo) {
        if (!p.departamento) continue;
        const cur = porDept.get(p.departamento.id) ?? { ref: p.departamento, pessoas: [] };
        cur.pessoas.push(p);
        porDept.set(p.departamento.id, cur);
      }

      const areas: EngajamentoAreaDto[] = [];
      for (const { ref, pessoas } of porDept.values()) {
        const sup = grupoSuprimido(pessoas.length);
        if (sup) {
          areas.push({ departamento: ref, adesao: null, engajamento: null, alcance_comunicados: null, tamanho_grupo: null, suprimido: true, pontos_melhoria: [] });
          continue;
        }
        const ids = pessoas.map((p) => p.id);
        const acessos = await this.d.repo.listarAcessos(ctx, { de, ate, usuariosIds: ids });
        const eng = await this.d.repo.contarEngajamento(ctx, { de, ate, usuariosIds: ids });
        const mau = new Set(acessos.map((a) => a.usuarioId)).size;
        const adesao = percentual(mau, pessoas.length);
        const engaj = percentual(eng.interagiram, mau);
        const alcance = percentual(eng.comunicadosLidos, eng.comunicadosRecebidos);
        const pontosMelhoria: TipoIndicador[] = [];
        if (adesao < META_ENGAJAMENTO_PADRAO) pontosMelhoria.push(TipoIndicador.ADESAO);
        if (engaj < META_ENGAJAMENTO_PADRAO) pontosMelhoria.push(TipoIndicador.ENGAJAMENTO);
        if (alcance < META_ENGAJAMENTO_PADRAO) pontosMelhoria.push(TipoIndicador.ALCANCE_COMUNICADOS);
        areas.push({ departamento: ref, adesao, engajamento: engaj, alcance_comunicados: alcance, tamanho_grupo: pessoas.length, suprimido: false, pontos_melhoria: pontosMelhoria });
      }

      return { escopo, meta_percentual: META_ENGAJAMENTO_PADRAO, atualizado_em: atualizadoEm, areas };
    });
  }

  prazos(ator: UsuarioAutenticado, q: FiltroIndicadoresQuery): Promise<PrazosRespostaDto> {
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const { de, ate } = resolverPeriodo(q.de, q.ate, agora);
      const escopo = resolverEscopoIndicador(ator);
      const todas = await this.d.pessoas.ativas(ctx);
      const grupo = filtrarPessoas(todas, escopo, ator.usuarioId, q.unidade_id, q.departamento_id);
      const atualizadoEm = (await this.d.repo.ultimaAtualizacao(ctx))?.toISOString() ?? null;
      if (grupoSuprimido(grupo.length)) {
        return { escopo, de, ate, atualizado_em: atualizadoEm, tamanho_grupo: null, suprimido: true, requisicoes: null, tarefas: null };
      }
      const contagens = await this.d.repo.contarPrazos(
        ctx,
        {
          de,
          ate,
          ...(q.unidade_id !== undefined ? { unidadeId: q.unidade_id } : {}),
          ...(q.departamento_id !== undefined ? { departamentoId: q.departamento_id } : {}),
          usuariosIds: grupo.map((p) => p.id),
        },
        agora,
      );
      return { escopo, de, ate, atualizado_em: atualizadoEm, tamanho_grupo: grupo.length, suprimido: false, ...contagens };
    });
  }

  /** RF-IND-06: restrito ao RH/diretoria com escopo consolidado na empresa. */
  perfil(ator: UsuarioAutenticado): Promise<PerfilIndicadoresDto> {
    if (!alcancaEmpresa(ator, ModuloCodigo.IND)) throw new ErroProibido('Indicadores de perfil são restritos à gestão de pessoas.');
    return this.executar(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const dados = await this.d.repo.dadosPerfil(ctx);
      const atualizadoEm = (await this.d.repo.ultimaAtualizacao(ctx) ?? agora).toISOString();
      const supGeral = grupoSuprimido(dados.length);

      const preencherDist = (seletor: (d: DadosPerfilBruto) => ReferenciaDto | null): DistribuicaoPerfilDto[] => {
        const mapa = new Map<Id, { nome: string; itens: DadosPerfilBruto[] }>();
        for (const item of dados) {
          const ref = seletor(item);
          if (!ref) continue;
          const cur = mapa.get(ref.id) ?? { nome: ref.nome, itens: [] };
          cur.itens.push(item);
          mapa.set(ref.id, cur);
        }
        return [...mapa.entries()].map(([id, g]) => {
          if (grupoSuprimido(g.itens.length)) return { id, nome: g.nome, pessoas: null, preenchimento: null, suprimido: true };
          const media = g.itens.reduce((s, p) => s + ([p.temFoto, p.temSobre, p.temTelefone, p.temNascimento, p.temCidade, p.temCurriculo].filter(Boolean).length / 6) * 100, 0) / g.itens.length;
          return { id, nome: g.nome, pessoas: g.itens.length, preenchimento: Math.round(media * 100) / 100, suprimido: false };
        });
      };

      const campos = [
        { campo: CampoPerfilIndicador.FOTO, percentual: supGeral ? 0 : percentual(dados.filter((d) => d.temFoto).length, dados.length) },
        { campo: CampoPerfilIndicador.SOBRE, percentual: supGeral ? 0 : percentual(dados.filter((d) => d.temSobre).length, dados.length) },
        { campo: CampoPerfilIndicador.TELEFONE, percentual: supGeral ? 0 : percentual(dados.filter((d) => d.temTelefone).length, dados.length) },
        { campo: CampoPerfilIndicador.NASCIMENTO, percentual: supGeral ? 0 : percentual(dados.filter((d) => d.temNascimento).length, dados.length) },
        { campo: CampoPerfilIndicador.CIDADE, percentual: supGeral ? 0 : percentual(dados.filter((d) => d.temCidade).length, dados.length) },
        { campo: CampoPerfilIndicador.CURRICULO, percentual: supGeral ? 0 : percentual(dados.filter((d) => d.temCurriculo).length, dados.length) },
      ];
      const mediaGeral = supGeral ? null : Math.round((campos.reduce((s, c) => s + c.percentual, 0) / campos.length) * 100) / 100;

      return {
        pessoas: supGeral ? null : dados.length,
        preenchimento: mediaGeral,
        suprimido: supGeral,
        campos: supGeral ? [] : campos,
        por_unidade: preencherDist((d) => d.unidade),
        por_departamento: preencherDist((d) => d.departamento),
        atualizado_em: atualizadoEm,
      };
    });
  }

  async exportar(ator: UsuarioAutenticado, q: ExportarIndicadoresQuery, meta: MetadadosRequisicao): Promise<ArquivoParaDownload> {
    const painel = await this.executar(ator, async (ctx) => {
      const res = await this.construirPainel(ctx, resolverEscopoIndicador(ator), ator.usuarioId, q, q.tipo ? [q.tipo] : TIPOS_PAINEL);
      await this.d.auditoria.registrar(ctx, { acao: 'INDICADORES_EXPORTADOS', entidade: 'indicadores', antesDepois: { depois: { formato: q.formato, escopo: res.escopo } }, ...meta });
      return res;
    });
    return exportarIndicadores(q.formato, 'Relatório de Indicadores', painel);
  }

  // ---------------------------------------------------------------- relatórios agendados (RF-IND-08)
  listarRelatorios(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<RelatorioAgendadoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarRelatorios(ctx, q);
      const pagina = itens.slice(deslocamento(q), deslocamento(q) + q.por_pagina);
      return { itens: pagina.map(relatorioDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  private async validarDestinatarios(ctx: ContextoTransacao, ids: readonly Id[]): Promise<void> {
    const unicos = [...new Set(ids)];
    const ativos = await this.d.pessoas.ativas(ctx, unicos);
    if (ativos.length !== unicos.length) throw new ErroValidacao(undefined, { destinatarios_ids: ['Inclua apenas colaboradores ativos'] });
  }

  criarRelatorio(ator: UsuarioAutenticado, e: SalvarRelatorioEntrada, meta: MetadadosRequisicao): Promise<RelatorioAgendadoDto> {
    return this.executar(ator, async (ctx) => {
      await this.validarDestinatarios(ctx, e.destinatarios_ids);
      const id = await this.d.repo.criarRelatorio(ctx, {
        nome: e.nome,
        criadoPorId: ator.usuarioId,
        tipo: e.tipo,
        filtros: e.filtros,
        formato: e.formato,
        frequencia: e.frequencia,
        ativo: e.ativo,
        proximoEnvioEm: new Date(e.proximo_envio_em),
        destinatariosIds: [...new Set(e.destinatarios_ids)],
      });
      await this.d.auditoria.registrar(ctx, { acao: 'RELATORIO_AGENDADO_CRIADO', entidade: 'relatorios_agendados', entidadeId: id, ...meta });
      const reg = await this.d.repo.buscarRelatorio(ctx, id);
      if (!reg) throw new ErroNaoEncontrado('Relatório não encontrado.');
      return relatorioDto(reg);
    });
  }

  atualizarRelatorio(ator: UsuarioAutenticado, id: Id, e: SalvarRelatorioEntrada, meta: MetadadosRequisicao): Promise<RelatorioAgendadoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarRelatorio(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Relatório não encontrado.');
      await this.validarDestinatarios(ctx, e.destinatarios_ids);
      await this.d.repo.atualizarRelatorio(ctx, id, {
        nome: e.nome,
        tipo: e.tipo,
        filtros: e.filtros,
        formato: e.formato,
        frequencia: e.frequencia,
        ativo: e.ativo,
        proximoEnvioEm: new Date(e.proximo_envio_em),
        destinatariosIds: [...new Set(e.destinatarios_ids)],
      });
      await this.d.auditoria.registrar(ctx, { acao: 'RELATORIO_AGENDADO_ATUALIZADO', entidade: 'relatorios_agendados', entidadeId: id, ...meta });
      const reg = await this.d.repo.buscarRelatorio(ctx, id);
      if (!reg) throw new ErroNaoEncontrado('Relatório não encontrado.');
      return relatorioDto(reg);
    });
  }

  excluirRelatorio(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.buscarRelatorio(ctx, id);
      if (!atual) throw new ErroNaoEncontrado('Relatório não encontrado.');
      await this.d.repo.excluirRelatorio(ctx, id, this.d.relogio.agora());
      await this.d.auditoria.registrar(ctx, { acao: 'RELATORIO_AGENDADO_EXCLUIDO', entidade: 'relatorios_agendados', entidadeId: id, ...meta });
    });
  }

  /** Envio agendado de relatórios por e-mail (RF-IND-08). */
  async enviarAgendados(ctx: ContextoTransacao, agora: Date): Promise<void> {
    if (!this.d.email) return;
    const devidos = await this.d.repo.relatoriosDevidos(ctx, agora);
    for (const r of devidos) {
      const contatos = await this.d.repo.contatosUsuarios(ctx, r.destinatarios.map((d) => d.id));
      if (contatos.length > 0) {
        const ate = diaLocal(agora);
        const de = diaLocal(new Date(agora.getTime() - ((r.filtros.periodo_dias ?? 30) - 1) * DIA_MS));
        const painel = await this.construirPainel(
          ctx,
          EscopoIndicador.CONSOLIDADO,
          r.criadoPorId,
          {
            de,
            ate,
            ...(r.filtros.unidade_id !== undefined ? { unidade_id: r.filtros.unidade_id } : {}),
            ...(r.filtros.departamento_id !== undefined ? { departamento_id: r.filtros.departamento_id } : {}),
          },
          [r.tipo],
        );
        const ind = painel.indicadores[0];
        const resumo = ind?.suprimido ? 'Suprimido (grupo < 5 pessoas)' : String(ind?.valor ?? 0);
        await this.d.email.enviar({
          para: contatos.map((c) => c.email),
          assunto: `Relatório agendado: ${r.nome}`,
          texto: `Indicador ${r.tipo} (${painel.de} a ${painel.ate}): ${resumo}.`,
          html: `<p><strong>${r.nome}</strong></p><p>Indicador ${r.tipo} (${painel.de} a ${painel.ate}): <strong>${resumo}</strong>.</p>`,
        });
      }
      await this.d.repo.marcarEnviado(ctx, r.id, agora, calcularProximoEnvio(r.proximoEnvioEm, r.frequencia));
    }
  }
}

export { VAZIO_PRAZOS };
