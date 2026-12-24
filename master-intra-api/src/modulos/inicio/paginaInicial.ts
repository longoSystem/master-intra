import {
  AcaoPermissao,
  ChaveParametro,
  GrupoMenuInicio,
  listarAvisosQuerySchema,
  listarCaixaEntradaQuerySchema,
  ModuloCodigo,
  paineisInicioSchema,
  salvarLinksAplicativoEntradaSchema,
  TipoPainelInicio,
  TipoPendencia,
  valoresEnum,
  type AtividadeRecenteDto,
  type AtividadesQuery,
  type GrupoMenuInicioDto,
  type LinkAplicativoDto,
  type ModuloMenuAdminDto,
  type PaineisInicioDto,
  type PendenciaDto,
  type SalvarLinksAplicativoEntrada,
  type SalvarPaineisInicioEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import { lerParametro, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type { ContextoTransacao, RegistradorAuditoria, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { paraJson } from '../../compartilhado/utilitarios/json.js';
import type { ServicoAvisos } from '../avisos/servico.js';
import type { ServicoComunicados } from '../comunicados/servico.js';
import type { PublicacaoRegistro } from '../social/ports.js';

/** Port: configuração do menu (implementado por `RepositorioAdmin`). */
export interface FonteMenuInicio {
  listarMenu(ctx: ContextoTransacao): Promise<ModuloMenuAdminDto[]>;
}

/** Port: publicações recentes já filtradas por visibilidade (implementado por `ServicoSocial`). */
export interface FonteAtividadesInicio {
  recentes(ator: UsuarioAutenticado, limite: number): Promise<PublicacaoRegistro[]>;
}

/** RF-INI-11: registro extensível de provedores de "Minhas pendências". */
export interface ProvedorPendencias {
  /** O provedor só é consultado se o usuário puder abrir o módulo. */
  modulo: ModuloCodigo;
  listar(ator: UsuarioAutenticado): Promise<PendenciaDto[]>;
}

const LIMITE_PENDENCIAS = 10;
const GRUPOS: readonly string[] = valoresEnum(GrupoMenuInicio);
const ehGrupo = (valor: string | null): valor is GrupoMenuInicioDto['grupo'] => valor !== null && GRUPOS.includes(valor);

export const PAINEIS_PADRAO: PaineisInicioDto = {
  colunas: 3,
  paineis: [
    { tipo: TipoPainelInicio.CONTADORES, coluna: 1, ordem: 0, ativo: true },
    { tipo: TipoPainelInicio.BANNERS, coluna: 2, ordem: 0, ativo: true },
    { tipo: TipoPainelInicio.PENDENCIAS, coluna: 1, ordem: 1, ativo: true },
    { tipo: TipoPainelInicio.LINHA_DO_TEMPO, coluna: 2, ordem: 1, ativo: true },
    { tipo: TipoPainelInicio.ATIVIDADES, coluna: 3, ordem: 0, ativo: true },
    { tipo: TipoPainelInicio.ANIVERSARIANTES, coluna: 3, ordem: 1, ativo: true },
  ],
};

export function provedorPendenciasComunicados(servico: ServicoComunicados): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.COM,
    listar: async (ator) => {
      const r = await servico.caixaEntrada(ator, listarCaixaEntradaQuerySchema.parse({ por_pagina: LIMITE_PENDENCIAS }));
      return r.itens.map((c) => ({ tipo: TipoPendencia.COMUNICADO, id: c.id, titulo: c.assunto, prazo: c.limite_retorno, link: `/comunicados/${c.id}` }));
    },
  };
}

export function provedorPendenciasAvisos(servico: ServicoAvisos): ProvedorPendencias {
  return {
    modulo: ModuloCodigo.AVI,
    listar: async (ator) => {
      const r = await servico.listar(ator, listarAvisosQuerySchema.parse({ por_pagina: LIMITE_PENDENCIAS }));
      return r.itens.map((a) => ({ tipo: TipoPendencia.AVISO, id: a.id, titulo: a.titulo, prazo: a.expira_em, link: `/avisos/${a.id}` }));
    },
  };
}

export interface DependenciasPaginaInicial {
  uow: UnidadeTrabalho;
  menu: FonteMenuInicio;
  verificador: VerificadorModulo;
  parametros: RepositorioParametros;
  atividades: FonteAtividadesInicio;
  provedores: readonly ProvedorPendencias[];
  auditoria: RegistradorAuditoria;
}

/** Página inicial (RF-INI-01..03, 07, 09, 11, 12). Contadores: `ServicoInicio`; banners: `/banners`. */
export class ServicoPaginaInicial {
  constructor(private readonly d: DependenciasPaginaInicial) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private podeAbrir(ator: UsuarioAutenticado, modulo: ModuloCodigo): boolean {
    return this.d.verificador.podeNoModulo(ator, modulo, AcaoPermissao.VISUALIZAR) || this.d.verificador.podeNoModulo(ator, modulo, AcaoPermissao.PROPRIOS);
  }

  /** RF-INI-01..03: módulos ativos que o usuário pode abrir, agrupados (grupo do admin ou área). */
  menu(ator: UsuarioAutenticado): Promise<GrupoMenuInicioDto[]> {
    return this.executar(ator, async (ctx) => {
      const grupos = new Map<GrupoMenuInicioDto['grupo'], GrupoMenuInicioDto['modulos']>();
      for (const m of await this.d.menu.listarMenu(ctx)) {
        const grupo = ehGrupo(m.grupo) ? m.grupo : ehGrupo(m.area) ? m.area : null;
        if (!m.ativo || grupo === null || m.codigo === ModuloCodigo.INI || !this.podeAbrir(ator, m.codigo)) continue;
        grupos.set(grupo, [...(grupos.get(grupo) ?? []), { codigo: m.codigo, rotulo: m.rotulo, icone: m.icone, cor: m.cor, ordem: m.ordem }]);
      }
      return valoresEnum(GrupoMenuInicio)
        .filter((g) => grupos.has(g))
        .map((grupo) => ({ grupo, modulos: (grupos.get(grupo) ?? []).sort((a, b) => a.ordem - b.ordem) }));
    });
  }

  /** RF-INI-07 */
  paineis(ator: UsuarioAutenticado): Promise<PaineisInicioDto> {
    return this.executar(ator, (ctx) => lerParametro(this.d.parametros, ctx, ChaveParametro.PAINEIS_INICIO, paineisInicioSchema, PAINEIS_PADRAO));
  }

  salvarPaineis(ator: UsuarioAutenticado, entrada: SalvarPaineisInicioEntrada, meta: MetadadosRequisicao): Promise<PaineisInicioDto> {
    return this.executar(ator, async (ctx) => {
      await this.d.parametros.salvar(ctx, ChaveParametro.PAINEIS_INICIO, { colunas: entrada.colunas, paineis: entrada.paineis.map((p) => paraJson(p)) });
      await this.auditar(ctx, meta, 'inicio.paineis');
      return entrada;
    });
  }

  /** RF-INI-09: atividade de colegas (visibilidade aplicada pela Linha do Tempo). */
  async atividades(ator: UsuarioAutenticado, query: AtividadesQuery): Promise<AtividadeRecenteDto[]> {
    if (!this.d.verificador.podeNoModulo(ator, ModuloCodigo.SOC, AcaoPermissao.VISUALIZAR)) return [];
    const recentes = await this.d.atividades.recentes(ator, query.limite + 1);
    return recentes
      .filter((p) => p.autor.id !== ator.usuarioId)
      .slice(0, query.limite)
      .map((p) => ({ tipo: 'PUBLICACAO', publicacao_id: p.id, autor: p.autor, resumo: p.texto.slice(0, 140), quando: p.publicadoEm.toISOString() }));
  }

  /** RF-INI-11: agrega os provedores permitidos; prazo mais próximo primeiro, sem prazo no fim. */
  async pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    const listas = await Promise.all(this.d.provedores.filter((p) => this.podeAbrir(ator, p.modulo)).map((p) => p.listar(ator)));
    return listas
      .flat()
      .sort((a, b) => (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999'))
      .slice(0, LIMITE_PENDENCIAS * 2);
  }

  /** RF-INI-12 */
  links(ator: UsuarioAutenticado): Promise<LinkAplicativoDto[]> {
    return this.executar(ator, async (ctx) => (await lerParametro(this.d.parametros, ctx, ChaveParametro.LINKS_APLICATIVO, salvarLinksAplicativoEntradaSchema, { links: [] })).links);
  }

  salvarLinks(ator: UsuarioAutenticado, entrada: SalvarLinksAplicativoEntrada, meta: MetadadosRequisicao): Promise<LinkAplicativoDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.d.parametros.salvar(ctx, ChaveParametro.LINKS_APLICATIVO, { links: entrada.links.map((l) => paraJson(l)) });
      await this.auditar(ctx, meta, 'inicio.links_aplicativo');
      return entrada.links;
    });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: 'parametros_empresa', entidadeId: null, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }
}
