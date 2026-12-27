import {
  calcularPaginacaoMeta,
  OrigemPublicacaoAutomatica,
  StatusExecucaoAutomacao,
  StatusPublicacaoPrevista,
  TipoAutomacaoPublicacao,
  VARIAVEIS_POR_TIPO,
  type AdiarPrevistaEntrada,
  type AdotarCampanhasEntrada,
  type AtivacaoEntrada,
  type AutomacaoDto,
  type CampanhaCalendarioDto,
  type CampanhaProntaDto,
  type ExecucaoAutomacaoDto,
  type Id,
  type ListarExecucoesQuery,
  type ListarPrevistasQuery,
  type PaginacaoEntrada,
  type PreviaAutomacaoDto,
  type PreviaAutomacaoEntrada,
  type PublicacaoPrevistaDto,
  type SalvarAutomacaoEntrada,
  type SalvarCampanhaCalendarioEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { DiretorioPessoas, PessoaAtiva } from '../../compartilhado/pessoas/diretorio.js';
import type { ContextoTransacao, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import type { PublicadorLinhaDoTempo } from '../aniversariantes/ports.js';
import { CAMPANHAS_PRONTAS } from './catalogo.js';
import type { AnexadorFoto, AutomacaoRegistro, CampanhaRegistro, DadosAutomacao, DadosCampanha, MudancaCargo, NovaPrevista, PrevistaRegistro, RepositorioCampanhas } from './ports.js';
import { aplicarModelo, classificarMudanca, diaTempoCasa, exigePessoa, momentoLocal, ocorrenciaNoAno, type DadosModelo } from './regras.js';

const HORIZONTE_DIAS = 30;
/** Mudanças de função costumam ser registradas alguns dias depois; mais que isso já não é notícia. */
const TOLERANCIA_DIAS = 3;
const LOTE = 100;
const MAXIMO_ADIAMENTO_MS = 366 * DIA_MS;
const ABERTAS: readonly StatusPublicacaoPrevista[] = [StatusPublicacaoPrevista.PREVISTA, StatusPublicacaoPrevista.ADIADA];
const ORIGEM: Partial<Record<TipoAutomacaoPublicacao, OrigemPublicacaoAutomatica>> = {
  BOAS_VINDAS: OrigemPublicacaoAutomatica.NOVO_COLABORADOR,
  TEMPO_CASA: OrigemPublicacaoAutomatica.TEMPO_CASA,
};

export interface DependenciasServicoCampanhas {
  uow: UnidadeTrabalho;
  repo: RepositorioCampanhas;
  pessoas: DiretorioPessoas;
  linhaDoTempo: Pick<PublicadorLinhaDoTempo, 'publicarAutomatica'>;
  fotos: AnexadorFoto;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** O que uma prevista vai publicar, ou por que não vai. `devidaEm` é a data correta segundo os dados atuais. */
interface Avaliacao {
  dados: DadosModelo;
  devidaEm: Date | null;
  impedimento: string | null;
}

const automacaoDto = (a: AutomacaoRegistro): AutomacaoDto => ({
  id: a.id,
  tipo: a.tipo,
  nome: a.nome,
  ativa: a.ativa,
  regra: a.regra,
  horario_minutos: a.horarioMinutos,
  marcos_anos: [...a.marcosAnos],
  modelo_titulo: a.modeloTitulo,
  modelo_html: a.modeloHtml,
  variaveis: [...VARIAVEIS_POR_TIPO[a.tipo]],
});

const campanhaDto = (c: CampanhaRegistro): CampanhaCalendarioDto => ({
  id: c.id,
  nome: c.nome,
  descricao: c.descricao,
  cor: c.cor,
  dia_inicio: c.diaInicio,
  mes_inicio: c.mesInicio,
  dia_fim: c.diaFim,
  mes_fim: c.mesFim,
  automacao_id: c.automacaoId,
  modelo_titulo: c.modeloTitulo,
  modelo_html: c.modeloHtml,
  ativa: c.ativa,
});

const previstaDto = (p: PrevistaRegistro): PublicacaoPrevistaDto => ({
  id: p.id,
  automacao: p.automacao,
  tipo: p.tipo,
  usuario: p.usuario,
  campanha: p.campanha,
  prevista_para: p.previstaPara.toISOString(),
  status: p.status,
});

/** Campanhas automáticas (RF-CPA-01..07, RN-CPA-01/02). */
export class ServicoCampanhas {
  constructor(private readonly d: DependenciasServicoCampanhas) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: Id, depois?: Record<string, string | number | boolean | null>): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, ...(depois ? { antesDepois: { depois } } : {}), ...meta });
  }

  private async exigirAutomacao(ctx: ContextoTransacao, id: Id): Promise<AutomacaoRegistro> {
    const a = await this.d.repo.automacao(ctx, id);
    if (!a) throw new ErroNaoEncontrado('Automação não encontrada.');
    return a;
  }

  private async exigirCampanha(ctx: ContextoTransacao, id: Id): Promise<CampanhaRegistro> {
    const c = await this.d.repo.campanha(ctx, id);
    if (!c) throw new ErroNaoEncontrado('Campanha não encontrada.');
    return c;
  }

  // ---------------------------------------------------------------- automações
  listarAutomacoes(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<AutomacaoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarAutomacoes(ctx, q);
      return { itens: itens.map(automacaoDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  obterAutomacao(ator: UsuarioAutenticado, id: Id): Promise<AutomacaoDto> {
    return this.executar(ator, async (ctx) => automacaoDto(await this.exigirAutomacao(ctx, id)));
  }

  private dadosAutomacao(e: SalvarAutomacaoEntrada): DadosAutomacao {
    const modeloHtml = sanitizarHtml(e.modelo_html);
    if (modeloHtml.trim() === '') throw new ErroValidacao('O modelo ficou vazio depois da limpeza do HTML.');
    return {
      tipo: e.tipo,
      nome: e.nome,
      regra: e.regra,
      horarioMinutos: e.horario_minutos,
      marcosAnos: [...new Set(e.marcos_anos)].sort((a, b) => a - b),
      modeloTitulo: e.modelo_titulo,
      modeloHtml,
    };
  }

  /** Nasce desativada: a ativação é um passo próprio, depois da prévia (RF-CPA-06/07). */
  criarAutomacao(ator: UsuarioAutenticado, e: SalvarAutomacaoEntrada, meta: MetadadosRequisicao): Promise<AutomacaoDto> {
    return this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarAutomacao(ctx, this.dadosAutomacao(e));
      await this.auditar(ctx, meta, 'AUTOMACAO_CRIADA', 'automacoes_publicacao', id, { nome: e.nome, tipo: e.tipo });
      return automacaoDto(await this.exigirAutomacao(ctx, id));
    });
  }

  atualizarAutomacao(ator: UsuarioAutenticado, id: Id, e: SalvarAutomacaoEntrada, meta: MetadadosRequisicao): Promise<AutomacaoDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigirAutomacao(ctx, id);
      if (atual.tipo !== e.tipo) throw new ErroValidacao('O tipo da automação não pode ser alterado.');
      await this.d.repo.atualizarAutomacao(ctx, id, this.dadosAutomacao(e));
      await this.auditar(ctx, meta, 'AUTOMACAO_ATUALIZADA', 'automacoes_publicacao', id, { nome: e.nome, horario_minutos: e.horario_minutos });
      const nova = await this.exigirAutomacao(ctx, id);
      if (nova.ativa) await this.preverAutomacoes(ctx, [nova], this.d.relogio.agora());
      return automacaoDto(nova);
    });
  }

  ativarAutomacao(ator: UsuarioAutenticado, id: Id, e: AtivacaoEntrada, meta: MetadadosRequisicao): Promise<AutomacaoDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutomacao(ctx, id);
      await this.d.repo.ativarAutomacao(ctx, id, e.ativa);
      await this.auditar(ctx, meta, e.ativa ? 'AUTOMACAO_ATIVADA' : 'AUTOMACAO_DESATIVADA', 'automacoes_publicacao', id);
      const nova = await this.exigirAutomacao(ctx, id);
      // As previstas aparecem na hora, para dar tempo de revisar e adiar.
      if (nova.ativa) await this.preverAutomacoes(ctx, [nova], this.d.relogio.agora());
      return automacaoDto(nova);
    });
  }

  excluirAutomacao(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutomacao(ctx, id);
      await this.d.repo.excluirAutomacao(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'AUTOMACAO_EXCLUIDA', 'automacoes_publicacao', id);
    });
  }

  /** RF-CPA-07: mostra o texto final e se a pessoa ou campanha escolhida geraria publicação. */
  previa(ator: UsuarioAutenticado, id: Id, e: PreviaAutomacaoEntrada): Promise<PreviaAutomacaoDto> {
    return this.executar(ator, async (ctx) => {
      const a = await this.exigirAutomacao(ctx, id);
      const avaliacao = await this.avaliarPrevia(ctx, a, e);
      const m = aplicarModelo(a, avaliacao.dados);
      return { titulo: m.titulo, texto: m.texto, com_foto: m.comFoto, publicaria: avaliacao.impedimento === null, motivo: avaliacao.impedimento };
    });
  }

  private async avaliarPrevia(ctx: ContextoTransacao, a: AutomacaoRegistro, e: PreviaAutomacaoEntrada): Promise<Pick<Avaliacao, 'dados' | 'impedimento'>> {
    if (!exigePessoa(a.tipo)) {
      if (e.usuario_id !== undefined) throw new ErroValidacao('Esta automação usa uma campanha, não um colaborador.');
      const campanha = e.campanha_id === undefined ? (await this.d.repo.campanhas(ctx)).find((c) => c.automacaoId === a.id) : await this.exigirCampanha(ctx, e.campanha_id);
      if (!campanha) return { dados: {}, impedimento: 'Nenhuma campanha do calendário usa esta automação.' };
      return { dados: { campanha }, impedimento: this.impedimentoCampanha(a, campanha) };
    }
    if (e.campanha_id !== undefined) throw new ErroValidacao('Esta automação usa um colaborador, não uma campanha.');
    const [pessoa] = await this.d.pessoas.ativas(ctx, e.usuario_id === undefined ? undefined : [e.usuario_id]);
    if (!pessoa) throw new ErroNaoEncontrado('Colaborador não encontrado.');
    if (a.tipo === TipoAutomacaoPublicacao.MUDANCA_FUNCAO) {
      const mudancas = await this.d.repo.mudancasCargo(ctx, { usuarioId: pessoa.id });
      const ultima = mudancas.filter((m) => classificarMudanca(m) !== 'SEM_MUDANCA').at(-1);
      return { dados: { pessoa, anterior: ultima?.anterior ?? null }, impedimento: ultima ? this.impedimentoMudanca(ultima, pessoa) : 'O colaborador não teve mudança de função.' };
    }
    if (pessoa.admissao === null) return { dados: { pessoa }, impedimento: 'O colaborador não tem data de admissão.' };
    if (a.tipo === TipoAutomacaoPublicacao.BOAS_VINDAS) return { dados: { pessoa }, impedimento: null };
    const anos = this.proximoMarco(a, pessoa.admissao, diaLocal(this.d.relogio.agora()));
    if (anos === null) return { dados: { pessoa }, impedimento: 'O colaborador já passou de todos os marcos configurados.' };
    return { dados: { pessoa, anos }, impedimento: this.impedimentoTempoCasa(a, pessoa, anos) };
  }

  /** Menor quantidade de anos configurada cuja data ainda não passou. */
  private proximoMarco(a: AutomacaoRegistro, admissao: string, hoje: string): number | null {
    const candidatos = a.marcosAnos.length > 0 ? a.marcosAnos : Array.from({ length: 70 }, (_v, i) => i + 1);
    return candidatos.find((n) => diaTempoCasa(admissao, n) >= hoje) ?? null;
  }

  private impedimentoTempoCasa(a: AutomacaoRegistro, pessoa: PessoaAtiva, anos: number): string | null {
    if (!pessoa.exibirTempoCasa) return 'O colaborador optou por não exibir o tempo de casa.';
    return a.marcosAnos.length === 0 || a.marcosAnos.includes(anos) ? null : 'O marco de anos não está mais configurado.';
  }

  private impedimentoMudanca(m: MudancaCargo, pessoa: PessoaAtiva): string | null {
    if (m.cargo?.id !== pessoa.cargo?.id) return 'A função mudou de novo depois desta movimentação.';
    switch (classificarMudanca(m)) {
      case 'PUBLICAVEL':
        return null;
      case 'INDEFINIDA':
        return 'Os níveis dos cargos não permitem confirmar que a mudança não é um rebaixamento.';
      default:
        return 'Esta movimentação não gera publicação automática.';
    }
  }

  private impedimentoCampanha(a: AutomacaoRegistro, c: CampanhaRegistro): string | null {
    return c.ativa && c.automacaoId === a.id ? null : 'A campanha está inativa ou não usa esta automação.';
  }

  // ---------------------------------------------------------------- calendário
  listarCampanhas(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<CampanhaCalendarioDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarCampanhas(ctx, q);
      return { itens: itens.map(campanhaDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  private async exigirAutomacaoDeCalendario(ctx: ContextoTransacao, id: Id | null): Promise<void> {
    if (id === null) return;
    const a = await this.d.repo.automacao(ctx, id);
    if (a?.tipo !== TipoAutomacaoPublicacao.CALENDARIO) throw new ErroValidacao('Escolha uma automação do tipo calendário.');
  }

  private dadosCampanha(e: SalvarCampanhaCalendarioEntrada): DadosCampanha {
    return {
      nome: e.nome,
      descricao: e.descricao,
      cor: e.cor,
      diaInicio: e.dia_inicio,
      mesInicio: e.mes_inicio,
      diaFim: e.dia_fim,
      mesFim: e.mes_fim,
      automacaoId: e.automacao_id,
      modeloTitulo: e.modelo_titulo,
      modeloHtml: e.modelo_html === null ? null : sanitizarHtml(e.modelo_html),
      ativa: e.ativa,
    };
  }

  criarCampanha(ator: UsuarioAutenticado, e: SalvarCampanhaCalendarioEntrada, meta: MetadadosRequisicao): Promise<CampanhaCalendarioDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutomacaoDeCalendario(ctx, e.automacao_id);
      const id = await this.d.repo.criarCampanha(ctx, this.dadosCampanha(e));
      await this.auditar(ctx, meta, 'CAMPANHA_CRIADA', 'calendario_campanhas', id, { nome: e.nome, ativa: e.ativa });
      return campanhaDto(await this.exigirCampanha(ctx, id));
    });
  }

  atualizarCampanha(ator: UsuarioAutenticado, id: Id, e: SalvarCampanhaCalendarioEntrada, meta: MetadadosRequisicao): Promise<CampanhaCalendarioDto> {
    return this.executar(ator, async (ctx) => {
      await this.exigirCampanha(ctx, id);
      await this.exigirAutomacaoDeCalendario(ctx, e.automacao_id);
      await this.d.repo.atualizarCampanha(ctx, id, this.dadosCampanha(e));
      await this.auditar(ctx, meta, 'CAMPANHA_ATUALIZADA', 'calendario_campanhas', id, { nome: e.nome, ativa: e.ativa });
      return campanhaDto(await this.exigirCampanha(ctx, id));
    });
  }

  excluirCampanha(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.exigirCampanha(ctx, id);
      await this.d.repo.excluirCampanha(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'CAMPANHA_EXCLUIDA', 'calendario_campanhas', id);
    });
  }

  prontas(ator: UsuarioAutenticado): Promise<CampanhaProntaDto[]> {
    return this.executar(ator, async (ctx) => {
      const nomes = new Set((await this.d.repo.campanhas(ctx)).map((c) => c.nome));
      return CAMPANHAS_PRONTAS.map((c) => ({ ...c, adotada: nomes.has(c.nome) }));
    });
  }

  /** Copia as escolhidas para o calendário; as já adotadas ficam como estão. */
  adotar(ator: UsuarioAutenticado, e: AdotarCampanhasEntrada, meta: MetadadosRequisicao): Promise<CampanhaProntaDto[]> {
    return this.executar(ator, async (ctx) => {
      await this.exigirAutomacaoDeCalendario(ctx, e.automacao_id);
      const nomes = new Set((await this.d.repo.campanhas(ctx)).map((c) => c.nome));
      for (const codigo of new Set(e.codigos)) {
        const pronta = CAMPANHAS_PRONTAS.find((c) => c.codigo === codigo);
        if (!pronta) throw new ErroValidacao(`Campanha pronta desconhecida: ${codigo}`);
        if (nomes.has(pronta.nome)) continue;
        const id = await this.d.repo.criarCampanha(ctx, this.dadosCampanha({ ...pronta, automacao_id: e.automacao_id, ativa: e.automacao_id !== null }));
        nomes.add(pronta.nome);
        await this.auditar(ctx, meta, 'CAMPANHA_ADOTADA', 'calendario_campanhas', id, { codigo });
      }
      return CAMPANHAS_PRONTAS.map((c) => ({ ...c, adotada: nomes.has(c.nome) }));
    });
  }

  // ---------------------------------------------------------------- previstas e histórico
  listarPrevistas(ator: UsuarioAutenticado, q: ListarPrevistasQuery): Promise<ResultadoPaginado<PublicacaoPrevistaDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarPrevistas(ctx, q);
      return { itens: itens.map(previstaDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  private async exigirAberta(ctx: ContextoTransacao, id: Id): Promise<PrevistaRegistro> {
    const p = await this.d.repo.prevista(ctx, id);
    if (!p) throw new ErroNaoEncontrado('Publicação prevista não encontrada.');
    if (!ABERTAS.includes(p.status)) throw new ErroConflito('A publicação já saiu ou foi cancelada.');
    return p;
  }

  adiar(ator: UsuarioAutenticado, id: Id, e: AdiarPrevistaEntrada, meta: MetadadosRequisicao): Promise<PublicacaoPrevistaDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigirAberta(ctx, id);
      const agora = this.d.relogio.agora();
      const previstaPara = new Date(e.prevista_para);
      if (previstaPara <= agora || previstaPara <= atual.previstaPara) throw new ErroValidacao('Escolha uma data futura, posterior à prevista.');
      if (previstaPara.getTime() - agora.getTime() > MAXIMO_ADIAMENTO_MS) throw new ErroValidacao('O adiamento máximo é de um ano.');
      await this.d.repo.atualizarPrevista(ctx, id, { status: StatusPublicacaoPrevista.ADIADA, previstaPara, adiadaPorId: ator.usuarioId, adiadaEm: agora });
      await this.auditar(ctx, meta, 'PUBLICACAO_PREVISTA_ADIADA', 'publicacoes_previstas', id, { prevista_para: previstaPara.toISOString() });
      return previstaDto({ ...atual, status: StatusPublicacaoPrevista.ADIADA, previstaPara });
    });
  }

  cancelar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<PublicacaoPrevistaDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigirAberta(ctx, id);
      await this.d.repo.atualizarPrevista(ctx, id, { status: StatusPublicacaoPrevista.CANCELADA });
      await this.auditar(ctx, meta, 'PUBLICACAO_PREVISTA_CANCELADA', 'publicacoes_previstas', id);
      return previstaDto({ ...atual, status: StatusPublicacaoPrevista.CANCELADA });
    });
  }

  listarExecucoes(ator: UsuarioAutenticado, q: ListarExecucoesQuery): Promise<ResultadoPaginado<ExecucaoAutomacaoDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarExecucoes(ctx, q);
      return {
        itens: itens.map((x) => ({
          id: x.id,
          automacao: x.automacao,
          usuario: x.usuario,
          campanha: x.campanha,
          chave_periodo: x.chavePeriodo,
          status: x.status,
          conteudo_id: x.conteudoId,
          motivo: x.motivo,
          executada_em: x.criadoEm.toISOString(),
        })),
        paginacao: calcularPaginacaoMeta(q, total),
      };
    });
  }

  // ---------------------------------------------------------------- rotina
  /** Tipos com automação ativa: a rotina de aniversariantes deixa de publicar o cartão equivalente. */
  async tiposAtivos(ctx: ContextoTransacao): Promise<Set<TipoAutomacaoPublicacao>> {
    return new Set((await this.d.repo.automacoesAtivas(ctx)).map((a) => a.tipo));
  }

  async rotina(ctx: ContextoTransacao, agora: Date): Promise<void> {
    const automacoes = await this.d.repo.automacoesAtivas(ctx);
    if (automacoes.length === 0) return;
    await this.preverAutomacoes(ctx, automacoes, agora);
    await this.publicarDevidas(ctx, automacoes, agora);
  }

  /** Cria as previstas dos próximos 30 dias. A chave por pessoa e evento impede repetição (RN-CPA-02). */
  private async preverAutomacoes(ctx: ContextoTransacao, automacoes: readonly AutomacaoRegistro[], agora: Date): Promise<void> {
    const hoje = diaLocal(agora);
    const ate = diaLocal(new Date(agora.getTime() + HORIZONTE_DIAS * DIA_MS));
    const desde = diaLocal(new Date(agora.getTime() - TOLERANCIA_DIAS * DIA_MS));
    const pessoas = automacoes.some((a) => exigePessoa(a.tipo)) ? await this.d.pessoas.ativas(ctx) : [];
    const previstas: NovaPrevista[] = [];
    for (const a of automacoes) {
      const incluir = (alvo: { usuarioId: Id } | { campanhaId: Id }, chavePeriodo: string, dia: string): void => {
        previstas.push({ automacaoId: a.id, usuarioId: null, campanhaId: null, ...alvo, chavePeriodo, previstaPara: momentoLocal(dia, a.horarioMinutos) });
      };
      switch (a.tipo) {
        case TipoAutomacaoPublicacao.BOAS_VINDAS:
          for (const p of pessoas) if (p.admissao !== null && p.admissao >= hoje && p.admissao <= ate) incluir({ usuarioId: p.id }, 'admissao', p.admissao);
          break;
        case TipoAutomacaoPublicacao.TEMPO_CASA:
          for (const p of pessoas) {
            if (p.admissao === null || !p.exibirTempoCasa) continue;
            const anos = this.proximoMarco(a, p.admissao, hoje);
            if (anos === null) continue;
            const dia = diaTempoCasa(p.admissao, anos);
            if (dia <= ate) incluir({ usuarioId: p.id }, `anos:${anos}`, dia);
          }
          break;
        case TipoAutomacaoPublicacao.MUDANCA_FUNCAO: {
          const ativos = new Set(pessoas.map((p) => p.id));
          for (const m of await this.d.repo.mudancasCargo(ctx, { desde })) {
            const classe = classificarMudanca(m);
            // RN-CPA-01: rebaixamento nem chega a aparecer entre as previstas.
            if (m.dia <= ate && ativos.has(m.usuarioId) && (classe === 'PUBLICAVEL' || classe === 'INDEFINIDA')) incluir({ usuarioId: m.usuarioId }, `mov:${m.id}`, m.dia);
          }
          break;
        }
        case TipoAutomacaoPublicacao.CALENDARIO: {
          const ano = Number(hoje.slice(0, 4));
          for (const c of await this.d.repo.campanhas(ctx)) {
            if (!c.ativa || c.automacaoId !== a.id) continue;
            for (const n of [ano, ano + 1]) {
              const dia = ocorrenciaNoAno(n, c.mesInicio, c.diaInicio);
              if (dia >= hoje && dia <= ate) incluir({ campanhaId: c.id }, String(n), dia);
            }
          }
          break;
        }
      }
    }
    if (previstas.length > 0) await this.d.repo.sincronizarPrevistas(ctx, previstas);
  }

  /** Reavalia com os dados do momento: a pessoa pode ter saído, mudado de cargo ou de preferência. */
  private async avaliar(ctx: ContextoTransacao, a: AutomacaoRegistro, p: PrevistaRegistro): Promise<Avaliacao> {
    const recusar = (impedimento: string, dados: DadosModelo = {}): Avaliacao => ({ dados, devidaEm: null, impedimento });
    const em = (dia: string): Date => momentoLocal(dia, a.horarioMinutos);
    if (p.campanhaId !== null) {
      const campanha = await this.d.repo.campanha(ctx, p.campanhaId);
      if (!campanha) return recusar('A campanha foi excluída.');
      return { dados: { campanha }, devidaEm: em(ocorrenciaNoAno(Number(p.chavePeriodo), campanha.mesInicio, campanha.diaInicio)), impedimento: this.impedimentoCampanha(a, campanha) };
    }
    const [pessoa] = p.usuarioId === null ? [] : await this.d.pessoas.ativas(ctx, [p.usuarioId]);
    if (!pessoa) return recusar('A pessoa não está mais ativa.');
    if (a.tipo === TipoAutomacaoPublicacao.MUDANCA_FUNCAO) {
      const m = (await this.d.repo.mudancasCargo(ctx, { usuarioId: pessoa.id })).find((x) => `mov:${x.id}` === p.chavePeriodo);
      if (!m) return recusar('A movimentação não existe mais.');
      const impedimento = this.impedimentoMudanca(m, pessoa);
      return { dados: { pessoa, anterior: m.anterior ?? null }, devidaEm: impedimento === null ? em(m.dia) : null, impedimento };
    }
    if (pessoa.admissao === null) return recusar('O colaborador não tem data de admissão.');
    if (a.tipo === TipoAutomacaoPublicacao.BOAS_VINDAS) return { dados: { pessoa }, devidaEm: em(pessoa.admissao), impedimento: null };
    const anos = Number(p.chavePeriodo.split(':')[1]);
    return { dados: { pessoa, anos }, devidaEm: em(diaTempoCasa(pessoa.admissao, anos)), impedimento: this.impedimentoTempoCasa(a, pessoa, anos) };
  }

  private async publicarDevidas(ctx: ContextoTransacao, automacoes: readonly AutomacaoRegistro[], agora: Date): Promise<void> {
    const porId = new Map(automacoes.map((a) => [a.id, a]));
    for (const p of await this.d.repo.previstasDevidas(ctx, agora, LOTE)) {
      const a = porId.get(p.automacaoId);
      if (!a) continue;
      const { dados, devidaEm, impedimento } = await this.avaliar(ctx, a, p);
      // A data de origem foi corrigida para o futuro: remarca em vez de publicar no dia errado.
      if (impedimento === null && devidaEm !== null && devidaEm > agora) {
        await this.d.repo.atualizarPrevista(ctx, p.id, { previstaPara: devidaEm });
        continue;
      }
      const atrasada = agora.getTime() - p.previstaPara.getTime() > TOLERANCIA_DIAS * DIA_MS && a.tipo !== TipoAutomacaoPublicacao.MUDANCA_FUNCAO;
      const resultado = impedimento ?? (atrasada ? 'O prazo de publicação passou.' : null);
      const publicacao = resultado === null ? await this.publicar(ctx, a, p, dados, agora) : { conteudoId: null, motivo: resultado };
      const publicada = publicacao.conteudoId !== null;
      await this.d.repo.atualizarPrevista(ctx, p.id, { status: publicada ? StatusPublicacaoPrevista.PUBLICADA : StatusPublicacaoPrevista.CANCELADA });
      await this.d.repo.registrarExecucao(ctx, {
        automacaoId: a.id,
        usuarioId: p.usuarioId,
        campanhaId: p.campanhaId,
        chavePeriodo: p.chavePeriodo,
        status: publicada ? StatusExecucaoAutomacao.PUBLICADA : StatusExecucaoAutomacao.IGNORADA,
        ...publicacao,
      });
    }
  }

  private async publicar(ctx: ContextoTransacao, a: AutomacaoRegistro, p: PrevistaRegistro, dados: DadosModelo, agora: Date): Promise<{ conteudoId: Id | null; motivo: string | null }> {
    const autorId = p.usuarioId ?? (await this.d.repo.autorInstitucional(ctx));
    if (autorId === null) return { conteudoId: null, motivo: 'Não há usuário ativo da comunicação ou da administração para assinar a campanha.' };
    const m = aplicarModelo(a, dados);
    const origem = ORIGEM[a.tipo];
    const alvo = p.usuarioId === null ? `c${p.campanhaId}` : `u${p.usuarioId}`;
    const conteudoId = await this.d.linhaDoTempo.publicarAutomatica(ctx, {
      autorId,
      alvoId: null,
      texto: [m.titulo, m.texto].filter((t) => t !== '').join('\n\n'),
      mencoes: p.usuarioId === null ? [] : [p.usuarioId],
      regra: a.regra,
      publicadoEm: agora,
      ...(origem === undefined ? {} : { origemAutomatica: origem }),
      chaveAutomatica: `cpa:${a.id}:${alvo}:${p.chavePeriodo}`,
    });
    if (conteudoId === null) return { conteudoId, motivo: 'A publicação já existia.' };
    const avatar = dados.pessoa?.avatarChave ?? null;
    if (m.comFoto && avatar !== null) await this.d.fotos.anexar(ctx, avatar, conteudoId, autorId);
    return { conteudoId, motivo: null };
  }
}
