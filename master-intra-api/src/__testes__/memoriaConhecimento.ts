import {
  GrupoCurso,
  ListaConhecimento,
  OrdemConhecimento,
  SituacaoMatricula,
  SituacaoUsuario,
  StatusAprovacaoConhecimento,
  StatusPublicacao,
  TipoConteudo,
  TipoItemConhecimento,
  VisibilidadeCurso,
  type AreaConhecimentoDto,
  type CursoSnapshot,
  type FormatoCurso,
  type Id,
  type MotivoPontuacaoConhecimento,
  type PaginacaoEntrada,
  type RespostasAvaliacao,
  type SalvarAreaConhecimentoEntrada,
  type SalvarAssuntoConhecimentoEntrada,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../compartilhado/utilitarios/listagem.js';
import type {
  AlteracaoMatricula,
  AvaliacaoRegistro,
  CabecalhoAvaliacao,
  CertificadoRegistro,
  CursoRegistro,
  DadosCurso,
  DadosModuloCurso,
  DadosObrigatoriedade,
  DadosQuestao,
  DadosTrilha,
  FiltroCursos,
  FiltroEquipe,
  LeitorCursos,
  MatriculaRegistro,
  ModuloCursoRegistro,
  ProgressoAulaRegistro,
  RepositorioCursos,
  RepositorioMatriculas,
  RepositorioTrilhas,
  TentativaRegistro,
  TrilhaRegistro,
} from '../modulos/capacitacao/ports.js';
import type {
  AprovacaoItem,
  ArquivoRegistro,
  DadosItem,
  DadosTopico,
  DadosVersao,
  FiltroConhecimento,
  ItemRegistro,
  LeitorConhecimento,
  NovaPontuacao,
  RepositorioAreas,
  RepositorioConhecimento,
  RespostaRegistro,
  TopicoRegistro,
  VersaoRegistro,
} from '../modulos/conhecimento/ports.js';
import type { DadosFase2 } from './memoriaFase2.js';

type DoTenant<T> = T & { empresaId: Id };
type ItemMemoria = DoTenant<DadosItem & AprovacaoItem & { itemId: Id; conteudoId: Id; tipo: TipoItemConhecimento; versaoAtual: number; revisadoEm: Date | null; criadoEm: Date }>;
type CursoMemoria = DoTenant<DadosCurso & { cursoId: Id; conteudoId: Id; formato: FormatoCurso; convidados: Id[]; grade: ModuloCursoRegistro[]; regras: DadosObrigatoriedade[] }>;

const contem = (texto: string, termo: string): boolean => texto.toLowerCase().includes(termo.toLowerCase());
const paginar = <T>(itens: readonly T[], f: PaginacaoEntrada): PaginaRegistros<T> => ({
  itens: itens.slice((f.pagina - 1) * f.por_pagina, f.pagina * f.por_pagina),
  total: itens.length,
});
const exigir = <T>(valor: T | null | undefined): T => {
  if (valor === undefined || valor === null) throw new Error('registro inexistente no fake');
  return valor;
};
/** Palavras com 4 letras ou mais: aproxima a busca textual, que ignora termos vazios. */
const palavras = (texto: string): string[] => texto.toLowerCase().split(/[^\p{L}\d]+/u).filter((p) => p.length >= 4);

/** Estado compartilhado dos fakes de Conhecimento e Capacitação (exposto para asserções). */
export class DadosConhecimento {
  readonly areas: DoTenant<AreaConhecimentoDto & { excluidaEm: Date | null }>[] = [];
  readonly assuntos: DoTenant<AreaConhecimentoDto & { especialistas: Id[]; excluidoEm: Date | null }>[] = [];
  readonly itens: ItemMemoria[] = [];
  readonly topicos = new Map<Id, TopicoRegistro[]>();
  readonly compartilhados = new Map<Id, Id[]>();
  readonly versoes: (VersaoRegistro & { itemId: Id })[] = [];
  readonly respostas: (RespostaRegistro & { itemId: Id; excluidaEm: Date | null })[] = [];
  readonly pontos: DoTenant<NovaPontuacao>[] = [];
  readonly semSolucao: DoTenant<{ usuarioId: Id; termo: string; totalSugestoes: number; itemId: Id }>[] = [];

  readonly cursos: CursoMemoria[] = [];
  readonly avaliacoes: (Omit<AvaliacaoRegistro, 'totalTentativas'> & { cursoId: Id })[] = [];
  readonly matriculas: DoTenant<MatriculaRegistro>[] = [];
  readonly progressos: (ProgressoAulaRegistro & { matriculaId: Id })[] = [];
  readonly tentativas: (TentativaRegistro & { matriculaId: Id; avaliacaoId: Id; respostas: RespostasAvaliacao })[] = [];
  readonly certificados: DoTenant<Omit<CertificadoRegistro, 'titular'> & { matriculaId: Id }>[] = [];
  readonly trilhas: DoTenant<DadosTrilha & { id: Id; excluidaEm: Date | null }>[] = [];

  constructor(readonly f2: DadosFase2) {}

  get usuarios() {
    return this.f2.w05.w04.banco.usuarios;
  }
  arquivo(id: Id | null): ArquivoRegistro | null {
    const a = this.f2.w05.w04.anexos.find((x) => x.id === id && x.excluidoEm === null);
    return a ? { id: a.id, nome: a.nome_original, tipoMime: a.mime_real, tamanhoBytes: a.tamanho_bytes } : null;
  }
  area(id: Id | null) {
    const a = this.areas.find((x) => x.id === id);
    return a ? { id: a.id, nome: a.nome } : null;
  }
}

export class RepositorioConhecimentoMemoria implements RepositorioConhecimento, RepositorioAreas {
  constructor(private readonly d: DadosConhecimento) {}

  async listarAreas(ctx: ContextoTransacao) {
    return this.d.areas.filter((a) => a.empresaId === ctx.empresaId && a.excluidaEm === null).map(({ empresaId: _e, excluidaEm: _x, ...a }) => a);
  }
  async existeArea(ctx: ContextoTransacao, id: Id) {
    return this.d.areas.some((a) => a.empresaId === ctx.empresaId && a.id === id && a.excluidaEm === null);
  }
  async salvarArea(ctx: ContextoTransacao, id: Id | null, dados: SalvarAreaConhecimentoEntrada) {
    if (this.d.areas.some((a) => a.empresaId === ctx.empresaId && a.nome === dados.nome && a.id !== id)) return null;
    if (id === null) {
      const novo = this.d.f2.id();
      this.d.areas.push({ empresaId: ctx.empresaId, id: novo, excluidaEm: null, ...dados });
      return novo;
    }
    Object.assign(exigir(this.d.areas.find((a) => a.id === id)), dados);
    return id;
  }
  async excluirArea(_ctx: ContextoTransacao, id: Id, quando: Date) {
    exigir(this.d.areas.find((a) => a.id === id)).excluidaEm = quando;
  }

  async listarAssuntos(ctx: ContextoTransacao) {
    return this.d.assuntos
      .filter((a) => a.empresaId === ctx.empresaId && a.excluidoEm === null)
      .map((a) => ({ id: a.id, nome: a.nome, icone: a.icone, ordem: a.ordem, especialistas: a.especialistas.map((u) => this.d.f2.pessoa(u)) }));
  }
  async salvarAssunto(ctx: ContextoTransacao, id: Id | null, { especialistas_ids, ...dados }: SalvarAssuntoConhecimentoEntrada) {
    if (this.d.assuntos.some((a) => a.empresaId === ctx.empresaId && a.nome === dados.nome && a.id !== id)) return null;
    if (id === null) {
      const novo = this.d.f2.id();
      this.d.assuntos.push({ empresaId: ctx.empresaId, id: novo, excluidoEm: null, ...dados, especialistas: especialistas_ids });
      return novo;
    }
    Object.assign(exigir(this.d.assuntos.find((a) => a.id === id)), dados, { especialistas: especialistas_ids });
    return id;
  }
  async excluirAssunto(_ctx: ContextoTransacao, id: Id, quando: Date) {
    exigir(this.d.assuntos.find((a) => a.id === id)).excluidoEm = quando;
  }

  private item(itemId: Id): ItemMemoria {
    return exigir(this.d.itens.find((i) => i.itemId === itemId));
  }
  async criar(ctx: ContextoTransacao, conteudoId: Id, tipo: TipoItemConhecimento, dados: DadosItem & AprovacaoItem) {
    const itemId = this.d.f2.id();
    this.d.itens.push({ empresaId: ctx.empresaId, itemId, conteudoId, tipo, versaoAtual: 1, revisadoEm: null, criadoEm: this.d.f2.agora(), ...dados });
    return itemId;
  }
  async atualizar(_ctx: ContextoTransacao, itemId: Id, dados: DadosItem & AprovacaoItem) {
    Object.assign(this.item(itemId), dados);
  }
  async definirAprovacao(_ctx: ContextoTransacao, itemId: Id, dados: AprovacaoItem) {
    Object.assign(this.item(itemId), dados);
  }
  async revisar(_ctx: ContextoTransacao, itemId: Id, venceEm: string | null, quando: Date) {
    Object.assign(this.item(itemId), { venceEm, revisadoEm: quando });
  }
  async buscar(ctx: ContextoTransacao, conteudoId: Id) {
    return this.registro(ctx, conteudoId);
  }
  private respostasDe(itemId: Id) {
    return this.d.respostas.filter((r) => r.itemId === itemId && r.excluidaEm === null);
  }
  private registro(ctx: ContextoTransacao, conteudoId: Id): ItemRegistro | null {
    const c = this.d.f2.conteudo(ctx, conteudoId, TipoConteudo.ITEM_CONHECIMENTO);
    const i = this.d.itens.find((x) => x.conteudoId === conteudoId);
    if (!c || !i) return null;
    const assunto = this.d.assuntos.find((a) => a.id === i.assuntoId);
    const respostas = this.respostasDe(i.itemId);
    return {
      ...this.d.f2.resumo(c),
      itemId: i.itemId,
      tipo: i.tipo,
      pergunta: c.resumo,
      corpoHtml: c.corpoHtml,
      assunto: assunto ? { id: assunto.id, nome: assunto.nome } : null,
      area: this.d.area(i.areaId),
      palavrasRelacionadas: i.palavrasRelacionadas,
      anexo: this.d.arquivo(i.anexoId),
      url: i.url,
      venceEm: i.venceEm,
      revisadoEm: i.revisadoEm,
      versaoAtual: i.versaoAtual,
      statusAprovacao: i.statusAprovacao,
      aprovadoPor: i.aprovadoPorId === null ? null : this.d.f2.pessoa(i.aprovadoPorId),
      motivoDevolucao: i.motivoDevolucao,
      arquivadoEm: c.arquivadoEm,
      criadoEm: i.criadoEm,
      totalRespostas: respostas.length,
      possuiMelhorResposta: respostas.some((r) => r.melhor),
      totalVisualizacoes: this.d.f2.w05.w04.visualizacoes.filter((v) => v.conteudoId === conteudoId).length,
    };
  }

  /** Mesmos critérios de `condicoesLista`. */
  async listar(ctx: ContextoTransacao, f: FiltroConhecimento) {
    const itens = this.d.itens
      .filter((i) => i.empresaId === ctx.empresaId)
      .flatMap((i) => {
        const c = this.d.f2.conteudo(ctx, i.conteudoId, TipoConteudo.ITEM_CONHECIMENTO);
        const r = this.registro(ctx, i.conteudoId);
        if (!c || !r || (c.arquivadoEm !== null) !== f.arquivados) return [];
        const meu = c.autorId === f.usuarioId;
        if (f.arquivados && f.leitor && !meu) return [];
        if (f.lista === ListaConhecimento.MEUS) {
          if (!meu) return [];
        } else if (f.lista === ListaConhecimento.EM_APROVACAO) {
          if (i.statusAprovacao !== StatusAprovacaoConhecimento.EM_APROVACAO) return [];
        } else {
          if (c.status !== StatusPublicacao.PUBLICADO || c.publicadoEm === null || c.publicadoEm > f.agora) return [];
          if (!meu && !this.d.f2.lido({ ...c, arquivadoEm: null }, f.leitor, f.agora)) return [];
        }
        const respostas = this.respostasDe(i.itemId);
        const pergunta = i.tipo === TipoItemConhecimento.PERGUNTA;
        if (f.lista === ListaConhecimento.MINHAS_PERGUNTAS && !(pergunta && meu)) return [];
        if (f.lista === ListaConhecimento.PERGUNTAS_QUE_RESPONDI && !respostas.some((x) => x.autor.id === f.usuarioId)) return [];
        if (f.lista === ListaConhecimento.NAO_RESPONDIDAS && !(pergunta && respostas.length === 0)) return [];
        if (f.lista === ListaConhecimento.COMPARTILHADOS_COMIGO && !this.d.compartilhados.get(i.itemId)?.includes(f.usuarioId)) return [];
        if (f.tipo && i.tipo !== f.tipo) return [];
        if (f.assunto_id !== undefined && i.assuntoId !== f.assunto_id) return [];
        if (f.area_id !== undefined && i.areaId !== f.area_id) return [];
        if (f.busca && !contem(`${c.titulo} ${c.resumo ?? ''} ${i.palavrasRelacionadas.join(' ')}`, f.busca)) return [];
        return [r];
      });
    const ordem = {
      [OrdemConhecimento.RECENTES]: (a: ItemRegistro, b: ItemRegistro) => b.id - a.id,
      [OrdemConhecimento.MAIS_ACESSADOS]: (a: ItemRegistro, b: ItemRegistro) => b.totalVisualizacoes - a.totalVisualizacoes || b.id - a.id,
      [OrdemConhecimento.TITULO]: (a: ItemRegistro, b: ItemRegistro) => a.titulo.localeCompare(b.titulo),
    }[f.ordem];
    return paginar(itens.sort(ordem), f);
  }

  private publicados(ctx: ContextoTransacao, l: LeitorConhecimento): ItemRegistro[] {
    return this.d.itens.flatMap((i) => {
      const c = this.d.f2.conteudo(ctx, i.conteudoId, TipoConteudo.ITEM_CONHECIMENTO);
      const r = this.registro(ctx, i.conteudoId);
      return c && r && c.status === StatusPublicacao.PUBLICADO && c.arquivadoEm === null && this.d.f2.lido(c, l.leitor, l.agora) ? [r] : [];
    });
  }
  async sugerir(ctx: ContextoTransacao, l: LeitorConhecimento, termo: string, limite: number) {
    const procuradas = palavras(termo);
    return this.publicados(ctx, l)
      .filter((i) => palavras(`${i.titulo} ${i.pergunta ?? ''}`).some((p) => procuradas.includes(p)))
      .slice(0, limite);
  }
  async assuntosPopulares(ctx: ContextoTransacao, l: LeitorConhecimento, limite: number) {
    const itens = this.publicados(ctx, l);
    return this.d.assuntos
      .map((a) => ({ id: a.id, nome: a.nome, icone: a.icone, total: itens.filter((i) => i.assunto?.id === a.id).length }))
      .filter((a) => a.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, limite);
  }
  async totaisPorTipo(ctx: ContextoTransacao, l: LeitorConhecimento) {
    const itens = this.publicados(ctx, l);
    return Object.values(TipoItemConhecimento).flatMap((tipo) => {
      const total = itens.filter((i) => i.tipo === tipo).length;
      return total > 0 ? [{ tipo, total }] : [];
    });
  }
  async vencimentos(ctx: ContextoTransacao, ate: string, autorId?: Id) {
    return this.d.itens.flatMap((i) => {
      const c = this.d.f2.conteudo(ctx, i.conteudoId, TipoConteudo.ITEM_CONHECIMENTO);
      if (!c || i.venceEm === null || i.venceEm > ate || c.status !== StatusPublicacao.PUBLICADO || c.arquivadoEm !== null) return [];
      return autorId === undefined || c.autorId === autorId ? [{ id: c.id, titulo: c.titulo, autorId: c.autorId, venceEm: i.venceEm }] : [];
    });
  }
  async devolvidos(ctx: ContextoTransacao, autorId: Id) {
    return this.d.itens.flatMap((i) => {
      const c = this.d.f2.conteudo(ctx, i.conteudoId, TipoConteudo.ITEM_CONHECIMENTO);
      return c && c.autorId === autorId && c.arquivadoEm === null && i.statusAprovacao === StatusAprovacaoConhecimento.DEVOLVIDO ? [{ id: c.id, titulo: c.titulo }] : [];
    });
  }

  async topicos(_ctx: ContextoTransacao, itemId: Id) {
    return this.d.topicos.get(itemId) ?? [];
  }
  async gravarTopicos(_ctx: ContextoTransacao, itemId: Id, topicos: readonly DadosTopico[]) {
    this.d.topicos.set(
      itemId,
      topicos.map((t) => ({ id: this.d.f2.id(), titulo: t.titulo, corpoHtml: t.corpoHtml, arquivos: t.arquivosIds.map((a) => exigir(this.d.arquivo(a))) })),
    );
  }
  async arquivosVinculados(ctx: ContextoTransacao, conteudoId: Id) {
    const capa = this.d.f2.conteudo(ctx, conteudoId, TipoConteudo.ITEM_CONHECIMENTO)?.imagemChave;
    return this.d.f2.w05.w04.anexos
      .filter((a) => a.recurso_tipo === TipoConteudo.ITEM_CONHECIMENTO && a.recurso_id === conteudoId && a.excluidoEm === null && a.chave !== capa)
      .map((a) => exigir(this.d.arquivo(a.id)));
  }
  async compartilhados(_ctx: ContextoTransacao, itemId: Id) {
    return (this.d.compartilhados.get(itemId) ?? []).map((u) => this.d.f2.pessoa(u));
  }
  async gravarCompartilhados(_ctx: ContextoTransacao, itemId: Id, usuariosIds: readonly Id[]) {
    this.d.compartilhados.set(itemId, [...usuariosIds]);
  }

  async criarVersao(_ctx: ContextoTransacao, itemId: Id, numero: number, { autorId, anexoId, ...dados }: DadosVersao) {
    if (this.d.versoes.some((v) => v.itemId === itemId && v.numero === numero)) throw new Error('versão repetida');
    this.d.versoes.push({ itemId, numero, ...dados, autor: this.d.f2.pessoa(autorId), anexo: this.d.arquivo(anexoId), criadoEm: this.d.f2.agora() });
    this.item(itemId).versaoAtual = numero;
  }
  async versao(_ctx: ContextoTransacao, itemId: Id, numero: number) {
    return this.d.versoes.find((v) => v.itemId === itemId && v.numero === numero) ?? null;
  }
  async versoes(_ctx: ContextoTransacao, itemId: Id, p: PaginacaoEntrada) {
    return paginar(this.d.versoes.filter((v) => v.itemId === itemId).sort((a, b) => b.numero - a.numero), p);
  }

  async respostas(_ctx: ContextoTransacao, itemId: Id, p: PaginacaoEntrada) {
    return paginar(this.respostasDe(itemId).sort((a, b) => Number(b.melhor) - Number(a.melhor) || a.id - b.id), p);
  }
  async resposta(_ctx: ContextoTransacao, itemId: Id, id: Id) {
    const r = this.respostasDe(itemId).find((x) => x.id === id);
    return r ? { ...r } : null;
  }
  async melhorResposta(_ctx: ContextoTransacao, itemId: Id) {
    return this.respostasDe(itemId).find((r) => r.melhor) ?? null;
  }
  async responder(_ctx: ContextoTransacao, itemId: Id, autorId: Id, corpoHtml: string) {
    const id = this.d.f2.id();
    this.d.respostas.push({ id, itemId, autor: this.d.f2.pessoa(autorId), corpoHtml, melhor: false, criadoEm: this.d.f2.agora(), excluidaEm: null });
    return id;
  }
  async definirMelhor(_ctx: ContextoTransacao, id: Id, quando: Date | null) {
    exigir(this.d.respostas.find((r) => r.id === id)).melhor = quando !== null;
  }
  async excluirResposta(_ctx: ContextoTransacao, id: Id, quando: Date) {
    exigir(this.d.respostas.find((r) => r.id === id)).excluidaEm = quando;
  }

  async pontuar(ctx: ContextoTransacao, p: NovaPontuacao) {
    const repetido = this.d.pontos.some((x) => x.motivo === p.motivo && (p.respostaId === null ? x.itemId === p.itemId : x.respostaId === p.respostaId));
    if (!repetido) this.d.pontos.push({ empresaId: ctx.empresaId, ...p });
  }
  async estornar(_ctx: ContextoTransacao, respostaId: Id, motivos: readonly MotivoPontuacaoConhecimento[]) {
    for (let i = this.d.pontos.length - 1; i >= 0; i--) {
      const p = this.d.pontos[i];
      if (p && p.respostaId === respostaId && motivos.includes(p.motivo)) this.d.pontos.splice(i, 1);
    }
  }
  async pontosDe(ctx: ContextoTransacao, usuarioId: Id) {
    return this.d.pontos.filter((p) => p.empresaId === ctx.empresaId && p.usuarioId === usuarioId).reduce((s, p) => s + p.pontos, 0);
  }
  async ranking(ctx: ContextoTransacao, p: PaginacaoEntrada) {
    const usuarios = [...new Set(this.d.pontos.filter((x) => x.empresaId === ctx.empresaId).map((x) => x.usuarioId))];
    const linhas = await Promise.all(usuarios.map(async (u) => ({ usuario: this.d.f2.pessoa(u), pontos: await this.pontosDe(ctx, u) })));
    return paginar(linhas.sort((a, b) => b.pontos - a.pontos), p);
  }
  async registrarSemSolucao(ctx: ContextoTransacao, dados: { usuarioId: Id; termo: string; totalSugestoes: number; itemId: Id }) {
    this.d.semSolucao.push({ empresaId: ctx.empresaId, ...dados });
  }
}

// ---------------------------------------------------------------------------- capacitação

const ENCERRADAS: readonly SituacaoMatricula[] = [SituacaoMatricula.CONCLUIDO, SituacaoMatricula.CANCELADO];

export class RepositorioCapacitacaoMemoria implements RepositorioCursos, RepositorioMatriculas, RepositorioTrilhas {
  constructor(private readonly d: DadosConhecimento) {}

  private curso(cursoId: Id): CursoMemoria {
    return exigir(this.d.cursos.find((k) => k.cursoId === cursoId));
  }
  private registro(ctx: ContextoTransacao, k: CursoMemoria): CursoRegistro | null {
    const c = this.d.f2.conteudo(ctx, k.conteudoId, TipoConteudo.CURSO);
    if (!c) return null;
    const { empresaId: _e, conteudoId: _c, convidados: _v, grade: _g, regras: _r, areaId, instrutorId, ...dados } = k;
    return {
      ...this.d.f2.resumo(c),
      ...dados,
      area: exigir(this.d.area(areaId)),
      instrutor: instrutorId === null ? null : this.d.f2.pessoa(instrutorId),
      publicado: c.status === StatusPublicacao.PUBLICADO,
    };
  }
  private visivel(ctx: ContextoTransacao, k: CursoMemoria, l: LeitorCursos): boolean {
    const c = this.d.f2.conteudo(ctx, k.conteudoId, TipoConteudo.CURSO);
    if (!c) return false;
    const convidado = k.visibilidade === VisibilidadeCurso.CONVIDADOS && k.convidados.includes(l.usuarioId);
    return this.d.f2.lido(c, l.leitor, l.agora) || (convidado && c.status === StatusPublicacao.PUBLICADO && c.arquivadoEm === null);
  }
  private noAr(ctx: ContextoTransacao, k: CursoMemoria): boolean {
    const c = this.d.f2.conteudo(ctx, k.conteudoId, TipoConteudo.CURSO);
    return c !== null && c.status === StatusPublicacao.PUBLICADO && c.arquivadoEm === null;
  }

  async criar(ctx: ContextoTransacao, conteudoId: Id, formato: FormatoCurso, dados: DadosCurso) {
    const cursoId = this.d.f2.id();
    this.d.cursos.push({ empresaId: ctx.empresaId, cursoId, conteudoId, formato, convidados: [], grade: [], regras: [], ...dados });
    return cursoId;
  }
  async atualizar(_ctx: ContextoTransacao, cursoId: Id, dados: DadosCurso) {
    Object.assign(this.curso(cursoId), dados);
  }
  async buscar(ctx: ContextoTransacao, conteudoId: Id) {
    const k = this.d.cursos.find((x) => x.conteudoId === conteudoId);
    return k ? this.registro(ctx, k) : null;
  }
  async listar(ctx: ContextoTransacao, f: FiltroCursos) {
    const itens = this.d.cursos
      .filter((k) => this.visivel(ctx, k, f))
      .filter((k) => {
        if (f.grupo === undefined) return true;
        if (f.grupo === GrupoCurso.RAPIDOS) return k.formato === 'RAPIDO';
        const m = this.d.matriculas.find((x) => x.cursoId === k.cursoId && x.usuarioId === f.usuarioId);
        if (!m) return false;
        if (f.grupo === GrupoCurso.OBRIGATORIOS) return m.obrigatoria;
        const situacao = { PENDENTES: SituacaoMatricula.INSCRITO, INICIADOS: SituacaoMatricula.EM_ANDAMENTO, CONCLUIDOS: SituacaoMatricula.CONCLUIDO }[f.grupo];
        return m.situacao === situacao;
      })
      .filter((k) => (f.area_id === undefined || k.areaId === f.area_id) && (f.formato === undefined || k.formato === f.formato))
      .flatMap((k) => this.registro(ctx, k) ?? [])
      .filter((k) => f.busca === undefined || contem(k.titulo, f.busca));
    return paginar(itens.sort((a, b) => b.inicioEm.getTime() - a.inicioEm.getTime() || b.id - a.id), f);
  }
  async visiveis(ctx: ContextoTransacao, leitor: LeitorCursos, ids: readonly Id[]) {
    return this.d.cursos.filter((k) => ids.includes(k.conteudoId) && this.visivel(ctx, k, leitor)).map((k) => k.conteudoId);
  }
  async convidados(_ctx: ContextoTransacao, cursoId: Id) {
    return this.curso(cursoId).convidados.map((u) => this.d.f2.pessoa(u));
  }
  async gravarConvidados(_ctx: ContextoTransacao, cursoId: Id, usuariosIds: readonly Id[]) {
    this.curso(cursoId).convidados = [...usuariosIds];
  }

  async grade(_ctx: ContextoTransacao, cursoId: Id) {
    return this.curso(cursoId).grade;
  }
  async gravarGrade(_ctx: ContextoTransacao, cursoId: Id, modulos: readonly DadosModuloCurso[]) {
    this.curso(cursoId).grade = modulos.map((m) => ({
      id: m.id ?? this.d.f2.id(),
      titulo: m.titulo,
      descricao: m.descricao,
      aulas: m.aulas.map(({ id, anexoId, ...a }) => ({ ...a, id: id ?? this.d.f2.id(), arquivo: this.d.arquivo(anexoId) })),
    }));
  }
  async aulasComProgresso(_ctx: ContextoTransacao, cursoId: Id) {
    const aulas = this.curso(cursoId).grade.flatMap((m) => m.aulas.map((a) => a.id));
    return aulas.filter((id) => this.d.progressos.some((p) => p.aulaId === id));
  }

  async avaliacao(_ctx: ContextoTransacao, cursoId: Id) {
    const a = this.d.avaliacoes.find((x) => x.cursoId === cursoId);
    if (!a) return null;
    const { cursoId: _c, ...registro } = a;
    return { ...registro, totalTentativas: this.d.tentativas.filter((t) => t.avaliacaoId === a.id).length };
  }
  async gravarAvaliacao(_ctx: ContextoTransacao, cursoId: Id, cabecalho: CabecalhoAvaliacao, questoes: readonly DadosQuestao[] | null) {
    let a = this.d.avaliacoes.find((x) => x.cursoId === cursoId);
    if (!a) {
      a = { id: this.d.f2.id(), cursoId, ...cabecalho, questoes: [] };
      this.d.avaliacoes.push(a);
    }
    Object.assign(a, cabecalho);
    if (questoes) a.questoes = questoes.map((q) => ({ ...q, id: this.d.f2.id(), opcoes: q.opcoes.map((o) => ({ ...o, id: this.d.f2.id() })) }));
  }
  async excluirAvaliacao(_ctx: ContextoTransacao, cursoId: Id) {
    const i = this.d.avaliacoes.findIndex((a) => a.cursoId === cursoId);
    if (i >= 0) this.d.avaliacoes.splice(i, 1);
  }

  async obrigatoriedades(_ctx: ContextoTransacao, cursoId: Id) {
    const alvo = (id: Id | null, nome: string) => (id === null ? null : { id, nome: `${nome} ${id}` });
    return this.curso(cursoId).regras.map((r) => ({ cargo: alvo(r.cargoId, 'Cargo'), departamento: alvo(r.departamentoId, 'Departamento'), prazoDias: r.prazoDias }));
  }
  async gravarObrigatoriedades(_ctx: ContextoTransacao, cursoId: Id, regras: readonly DadosObrigatoriedade[]) {
    this.curso(cursoId).regras = [...regras];
  }
  /** Existe o cargo ou departamento que alguém ocupa. */
  async alvosExistem(ctx: ContextoTransacao, cargosIds: readonly Id[], departamentosIds: readonly Id[]) {
    const pessoas = this.d.usuarios.filter((u) => u.empresaId === ctx.empresaId);
    return cargosIds.every((id) => pessoas.some((u) => u.cargo_id === id)) && departamentosIds.every((id) => pessoas.some((u) => u.departamento_id === id));
  }
  async cursosObrigatorios(ctx: ContextoTransacao) {
    return this.d.cursos.filter((k) => k.regras.length > 0 && this.noAr(ctx, k)).map((k) => k.conteudoId);
  }

  async matricula(_ctx: ContextoTransacao, cursoId: Id, usuarioId: Id): Promise<MatriculaRegistro | null> {
    const m = this.d.matriculas.find((x) => x.cursoId === cursoId && x.usuarioId === usuarioId);
    return m ? { ...m } : null;
  }
  matriculaParaAlterar(ctx: ContextoTransacao, cursoId: Id, usuarioId: Id) {
    return this.matricula(ctx, cursoId, usuarioId);
  }
  async matriculasDe(_ctx: ContextoTransacao, usuarioId: Id, cursosIds: readonly Id[]) {
    return this.d.matriculas.filter((m) => m.usuarioId === usuarioId && cursosIds.includes(m.cursoId));
  }
  async matriculasDoCurso(_ctx: ContextoTransacao, cursoId: Id) {
    return this.d.matriculas.filter((m) => m.cursoId === cursoId);
  }
  async matricular(ctx: ContextoTransacao, dados: { cursoId: Id; usuarioId: Id; obrigatoria: boolean; prazoEm: Date | null }) {
    const m = { empresaId: ctx.empresaId, id: this.d.f2.id(), situacao: SituacaoMatricula.INSCRITO, progresso: 0, iniciadoEm: null, concluidoEm: null, ...dados };
    this.d.matriculas.push(m);
    return { ...m };
  }
  async alterarMatricula(_ctx: ContextoTransacao, id: Id, { ultimoAcessoEm: _u, ...dados }: AlteracaoMatricula) {
    Object.assign(exigir(this.d.matriculas.find((m) => m.id === id)), dados);
  }

  async progresso(_ctx: ContextoTransacao, matriculaId: Id) {
    return this.d.progressos.filter((p) => p.matriculaId === matriculaId);
  }
  async registrarProgresso(_ctx: ContextoTransacao, matriculaId: Id, aulaId: Id, tempoSegundos: number, concluidaEm: Date | null) {
    const p = this.d.progressos.find((x) => x.matriculaId === matriculaId && x.aulaId === aulaId);
    if (!p) this.d.progressos.push({ matriculaId, aulaId, tempoSegundos, concluidaEm });
    else Object.assign(p, { tempoSegundos: p.tempoSegundos + tempoSegundos, concluidaEm: p.concluidaEm ?? concluidaEm });
  }

  async tentativas(_ctx: ContextoTransacao, matriculaId: Id) {
    return this.d.tentativas.filter((t) => t.matriculaId === matriculaId).map(({ numero, nota, aprovado }) => ({ numero, nota, aprovado }));
  }
  async registrarTentativa(_ctx: ContextoTransacao, matriculaId: Id, avaliacaoId: Id, dados: TentativaRegistro & { respostas: RespostasAvaliacao; finalizadaEm: Date }) {
    this.d.tentativas.push({ matriculaId, avaliacaoId, ...dados });
  }

  async emitirCertificado(ctx: ContextoTransacao, dados: { matriculaId: Id; usuarioId: Id; codigo: string; snapshot: CursoSnapshot; emitidoEm: Date }) {
    const id = this.d.f2.id();
    this.d.certificados.push({ empresaId: ctx.empresaId, id, ...structuredClone(dados) });
    return id;
  }
  async certificadoDaMatricula(_ctx: ContextoTransacao, matriculaId: Id) {
    return this.d.certificados.find((c) => c.matriculaId === matriculaId)?.id ?? null;
  }
  private certificadosOnde(ctx: ContextoTransacao, filtro: (c: Omit<CertificadoRegistro, 'titular'>) => boolean): CertificadoRegistro[] {
    return this.d.certificados.filter((c) => c.empresaId === ctx.empresaId && filtro(c)).map(({ empresaId: _e, matriculaId: _m, ...c }) => ({ ...c, titular: this.d.f2.pessoa(c.usuarioId).nome }));
  }
  async certificado(ctx: ContextoTransacao, id: Id) {
    return this.certificadosOnde(ctx, (c) => c.id === id)[0] ?? null;
  }
  async certificadoPorCodigo(ctx: ContextoTransacao, codigo: string) {
    return this.certificadosOnde(ctx, (c) => c.codigo === codigo)[0] ?? null;
  }
  async certificadosDe(ctx: ContextoTransacao, usuarioId: Id) {
    return this.certificadosOnde(ctx, (c) => c.usuarioId === usuarioId);
  }

  private subordinado(id: Id, gestorId: Id): boolean {
    let superior = this.d.usuarios.find((u) => u.id === id)?.superior_id ?? null;
    for (let i = 0; superior !== null && i < 50; i++) {
      if (superior === gestorId) return true;
      const atual: Id = superior;
      superior = this.d.usuarios.find((u) => u.id === atual)?.superior_id ?? null;
    }
    return false;
  }
  async equipe(ctx: ContextoTransacao, f: FiltroEquipe) {
    const linhas = this.d.matriculas.flatMap((m) => {
      const u = this.d.usuarios.find((x) => x.id === m.usuarioId && x.situacao === SituacaoUsuario.ATIVO);
      const c = this.d.f2.conteudo(ctx, this.curso(m.cursoId).conteudoId, TipoConteudo.CURSO);
      if (!u || !c) return [];
      if (f.gestorId !== null && (u.id === f.gestorId || !this.subordinado(u.id, f.gestorId))) return [];
      if ((f.curso_id !== undefined && c.id !== f.curso_id) || (f.usuario_id !== undefined && u.id !== f.usuario_id) || (f.situacao && m.situacao !== f.situacao)) return [];
      if (f.vencidos && (m.prazoEm === null || m.prazoEm >= f.agora || ENCERRADAS.includes(m.situacao))) return [];
      return [{ matricula: m, usuario: { id: u.id, nome: u.nome }, curso: { id: c.id, nome: c.titulo } }];
    });
    return paginar(linhas.sort((a, b) => a.usuario.nome.localeCompare(b.usuario.nome)), f);
  }
  async obrigatoriosEmAberto(ctx: ContextoTransacao, f: { usuarioId?: Id; ate?: Date }) {
    return this.d.matriculas.flatMap((m) => {
      const k = this.curso(m.cursoId);
      const u = this.d.usuarios.find((x) => x.id === m.usuarioId && x.situacao === SituacaoUsuario.ATIVO);
      const c = this.d.f2.conteudo(ctx, k.conteudoId, TipoConteudo.CURSO);
      if (!u || !c || !this.noAr(ctx, k) || !m.obrigatoria || m.prazoEm === null || ENCERRADAS.includes(m.situacao)) return [];
      if ((f.usuarioId !== undefined && u.id !== f.usuarioId) || (f.ate && m.prazoEm > f.ate)) return [];
      return [{ curso: { id: c.id, nome: c.titulo }, usuario: { id: u.id, nome: u.nome }, superiorId: u.superior_id, prazoEm: m.prazoEm }];
    });
  }

  private lerTrilha(ctx: ContextoTransacao, t: DoTenant<DadosTrilha & { id: Id }>): TrilhaRegistro {
    return {
      id: t.id,
      titulo: t.titulo,
      descricao: t.descricao,
      area: this.d.area(t.areaId),
      sequencial: t.sequencial,
      ativa: t.ativa,
      cursos: t.cursosIds.flatMap((cursoId) => {
        const c = this.d.f2.conteudo(ctx, this.curso(cursoId).conteudoId, TipoConteudo.CURSO);
        return c ? [{ id: c.id, cursoId, nome: c.titulo }] : [];
      }),
    };
  }
  private trilhasVivas(ctx: ContextoTransacao) {
    return this.d.trilhas.filter((t) => t.empresaId === ctx.empresaId && t.excluidaEm === null);
  }
  async trilhas(ctx: ContextoTransacao, somenteAtivas: boolean) {
    return this.trilhasVivas(ctx).filter((t) => t.ativa || !somenteAtivas).map((t) => this.lerTrilha(ctx, t));
  }
  async trilha(ctx: ContextoTransacao, id: Id) {
    const t = this.trilhasVivas(ctx).find((x) => x.id === id);
    return t ? this.lerTrilha(ctx, t) : null;
  }
  async trilhasSequenciaisDo(ctx: ContextoTransacao, cursoId: Id) {
    return this.trilhasVivas(ctx).filter((t) => t.ativa && t.sequencial && t.cursosIds.includes(cursoId)).map((t) => this.lerTrilha(ctx, t));
  }
  async criarTrilha(ctx: ContextoTransacao, _criadoPorId: Id, dados: DadosTrilha) {
    const id = this.d.f2.id();
    this.d.trilhas.push({ empresaId: ctx.empresaId, id, excluidaEm: null, ...dados });
    return id;
  }
  async atualizarTrilha(_ctx: ContextoTransacao, id: Id, dados: DadosTrilha) {
    Object.assign(exigir(this.d.trilhas.find((t) => t.id === id)), dados);
  }
  async excluirTrilha(_ctx: ContextoTransacao, id: Id, quando: Date) {
    exigir(this.d.trilhas.find((t) => t.id === id)).excluidaEm = quando;
  }
}
