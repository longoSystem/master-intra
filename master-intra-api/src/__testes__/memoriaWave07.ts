import { AcaoPermissao, ModuloCodigo, StatusPublicacao, TipoConteudo, type Id, type TipoContatoExterno } from '@master-intra/contratos';
import { ErroConflito } from '../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import { ServicoVisibilidade } from '../compartilhado/visibilidade/servicoVisibilidade.js';
import type {
  CandidatoDuplicado,
  ColaboradorRegistro,
  ContatoAgendaRegistro,
  DadosContatoAgenda,
  FiltroAgenda,
  FiltroDiretorio,
  RepositorioAgenda,
  RepositorioDiretorio,
} from '../modulos/contatos/ports.js';
import type {
  ConfiguracaoEnquete,
  EnqueteRegistro,
  FiltroListagemEnquetes,
  ParticipacaoRegistro,
  PerguntaDados,
  PerguntaRegistro,
  RepositorioEnquetes,
  VotoIdentificado,
} from '../modulos/enquetes/ports.js';
import type {
  CategoriaSoftwareRegistro,
  DadosCategoriaSoftware,
  DadosSoftware,
  RepositorioSoftwares,
  ResultadoVerificacaoLink,
  SoftwareRegistro,
  VerificadorLinks,
} from '../modulos/softwares/ports.js';
import type { BancoMemoria, UsuarioMemoria } from './memoria.js';
import type { DadosWave05 } from './memoriaWave05.js';
import type { DadosWave06 } from './memoriaWave06.js';

type DoTenant<T> = T & { empresaId: Id };

const ref = (prefixo: string, id: Id | null): { id: Id; nome: string } | null => (id === null ? null : { id, nome: `${prefixo} ${id}` });
const contem = (texto: string | null, termo: string): boolean => (texto ?? '').toLowerCase().includes(termo.toLowerCase());
const pagina = <T>(itens: T[], f: { pagina: number; por_pagina: number }): T[] => itens.slice((f.pagina - 1) * f.por_pagina, f.pagina * f.por_pagina);

/** Estado compartilhado dos fakes da Wave 07 (expostos para asserções, ex.: CA-05). */
export class DadosWave07 {
  readonly enquetes: DoTenant<EnqueteRegistro>[] = [];
  readonly participacoes: DoTenant<{ conteudoId: Id; usuarioId: Id; participouEm: Date }>[] = [];
  /** `usuarioId` null em enquete anônima (CA-05: sem vínculo voto ↔ participante). */
  readonly votos: DoTenant<{ conteudoId: Id; opcaoId: Id; usuarioId: Id | null }>[] = [];
  readonly contatos: DoTenant<ContatoAgendaRegistro & { chave: string; excluidoEm: Date | null }>[] = [];
  readonly categorias: DoTenant<CategoriaSoftwareRegistro & { excluidoEm: Date | null }>[] = [];
  readonly softwares: DoTenant<SoftwareRegistro & { excluidoEm: Date | null }>[] = [];
  readonly favoritos: DoTenant<{ softwareId: Id; usuarioId: Id }>[] = [];

  constructor(
    readonly w05: DadosWave05,
    readonly w06: DadosWave06,
  ) {}

  get banco(): BancoMemoria {
    return this.w06.banco;
  }

  proximoId(): Id {
    return this.banco.proximoId();
  }
}

// ---------------------------------------------------------------------------- enquetes

export class RepositorioEnquetesMemoria implements RepositorioEnquetes {
  private readonly visibilidade = new ServicoVisibilidade();
  constructor(private readonly d: DadosWave07) {}

  private achar(ctx: ContextoTransacao, conteudoId: Id) {
    return this.d.enquetes.find((e) => e.empresaId === ctx.empresaId && e.conteudoId === conteudoId);
  }

  private perguntas(dados: readonly PerguntaDados[]): PerguntaRegistro[] {
    return dados.map((p, i) => ({
      id: this.d.proximoId(),
      texto: p.texto,
      ordem: i,
      opcoes: p.opcoes.map((o, j) => ({ id: this.d.proximoId(), texto: o.texto, ordem: j, correta: o.correta })),
    }));
  }

  async criar(ctx: ContextoTransacao, conteudoId: Id, config: ConfiguracaoEnquete, perguntas: readonly PerguntaDados[]): Promise<void> {
    this.d.enquetes.push({ empresaId: ctx.empresaId, conteudoId, ...config, perguntas: this.perguntas(perguntas) });
  }

  async atualizarConfiguracao(ctx: ContextoTransacao, conteudoId: Id, config: ConfiguracaoEnquete): Promise<void> {
    const e = this.achar(ctx, conteudoId);
    if (e) Object.assign(e, config);
  }

  async substituirPerguntas(ctx: ContextoTransacao, conteudoId: Id, perguntas: readonly PerguntaDados[]): Promise<void> {
    const e = this.achar(ctx, conteudoId);
    if (e) e.perguntas = this.perguntas(perguntas);
  }

  async buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<EnqueteRegistro | null> {
    const e = this.achar(ctx, conteudoId);
    if (!e) return null;
    const { empresaId: _e, ...reg } = e;
    return structuredClone(reg);
  }

  async listar(ctx: ContextoTransacao, f: FiltroListagemEnquetes): Promise<PaginaRegistros<Id>> {
    const agora = f.agora.getTime();
    const linhas = this.d.enquetes
      .filter((e) => e.empresaId === ctx.empresaId)
      .flatMap((e) => {
        const c = this.d.w05.conteudos.find((x) => x.empresaId === ctx.empresaId && x.id === e.conteudoId && x.tipo === TipoConteudo.ENQUETE && x.excluidoEm === null);
        return c ? [{ e, c }] : [];
      })
      .filter(({ e, c }) => {
        if (f.leitor && (c.status !== StatusPublicacao.PUBLICADO || e.inicioEm.getTime() > agora || !this.visibilidade.visivel(c.regra, f.leitor, { autorId: c.autorId }))) return false;
        if (f.filtro === 'ABERTAS' && !(e.inicioEm.getTime() <= agora && (e.fimEm === null || e.fimEm.getTime() > agora))) return false;
        if (f.filtro === 'FECHADAS' && !(e.fimEm !== null && e.fimEm.getTime() <= agora)) return false;
        if (f.autorId !== undefined && c.autorId !== f.autorId) return false;
        if (f.tipo !== undefined && e.tipo !== f.tipo) return false;
        if (f.publicacaoId !== undefined && e.publicacaoId !== f.publicacaoId) return false;
        return f.busca === undefined || contem(c.titulo, f.busca);
      })
      .sort((a, b) => (f.direcao === 'asc' ? 1 : -1) * (a.e.inicioEm.getTime() - b.e.inicioEm.getTime()) || b.c.id - a.c.id);
    return { itens: pagina(linhas, f).map(({ c }) => c.id), total: linhas.length };
  }

  async participouEm(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id): Promise<Date | null> {
    return this.d.participacoes.find((p) => p.empresaId === ctx.empresaId && p.conteudoId === conteudoId && p.usuarioId === usuarioId)?.participouEm ?? null;
  }

  async participadas(ctx: ContextoTransacao, conteudoIds: readonly Id[], usuarioId: Id): Promise<Set<Id>> {
    return new Set(this.d.participacoes.filter((p) => p.empresaId === ctx.empresaId && p.usuarioId === usuarioId && conteudoIds.includes(p.conteudoId)).map((p) => p.conteudoId));
  }

  async totaisParticipantes(ctx: ContextoTransacao, conteudoIds: readonly Id[]): Promise<Map<Id, number>> {
    return new Map(conteudoIds.map((id) => [id, this.d.participacoes.filter((p) => p.empresaId === ctx.empresaId && p.conteudoId === id).length]));
  }

  async registrarVoto(ctx: ContextoTransacao, conteudoId: Id, usuarioId: Id, opcaoIds: readonly Id[], anonima: boolean, quando: Date): Promise<void> {
    // Espelha a unique (enquete_id, usuario_id) de enquete_participacoes.
    if (await this.participouEm(ctx, conteudoId, usuarioId)) throw new ErroConflito('Você já participou desta enquete.');
    this.d.participacoes.push({ empresaId: ctx.empresaId, conteudoId, usuarioId, participouEm: quando });
    for (const opcaoId of opcaoIds) this.d.votos.push({ empresaId: ctx.empresaId, conteudoId, opcaoId, usuarioId: anonima ? null : usuarioId });
  }

  async contagemPorOpcao(ctx: ContextoTransacao, conteudoId: Id): Promise<Map<Id, number>> {
    const mapa = new Map<Id, number>();
    for (const v of this.d.votos) if (v.empresaId === ctx.empresaId && v.conteudoId === conteudoId) mapa.set(v.opcaoId, (mapa.get(v.opcaoId) ?? 0) + 1);
    return mapa;
  }

  async votosIdentificados(ctx: ContextoTransacao, conteudoId: Id): Promise<VotoIdentificado[]> {
    const e = this.achar(ctx, conteudoId);
    if (!e || e.anonima) return [];
    return this.d.votos.flatMap((v) => {
      if (v.empresaId !== ctx.empresaId || v.conteudoId !== conteudoId || v.usuarioId === null) return [];
      const u = this.d.banco.usuarios.find((x) => x.id === v.usuarioId);
      return [{ usuarioId: v.usuarioId, nome: u?.nome ?? '', departamento: ref('Departamento', u?.departamento_id ?? null), opcaoId: v.opcaoId }];
    });
  }

  async participacoes(ctx: ContextoTransacao, conteudoId: Id): Promise<ParticipacaoRegistro[]> {
    return this.d.participacoes
      .filter((p) => p.empresaId === ctx.empresaId && p.conteudoId === conteudoId)
      .map((p) => ({ usuarioId: p.usuarioId, nome: this.d.w05.nome(p.usuarioId), participouEm: p.participouEm }));
  }
}

// ---------------------------------------------------------------------------- contatos

const ativo = (u: UsuarioMemoria): boolean => u.situacao === 'ATIVO' && !u.externo && u.anonimizadoEm === null && u.desligado_em === null;

export class RepositorioDiretorioMemoria implements RepositorioDiretorio {
  constructor(private readonly d: DadosWave07) {}

  private registro(ctx: ContextoTransacao, u: UsuarioMemoria): ColaboradorRegistro {
    const p = this.d.w06.privacidade(ctx, u.id);
    return {
      id: u.id,
      nome: u.nome,
      email: u.email,
      telefone: u.telefone,
      ramal: u.ramal,
      avatarChave: null,
      cargo: ref('Cargo', u.cargo_id),
      departamento: ref('Departamento', u.departamento_id),
      unidade: ref('Unidade', u.unidade_id),
      superior: u.superior_id === null ? null : { id: u.superior_id, nome: this.d.w05.nome(u.superior_id) },
      nascimento: u.nascimento ? new Date(`${u.nascimento.slice(0, 10)}T00:00:00.000Z`) : null,
      exibirEmail: p.exibir_email,
      exibirTelefone: p.exibir_telefone,
      exibirAniversario: p.exibir_aniversario,
    };
  }

  async listar(ctx: ContextoTransacao, f: FiltroDiretorio): Promise<PaginaRegistros<ColaboradorRegistro> & { letras: string[] }> {
    const escopo = this.d.banco.usuarios.filter(
      (u) =>
        u.empresaId === ctx.empresaId &&
        ativo(u) &&
        (f.escopo.departamentoId === undefined || u.departamento_id === f.escopo.departamentoId) &&
        (f.escopo.unidadeId === undefined || u.unidade_id === f.escopo.unidadeId),
    );
    const letras = [...new Set(escopo.map((u) => u.nome.normalize('NFD').charAt(0).toUpperCase()))].filter((l) => /^[A-Z]$/.test(l)).sort();
    const itens = escopo
      .map((u) => this.registro(ctx, u))
      .filter(
        (c) =>
          (f.letra === undefined || c.nome.normalize('NFD').toUpperCase().startsWith(f.letra)) &&
          (f.nome === undefined || contem(c.nome, f.nome)) &&
          (f.email === undefined || (c.exibirEmail && contem(c.email, f.email))) &&
          (f.palavraChave === undefined || contem(c.nome, f.palavraChave)) &&
          (f.cargoId === undefined || c.cargo?.id === f.cargoId) &&
          (f.departamentoId === undefined || c.departamento?.id === f.departamentoId) &&
          (f.unidadeId === undefined || c.unidade?.id === f.unidadeId),
      )
      .sort((a, b) => (f.direcao === 'desc' ? -1 : 1) * a.nome.localeCompare(b.nome) || a.id - b.id);
    return { itens: pagina(itens, f), total: itens.length, letras };
  }

  async buscar(ctx: ContextoTransacao, usuarioId: Id): Promise<ColaboradorRegistro | null> {
    const u = this.d.banco.usuarios.find((x) => x.empresaId === ctx.empresaId && x.id === usuarioId && ativo(x));
    return u ? this.registro(ctx, u) : null;
  }
}

export class RepositorioAgendaMemoria implements RepositorioAgenda {
  constructor(
    private readonly d: DadosWave07,
    private readonly agora: () => Date,
  ) {}

  private ativos(ctx: ContextoTransacao) {
    return this.d.contatos.filter((c) => c.empresaId === ctx.empresaId && c.excluidoEm === null);
  }

  private limpo(c: DoTenant<ContatoAgendaRegistro & { chave: string; excluidoEm: Date | null }>): ContatoAgendaRegistro {
    const { empresaId: _e, chave: _c, excluidoEm: _x, ...reg } = c;
    return structuredClone(reg);
  }

  async criar(ctx: ContextoTransacao, dados: DadosContatoAgenda, chave: string): Promise<Id> {
    const id = this.d.proximoId();
    const agora = this.agora();
    this.d.contatos.push({ empresaId: ctx.empresaId, id, ...structuredClone(dados), chave, criadoEm: agora, atualizadoEm: agora, excluidoEm: null });
    return id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosContatoAgenda, chave: string): Promise<void> {
    const c = this.ativos(ctx).find((x) => x.id === id);
    if (c) Object.assign(c, structuredClone(dados), { chave, atualizadoEm: this.agora() });
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<ContatoAgendaRegistro | null> {
    const c = this.ativos(ctx).find((x) => x.id === id);
    return c ? this.limpo(c) : null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroAgenda): Promise<PaginaRegistros<ContatoAgendaRegistro>> {
    const itens = this.ativos(ctx)
      .filter(
        (c) =>
          (f.tipo === undefined || c.tipo === f.tipo) &&
          (f.letra === undefined || c.nome.toUpperCase().startsWith(f.letra)) &&
          (f.busca === undefined || [c.nome, c.organizacao, c.email, c.cargo].some((v) => contem(v, f.busca ?? ''))) &&
          (f.etiqueta === undefined || c.etiquetas.some((e) => e.toLowerCase() === f.etiqueta?.toLowerCase())),
      )
      .sort((a, b) => (f.direcao === 'desc' ? -1 : 1) * a.nome.localeCompare(b.nome) || a.id - b.id);
    return { itens: pagina(itens, f).map((c) => this.limpo(c)), total: itens.length };
  }

  async todos(ctx: ContextoTransacao, tipo?: TipoContatoExterno): Promise<ContatoAgendaRegistro[]> {
    return this.ativos(ctx)
      .filter((c) => tipo === undefined || c.tipo === tipo)
      .map((c) => this.limpo(c));
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const c = this.ativos(ctx).find((x) => x.id === id);
    if (c) c.excluidoEm = quando;
  }

  async candidatosDuplicidade(ctx: ContextoTransacao, emails: readonly string[], telefones: readonly string[]): Promise<CandidatoDuplicado[]> {
    return this.ativos(ctx)
      .filter((c) => (c.email !== null && emails.includes(c.email.toLowerCase())) || [c.telefone, c.celular].some((t) => t !== null && telefones.includes(t)))
      .map((c) => ({ id: c.id, nome: c.nome, email: c.email?.toLowerCase() ?? null, telefones: [c.telefone, c.celular].filter((t): t is string => t !== null) }));
  }
}

// ---------------------------------------------------------------------------- softwares

export class RepositorioSoftwaresMemoria implements RepositorioSoftwares {
  constructor(private readonly d: DadosWave07) {}

  private cats(ctx: ContextoTransacao) {
    return this.d.categorias.filter((c) => c.empresaId === ctx.empresaId && c.excluidoEm === null);
  }

  private sws(ctx: ContextoTransacao) {
    return this.d.softwares.filter((s) => s.empresaId === ctx.empresaId && s.excluidoEm === null);
  }

  private limpo(s: DoTenant<SoftwareRegistro & { excluidoEm: Date | null }>, ctx: ContextoTransacao): SoftwareRegistro {
    const { empresaId: _e, excluidoEm: _x, ...reg } = s;
    const cat = reg.categoriaId === null ? undefined : this.cats(ctx).find((c) => c.id === reg.categoriaId);
    return { ...structuredClone(reg), categoria: cat ? { id: cat.id, nome: cat.nome } : null };
  }

  async categorias(ctx: ContextoTransacao): Promise<CategoriaSoftwareRegistro[]> {
    return this.cats(ctx)
      .map(({ id, nome, icone, ordem }) => ({ id, nome, icone, ordem }))
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  }

  async buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaSoftwareRegistro | null> {
    const c = this.cats(ctx).find((x) => x.id === id);
    return c ? { id: c.id, nome: c.nome, icone: c.icone, ordem: c.ordem } : null;
  }

  async criarCategoria(ctx: ContextoTransacao, dados: DadosCategoriaSoftware): Promise<Id> {
    if (this.cats(ctx).some((c) => c.nome === dados.nome)) throw new ErroConflito('Categoria já existe.');
    const id = this.d.proximoId();
    this.d.categorias.push({ empresaId: ctx.empresaId, id, ...dados, excluidoEm: null });
    return id;
  }

  async atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: DadosCategoriaSoftware): Promise<void> {
    const c = this.cats(ctx).find((x) => x.id === id);
    if (c) Object.assign(c, dados);
  }

  async excluirCategoria(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean> {
    if (this.sws(ctx).some((s) => s.categoriaId === id)) return false;
    const c = this.cats(ctx).find((x) => x.id === id);
    if (c) c.excluidoEm = quando;
    return true;
  }

  async todos(ctx: ContextoTransacao): Promise<SoftwareRegistro[]> {
    return this.sws(ctx).map((s) => this.limpo(s, ctx));
  }

  async buscar(ctx: ContextoTransacao, id: Id): Promise<SoftwareRegistro | null> {
    const s = this.sws(ctx).find((x) => x.id === id);
    return s ? this.limpo(s, ctx) : null;
  }

  async criar(ctx: ContextoTransacao, dados: DadosSoftware): Promise<Id> {
    const id = this.d.proximoId();
    this.d.softwares.push({ empresaId: ctx.empresaId, id, ...structuredClone(dados), categoria: null, acessos: 0, linkOk: null, linkVerificadoEm: null, excluidoEm: null });
    return id;
  }

  async atualizar(ctx: ContextoTransacao, id: Id, dados: DadosSoftware): Promise<void> {
    const s = this.sws(ctx).find((x) => x.id === id);
    if (!s) return;
    const reset = s.url !== dados.url ? { linkOk: null, linkVerificadoEm: null } : {};
    Object.assign(s, structuredClone(dados), reset);
  }

  async excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const s = this.sws(ctx).find((x) => x.id === id);
    if (s) s.excluidoEm = quando;
  }

  async favoritos(ctx: ContextoTransacao, usuarioId: Id): Promise<Id[]> {
    return this.d.favoritos.filter((f) => f.empresaId === ctx.empresaId && f.usuarioId === usuarioId).map((f) => f.softwareId);
  }

  async favoritar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void> {
    if (!(await this.favoritos(ctx, usuarioId)).includes(id)) this.d.favoritos.push({ empresaId: ctx.empresaId, softwareId: id, usuarioId });
  }

  async desfavoritar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void> {
    const i = this.d.favoritos.findIndex((f) => f.empresaId === ctx.empresaId && f.softwareId === id && f.usuarioId === usuarioId);
    if (i >= 0) this.d.favoritos.splice(i, 1);
  }

  async registrarAcesso(ctx: ContextoTransacao, id: Id): Promise<number> {
    const s = this.sws(ctx).find((x) => x.id === id);
    if (!s) return 0;
    s.acessos += 1;
    return s.acessos;
  }

  async paraVerificar(ctx: ContextoTransacao, antesDe: Date, limite: number): Promise<{ id: Id; nome: string; url: string }[]> {
    return this.sws(ctx)
      .filter((s) => s.linkVerificadoEm === null || s.linkVerificadoEm.getTime() < antesDe.getTime())
      .slice(0, limite)
      .map((s) => ({ id: s.id, nome: s.nome, url: s.url }));
  }

  async registrarVerificacao(ctx: ContextoTransacao, id: Id, r: ResultadoVerificacaoLink, quando: Date): Promise<void> {
    const s = this.sws(ctx).find((x) => x.id === id);
    if (s) Object.assign(s, { linkOk: r.ok, linkVerificadoEm: quando });
  }

  async gestores(ctx: ContextoTransacao): Promise<Id[]> {
    const ids = this.d.banco.atribuicoes
      .filter((a) => a.empresaId === ctx.empresaId && a.permissoes.some((p) => p.modulo === ModuloCodigo.SOF && p.acao === AcaoPermissao.GERENCIAR))
      .map((a) => a.usuarioId);
    return [...new Set(ids)];
  }
}

/** Verificador de links sem rede: URLs em `quebrados` falham. */
export class VerificadorLinksMemoria implements VerificadorLinks {
  readonly quebrados = new Set<string>();
  readonly verificados: string[] = [];

  async verificar(url: string): Promise<ResultadoVerificacaoLink> {
    this.verificados.push(url);
    return this.quebrados.has(url) ? { ok: false, status: 404 } : { ok: true, status: 200 };
  }
}
