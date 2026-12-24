import {
  ModeracaoPublicacao,
  SituacaoUsuario,
  StatusPublicacao,
  TipoConteudo,
  type DadosItemCurriculo,
  type EscopoConcessaoFicha,
  type Id,
  type PrivacidadePerfilDto,
  type ReferenciaDto,
  type SugestaoEtiquetaDto,
  type TalentoDto,
  type TipoEtiqueta,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import { ServicoVisibilidade } from '../compartilhado/visibilidade/servicoVisibilidade.js';
import type { NovaMensagemAniversario, PessoaDatasRegistro, RepositorioAniversariantes } from '../modulos/aniversariantes/ports.js';
import type {
  CamposCifrados,
  ConcessaoRegistro,
  DadosPerfilRegistro,
  FiltroTalentos,
  ItemCurriculoRegistro,
  NoOrganogramaRegistro,
  PessoaRegistro,
  RepositorioFichaMedica,
  RepositorioPerfil,
} from '../modulos/perfil/ports.js';
import type { FiltroFeed, NovaPublicacao, PublicacaoDenunciadaRegistro, PublicacaoRegistro, RepositorioSocial } from '../modulos/social/ports.js';
import type { BancoMemoria, UsuarioMemoria } from './memoria.js';
import type { DadosWave04 } from './memoriaWave04.js';

const PRIVACIDADE_PADRAO: PrivacidadePerfilDto = { exibir_aniversario: true, exibir_tempo_casa: true, exibir_telefone: true, exibir_email: true, exibir_curriculo: true };

const ativo = (u: UsuarioMemoria): boolean => u.situacao !== SituacaoUsuario.INATIVO && u.desligado_em === null && u.anonimizadoEm === null;
const data = (iso: string | null): Date | null => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00.000Z`) : null);
const chave = (ctx: ContextoTransacao, id: Id): string => `${ctx.empresaId}:${id}`;

/** Estado compartilhado dos fakes da Wave 06. */
export class DadosWave06 {
  readonly dados = new Map<string, DadosPerfilRegistro>();
  readonly privacidades = new Map<string, PrivacidadePerfilDto>();
  readonly etiquetas: { empresaId: Id; usuarioId: Id; tipo: TipoEtiqueta; nome: string }[] = [];
  readonly curriculo: (ItemCurriculoRegistro & { empresaId: Id })[] = [];
  readonly fichas = new Map<string, { id: Id; campos: CamposCifrados; atualizadoEm: Date }>();
  readonly contatos = new Map<string, CamposCifrados[]>();
  readonly concessoes: { id: Id; empresaId: Id; titularId: Id; autorizadoId: Id; escopo: EscopoConcessaoFicha; concedidoEm: Date; expiraEm: Date | null; revogadoEm: Date | null }[] = [];
  readonly publicacoes: { empresaId: Id; reg: PublicacaoRegistro; excluidoEm: Date | null; chave: string | null }[] = [];
  readonly denuncias: { empresaId: Id; publicacaoId: Id; denuncianteId: Id; motivo: string; analisada: boolean }[] = [];
  readonly mensagens: (NovaMensagemAniversario & { id: Id; empresaId: Id })[] = [];

  constructor(readonly w04: DadosWave04) {}

  get banco(): BancoMemoria {
    return this.w04.banco;
  }

  usuarios(ctx: ContextoTransacao): UsuarioMemoria[] {
    return this.banco.usuarios.filter((u) => u.empresaId === ctx.empresaId);
  }

  ref(id: Id): ReferenciaDto {
    return { id, nome: this.banco.usuario(id).nome };
  }

  privacidade(ctx: ContextoTransacao, usuarioId: Id): PrivacidadePerfilDto {
    return { ...(this.privacidades.get(chave(ctx, usuarioId)) ?? PRIVACIDADE_PADRAO) };
  }
}

export class RepositorioPerfilMemoria implements RepositorioPerfil {
  constructor(private readonly d: DadosWave06) {}

  private paraNo(u: UsuarioMemoria, ctx: ContextoTransacao): NoOrganogramaRegistro {
    const subordinadosTotal = this.d.usuarios(ctx).filter((s) => s.superior_id === u.id && ativo(s)).length;
    return { id: u.id, nome: u.nome, superiorId: u.superior_id, cargo: null, departamento: null, subordinadosTotal };
  }

  pessoa(ctx: ContextoTransacao, id: Id): Promise<PessoaRegistro | null> {
    const u = this.d.usuarios(ctx).find((x) => x.id === id);
    if (!u) return Promise.resolve(null);
    const unidade = this.d.banco.unidades.find((x) => x.id === u.unidade_id);
    return Promise.resolve({
      id: u.id,
      nome: u.nome,
      email: u.email,
      ativo: ativo(u),
      externo: u.externo,
      nascimento: data(u.nascimento),
      admissao: data(u.admissao),
      ramal: u.ramal,
      telefone: u.telefone,
      avatarChave: null,
      superior: u.superior_id ? this.d.ref(u.superior_id) : null,
      cargo: null,
      departamento: null,
      unidade: unidade ? { id: unidade.id, nome: unidade.nome } : null,
    });
  }

  dadosPerfil(ctx: ContextoTransacao, usuarioId: Id): Promise<DadosPerfilRegistro> {
    return Promise.resolve(this.d.dados.get(chave(ctx, usuarioId)) ?? { dadosPessoais: {}, contato: {} });
  }

  salvarDadosPerfil(ctx: ContextoTransacao, usuarioId: Id, dados: DadosPerfilRegistro): Promise<void> {
    this.d.dados.set(chave(ctx, usuarioId), dados);
    return Promise.resolve();
  }

  privacidade(ctx: ContextoTransacao, usuarioId: Id): Promise<PrivacidadePerfilDto> {
    return Promise.resolve(this.d.privacidade(ctx, usuarioId));
  }

  salvarPrivacidade(ctx: ContextoTransacao, usuarioId: Id, privacidade: PrivacidadePerfilDto): Promise<void> {
    this.d.privacidades.set(chave(ctx, usuarioId), { ...privacidade });
    return Promise.resolve();
  }

  etiquetas(ctx: ContextoTransacao, usuarioId: Id): Promise<{ tipo: TipoEtiqueta; nome: string }[]> {
    return Promise.resolve(this.d.etiquetas.filter((e) => e.empresaId === ctx.empresaId && e.usuarioId === usuarioId).map(({ tipo, nome }) => ({ tipo, nome })));
  }

  substituirEtiquetas(ctx: ContextoTransacao, usuarioId: Id, tipo: TipoEtiqueta, nomes: readonly string[]): Promise<void> {
    const manter = this.d.etiquetas.filter((e) => !(e.empresaId === ctx.empresaId && e.usuarioId === usuarioId && e.tipo === tipo));
    this.d.etiquetas.splice(0, this.d.etiquetas.length, ...manter, ...nomes.map((nome) => ({ empresaId: ctx.empresaId, usuarioId, tipo, nome })));
    return Promise.resolve();
  }

  sugestoesEtiqueta(ctx: ContextoTransacao, tipo: TipoEtiqueta, departamentoId: Id | null, termo: string | undefined, limite: number): Promise<SugestaoEtiquetaDto[]> {
    const contagem = new Map<string, number>();
    for (const e of this.d.etiquetas) {
      if (e.empresaId !== ctx.empresaId || e.tipo !== tipo) continue;
      if (departamentoId !== null && this.d.banco.usuario(e.usuarioId).departamento_id !== departamentoId) continue;
      if (termo && !e.nome.toLowerCase().includes(termo.toLowerCase())) continue;
      contagem.set(e.nome, (contagem.get(e.nome) ?? 0) + 1);
    }
    return Promise.resolve(
      [...contagem]
        .map(([nome, total]) => ({ nome, total }))
        .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome))
        .slice(0, limite),
    );
  }

  curriculo(ctx: ContextoTransacao, usuarioId: Id): Promise<ItemCurriculoRegistro[]> {
    return Promise.resolve(this.d.curriculo.filter((i) => i.empresaId === ctx.empresaId && i.usuarioId === usuarioId).sort((a, b) => a.ordem - b.ordem));
  }

  itemCurriculo(ctx: ContextoTransacao, id: Id): Promise<ItemCurriculoRegistro | null> {
    return Promise.resolve(this.d.curriculo.find((i) => i.empresaId === ctx.empresaId && i.id === id) ?? null);
  }

  criarItemCurriculo(ctx: ContextoTransacao, usuarioId: Id, ordem: number, dados: DadosItemCurriculo): Promise<Id> {
    const id = this.d.banco.proximoId();
    this.d.curriculo.push({ id, empresaId: ctx.empresaId, usuarioId, tipo: dados.tipo, ordem, dados, atualizadoEm: this.d.w04.relogio.agora() });
    return Promise.resolve(id);
  }

  atualizarItemCurriculo(ctx: ContextoTransacao, id: Id, ordem: number, dados: DadosItemCurriculo): Promise<void> {
    const item = this.d.curriculo.find((i) => i.empresaId === ctx.empresaId && i.id === id);
    if (item) Object.assign(item, { ordem, dados, tipo: dados.tipo, atualizadoEm: this.d.w04.relogio.agora() });
    return Promise.resolve();
  }

  excluirItemCurriculo(ctx: ContextoTransacao, id: Id): Promise<void> {
    const i = this.d.curriculo.findIndex((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (i >= 0) this.d.curriculo.splice(i, 1);
    return Promise.resolve();
  }

  anexoDoUsuario(ctx: ContextoTransacao, anexoId: Id, usuarioId: Id): Promise<{ mime: string } | null> {
    const a = this.d.w04.anexos.find((x) => x.empresaId === ctx.empresaId && x.id === anexoId && x.enviadoPorId === usuarioId && x.excluidoEm === null);
    return Promise.resolve(a ? { mime: a.mime_real } : null);
  }

  no(ctx: ContextoTransacao, id: Id): Promise<NoOrganogramaRegistro | null> {
    const u = this.d.usuarios(ctx).find((x) => x.id === id && ativo(x));
    return Promise.resolve(u ? this.paraNo(u, ctx) : null);
  }

  subordinados(ctx: ContextoTransacao, superiorId: Id): Promise<NoOrganogramaRegistro[]> {
    return Promise.resolve(this.d.usuarios(ctx).filter((u) => u.superior_id === superiorId && ativo(u)).map((u) => this.paraNo(u, ctx)));
  }

  buscarPessoas(ctx: ContextoTransacao, termo: string, limite: number): Promise<NoOrganogramaRegistro[]> {
    const t = termo.toLowerCase();
    return Promise.resolve(
      this.d
        .usuarios(ctx)
        .filter((u) => ativo(u) && u.nome.toLowerCase().includes(t))
        .slice(0, limite)
        .map((u) => this.paraNo(u, ctx)),
    );
  }

  buscarTalentos(ctx: ContextoTransacao, filtro: FiltroTalentos): Promise<PaginaRegistros<TalentoDto>> {
    const habilidade = filtro.habilidade?.toLowerCase();
    const itens = this.d
      .usuarios(ctx)
      .filter((u) => ativo(u) && !u.externo)
      .map((u) => ({
        id: u.id,
        nome: u.nome,
        cargo: null,
        departamento: null,
        habilidades: this.d.etiquetas.filter((e) => e.empresaId === ctx.empresaId && e.usuarioId === u.id && e.tipo === 'HABILIDADE').map((e) => e.nome),
      }))
      .filter((t) => habilidade === undefined || t.habilidades.some((h) => h.toLowerCase().includes(habilidade)));
    const inicio = (filtro.pagina - 1) * filtro.por_pagina;
    return Promise.resolve({ itens: itens.slice(inicio, inicio + filtro.por_pagina), total: itens.length });
  }

  ativos(ctx: ContextoTransacao, departamentoIds: readonly Id[]): Promise<Id[]> {
    return Promise.resolve(
      this.d
        .usuarios(ctx)
        .filter((u) => ativo(u) && !u.externo && (departamentoIds.length === 0 || (u.departamento_id !== null && departamentoIds.includes(u.departamento_id))))
        .map((u) => u.id),
    );
  }
}

export class RepositorioFichaMedicaMemoria implements RepositorioFichaMedica {
  constructor(private readonly d: DadosWave06) {}

  private ativoNaEmpresa(ctx: ContextoTransacao, id: Id): boolean {
    const u = this.d.usuarios(ctx).find((x) => x.id === id);
    return u !== undefined && ativo(u);
  }

  private registro(c: DadosWave06['concessoes'][number]): ConcessaoRegistro {
    return { id: c.id, titularId: c.titularId, autorizado: this.d.ref(c.autorizadoId), escopo: c.escopo, concedidoEm: c.concedidoEm, expiraEm: c.expiraEm, revogadoEm: c.revogadoEm };
  }

  ficha(ctx: ContextoTransacao, titularId: Id): Promise<{ id: Id; campos: CamposCifrados; atualizadoEm: Date } | null> {
    return Promise.resolve(this.d.fichas.get(chave(ctx, titularId)) ?? null);
  }

  salvarFicha(ctx: ContextoTransacao, titularId: Id, campos: CamposCifrados): Promise<Id> {
    const id = this.d.fichas.get(chave(ctx, titularId))?.id ?? this.d.banco.proximoId();
    this.d.fichas.set(chave(ctx, titularId), { id, campos: { ...campos }, atualizadoEm: this.d.w04.relogio.agora() });
    return Promise.resolve(id);
  }

  contatos(ctx: ContextoTransacao, titularId: Id): Promise<CamposCifrados[]> {
    return Promise.resolve(this.d.contatos.get(chave(ctx, titularId)) ?? []);
  }

  substituirContatos(ctx: ContextoTransacao, titularId: Id, contatos: readonly CamposCifrados[]): Promise<void> {
    this.d.contatos.set(chave(ctx, titularId), [...contatos]);
    return Promise.resolve();
  }

  concessaoVigente(ctx: ContextoTransacao, titularId: Id, autorizadoId: Id, agora: Date): Promise<EscopoConcessaoFicha | null> {
    const c = this.d.concessoes.find(
      (x) =>
        x.empresaId === ctx.empresaId &&
        x.titularId === titularId &&
        x.autorizadoId === autorizadoId &&
        x.revogadoEm === null &&
        (x.expiraEm === null || x.expiraEm > agora),
    );
    if (!c || !this.ativoNaEmpresa(ctx, titularId) || !this.ativoNaEmpresa(ctx, autorizadoId)) return Promise.resolve(null);
    return Promise.resolve(c.escopo);
  }

  concessoes(ctx: ContextoTransacao, titularId: Id): Promise<ConcessaoRegistro[]> {
    return Promise.resolve(this.d.concessoes.filter((c) => c.empresaId === ctx.empresaId && c.titularId === titularId).map((c) => this.registro(c)));
  }

  concessao(ctx: ContextoTransacao, id: Id): Promise<ConcessaoRegistro | null> {
    const c = this.d.concessoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    return Promise.resolve(c ? this.registro(c) : null);
  }

  existeConcessaoAtiva(ctx: ContextoTransacao, titularId: Id, autorizadoId: Id, agora: Date): Promise<boolean> {
    return Promise.resolve(this.d.concessoes.some((c) => c.empresaId === ctx.empresaId && c.titularId === titularId && c.autorizadoId === autorizadoId && c.revogadoEm === null && (c.expiraEm === null || c.expiraEm > agora)));
  }

  criarConcessao(ctx: ContextoTransacao, dados: { titularId: Id; autorizadoId: Id; escopo: EscopoConcessaoFicha; expiraEm: Date | null; concedidoEm: Date }): Promise<Id> {
    for (const c of this.d.concessoes)
      if (c.empresaId === ctx.empresaId && c.titularId === dados.titularId && c.autorizadoId === dados.autorizadoId && c.revogadoEm === null && c.expiraEm !== null && c.expiraEm <= dados.concedidoEm)
        c.revogadoEm = dados.concedidoEm;
    const id = this.d.banco.proximoId();
    this.d.concessoes.push({ id, empresaId: ctx.empresaId, ...dados, revogadoEm: null });
    return Promise.resolve(id);
  }

  revogarConcessao(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.d.concessoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (c && c.revogadoEm === null) c.revogadoEm = quando;
    return Promise.resolve();
  }
}

/** Publicações também entram em `w04.conteudos` (tipo PUBLICACAO_SOCIAL) para `/comum` funcionar. */
export class RepositorioSocialMemoria implements RepositorioSocial {
  private readonly visibilidade = new ServicoVisibilidade();

  constructor(private readonly d: DadosWave06) {}

  private achar(ctx: ContextoTransacao, id: Id): DadosWave06['publicacoes'][number] | undefined {
    return this.d.publicacoes.find((p) => p.empresaId === ctx.empresaId && p.reg.id === id && p.excluidoEm === null);
  }

  criar(ctx: ContextoTransacao, dados: NovaPublicacao): Promise<Id> {
    const id = this.d.w04.criarConteudo(ctx.empresaId, dados.autorId, dados.texto.slice(0, 200), dados.regra, {
      tipo: TipoConteudo.PUBLICACAO_SOCIAL,
      status: StatusPublicacao.PUBLICADO,
      publicadoEm: dados.publicadoEm,
    });
    this.d.publicacoes.push({
      empresaId: ctx.empresaId,
      excluidoEm: null,
      chave: dados.chaveAutomatica ?? null,
      reg: {
        id,
        autor: this.d.ref(dados.autorId),
        alvo: dados.alvoId ? this.d.ref(dados.alvoId) : null,
        texto: dados.texto,
        midias: [],
        mencoes: dados.mencoes.map((m) => this.d.ref(m)),
        regra: dados.regra,
        publicadoEm: dados.publicadoEm,
        editadoEm: null,
        fixadoAte: null,
        origemAutomatica: dados.origemAutomatica ?? null,
        moderacao: ModeracaoPublicacao.VISIVEL,
        motivoModeracao: null,
      },
    });
    return Promise.resolve(id);
  }

  buscar(ctx: ContextoTransacao, id: Id): Promise<PublicacaoRegistro | null> {
    const p = this.achar(ctx, id);
    return Promise.resolve(p ? { ...p.reg } : null);
  }

  editar(ctx: ContextoTransacao, id: Id, texto: string, mencoes: readonly Id[], quando: Date): Promise<void> {
    const p = this.achar(ctx, id);
    if (p) p.reg = { ...p.reg, texto, mencoes: mencoes.map((m) => this.d.ref(m)), editadoEm: quando };
    return Promise.resolve();
  }

  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const p = this.achar(ctx, id);
    if (p) p.excluidoEm = quando;
    const c = this.d.w04.conteudos.find((x) => x.id === id);
    if (c) c.excluidoEm = quando;
    return Promise.resolve();
  }

  feed(ctx: ContextoTransacao, f: FiltroFeed): Promise<PublicacaoRegistro[]> {
    const leitor = f.perfil.usuarioId;
    const itens = this.d.publicacoes
      .filter((p) => p.empresaId === ctx.empresaId && p.excluidoEm === null)
      .map((p) => p.reg)
      .filter((r) => r.moderacao !== ModeracaoPublicacao.REMOVIDA)
      .filter((r) => r.moderacao !== ModeracaoPublicacao.OCULTA || f.moderador || r.autor.id === leitor)
      .filter((r) => r.publicadoEm <= f.agora || r.autor.id === leitor)
      .filter((r) => this.visibilidade.visivel(r.regra, f.perfil, { autorId: r.autor.id }))
      .filter((r) => f.usuarioId === undefined || r.autor.id === f.usuarioId || r.alvo?.id === f.usuarioId)
      .filter((r) => (f.fixadas ? r.fixadoAte !== null && r.fixadoAte > f.agora : r.fixadoAte === null || r.fixadoAte <= f.agora))
      .filter((r) => {
        const c = f.cursor;
        if (f.fixadas || !c) return true;
        return r.publicadoEm < c.publicadoEm || (r.publicadoEm.getTime() === c.publicadoEm.getTime() && r.id < c.id);
      })
      .sort((a, b) => b.publicadoEm.getTime() - a.publicadoEm.getTime() || b.id - a.id);
    return Promise.resolve(itens.slice(0, f.limite).map((r) => ({ ...r })));
  }

  existeChaveAutomatica(ctx: ContextoTransacao, chaveAutomatica: string): Promise<boolean> {
    return Promise.resolve(this.d.publicacoes.some((p) => p.empresaId === ctx.empresaId && p.chave === chaveAutomatica));
  }

  vincularMidia(ctx: ContextoTransacao, anexoId: Id, publicacaoId: Id, autorId: Id): Promise<boolean> {
    const a = this.d.w04.anexos.find((x) => x.empresaId === ctx.empresaId && x.id === anexoId && x.enviadoPorId === autorId && x.recurso_id === null && x.excluidoEm === null);
    const p = this.achar(ctx, publicacaoId);
    if (!a || !p) return Promise.resolve(false);
    a.recurso_tipo = 'PUBLICACAO_SOCIAL';
    a.recurso_id = publicacaoId;
    p.reg = { ...p.reg, midias: [...p.reg.midias, anexoId] };
    return Promise.resolve(true);
  }

  ativos(ctx: ContextoTransacao, ids: readonly Id[]): Promise<Id[]> {
    return Promise.resolve(this.d.usuarios(ctx).filter((u) => ids.includes(u.id) && ativo(u)).map((u) => u.id));
  }

  denunciar(ctx: ContextoTransacao, publicacaoId: Id, denuncianteId: Id, motivo: string): Promise<boolean> {
    if (this.d.denuncias.some((x) => x.empresaId === ctx.empresaId && x.publicacaoId === publicacaoId && x.denuncianteId === denuncianteId)) return Promise.resolve(false);
    this.d.denuncias.push({ empresaId: ctx.empresaId, publicacaoId, denuncianteId, motivo, analisada: false });
    return Promise.resolve(true);
  }

  contarDenuncias(ctx: ContextoTransacao, publicacaoId: Id): Promise<number> {
    return Promise.resolve(this.d.denuncias.filter((x) => x.empresaId === ctx.empresaId && x.publicacaoId === publicacaoId && !x.analisada).length);
  }

  definirModeracao(ctx: ContextoTransacao, publicacaoId: Id, moderacao: ModeracaoPublicacao, motivo: string | null): Promise<void> {
    const p = this.achar(ctx, publicacaoId);
    if (p) p.reg = { ...p.reg, moderacao, motivoModeracao: motivo };
    return Promise.resolve();
  }

  marcarDenunciasAnalisadas(ctx: ContextoTransacao, publicacaoId: Id): Promise<void> {
    for (const x of this.d.denuncias) if (x.empresaId === ctx.empresaId && x.publicacaoId === publicacaoId) x.analisada = true;
    return Promise.resolve();
  }

  denunciadas(ctx: ContextoTransacao, pagina: number, porPagina: number): Promise<PaginaRegistros<PublicacaoDenunciadaRegistro>> {
    const ids = [...new Set(this.d.denuncias.filter((x) => x.empresaId === ctx.empresaId && !x.analisada).map((x) => x.publicacaoId))];
    const itens: PublicacaoDenunciadaRegistro[] = [];
    for (const id of ids) {
      const p = this.achar(ctx, id);
      if (!p) continue;
      const pendentes = this.d.denuncias.filter((x) => x.empresaId === ctx.empresaId && x.publicacaoId === id && !x.analisada);
      itens.push({ publicacao: { ...p.reg }, total: pendentes.length, motivos: pendentes.map((x) => x.motivo) });
    }
    const inicio = (pagina - 1) * porPagina;
    return Promise.resolve({ itens: itens.slice(inicio, inicio + porPagina), total: itens.length });
  }

  fixar(ctx: ContextoTransacao, publicacaoId: Id, ate: Date | null): Promise<void> {
    const p = this.achar(ctx, publicacaoId);
    if (p) p.reg = { ...p.reg, fixadoAte: ate };
    return Promise.resolve();
  }
}

export class RepositorioAniversariantesMemoria implements RepositorioAniversariantes {
  constructor(private readonly d: DadosWave06) {}

  private registro(ctx: ContextoTransacao, u: UsuarioMemoria): PessoaDatasRegistro {
    const p = this.d.privacidade(ctx, u.id);
    return {
      id: u.id,
      nome: u.nome,
      unidade: null,
      cargo: null,
      departamento: null,
      superiorId: u.superior_id,
      nascimento: data(u.nascimento),
      admissao: data(u.admissao),
      exibirAniversario: p.exibir_aniversario,
      exibirTempoCasa: p.exibir_tempo_casa,
    };
  }

  pessoas(ctx: ContextoTransacao): Promise<PessoaDatasRegistro[]> {
    return Promise.resolve(
      this.d
        .usuarios(ctx)
        .filter((u) => ativo(u) && !u.externo && (u.nascimento !== null || u.admissao !== null))
        .map((u) => this.registro(ctx, u)),
    );
  }

  pessoa(ctx: ContextoTransacao, id: Id): Promise<PessoaDatasRegistro | null> {
    const u = this.d.usuarios(ctx).find((x) => x.id === id && ativo(x) && !x.externo);
    return Promise.resolve(u ? this.registro(ctx, u) : null);
  }

  registrarMensagem(ctx: ContextoTransacao, dados: NovaMensagemAniversario): Promise<Id> {
    const id = this.d.banco.proximoId();
    this.d.mensagens.push({ id, empresaId: ctx.empresaId, ...dados });
    return Promise.resolve(id);
  }
}
