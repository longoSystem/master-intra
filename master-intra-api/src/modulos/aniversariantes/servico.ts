import {
  FiltroAniversariantes,
  ModuloCodigo,
  OrigemPublicacaoAutomatica,
  TipoMensagemAniversario,
  Visibilidade,
  type AniversarianteDto,
  type AniversarioContatoDto,
  type AniversarioEmpresaDto,
  type EnviarMensagemAniversarioEntrada,
  type Id,
  type ListarAniversariantesQuery,
  type MensagemAniversarioDto,
  type RegraVisibilidade,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { FonteContatosExternos, PessoaDatasRegistro, PublicadorLinhaDoTempo, RepositorioAniversariantes } from './ports.js';

const DIA_MS = 86_400_000;
/** RF-ANI-03: parabéns aceitos do dia da data até 7 dias depois. */
const JANELA_MENSAGEM_DIAS = 7;
const PUBLICO: RegraVisibilidade = { visibilidade: Visibilidade.PUBLICO, criterios: [] };

/** Port padrão até a Wave 07 entregar Contatos (RF-ANI-05). */
export const contatosExternosIndisponiveis: FonteContatosExternos = { aniversarios: () => Promise.resolve([]) };

interface Janela {
  inicio: number;
  fim: number;
  mes?: number;
}

const inicioDoDia = (d: Date): number => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Ocorrência de dia/mês num ano (29/02 cai em 28/02 nos anos não bissextos). */
function ocorrencia(ano: number, mes: number, dia: number): number {
  const t = Date.UTC(ano, mes - 1, dia);
  return new Date(t).getUTCMonth() === mes - 1 ? t : Date.UTC(ano, mes - 1, dia - 1);
}

function janelaDe(query: ListarAniversariantesQuery, hoje: number): Janela {
  const d = new Date(hoje);
  const ano = d.getUTCFullYear();
  switch (query.filtro) {
    case FiltroAniversariantes.HOJE:
      return { inicio: hoje, fim: hoje };
    case FiltroAniversariantes.SEMANA: {
      const inicio = hoje - d.getUTCDay() * DIA_MS; // domingo a sábado
      return { inicio, fim: inicio + 6 * DIA_MS };
    }
    case FiltroAniversariantes.ULTIMOS_7_DIAS:
      return { inicio: hoje - 7 * DIA_MS, fim: hoje - DIA_MS };
    case FiltroAniversariantes.ESTE_MES:
      return { inicio: Date.UTC(ano, d.getUTCMonth(), 1), fim: Date.UTC(ano, d.getUTCMonth() + 1, 0), mes: d.getUTCMonth() + 1 };
    case FiltroAniversariantes.PROXIMOS_15_DIAS:
      return { inicio: hoje, fim: hoje + 15 * DIA_MS };
    case FiltroAniversariantes.PROXIMOS_30_DIAS:
      return { inicio: hoje, fim: hoje + 30 * DIA_MS };
    case FiltroAniversariantes.POR_MES: {
      const mes = query.mes ?? d.getUTCMonth() + 1;
      return { inicio: Date.UTC(ano, mes - 1, 1), fim: Date.UTC(ano, mes, 0), mes };
    }
  }
}

/** Data (ocorrência) de dia/mês dentro da janela, ou null. Considera a virada de ano. */
function naJanela(mes: number, dia: number, janela: Janela): number | null {
  const anoBase = new Date(janela.inicio).getUTCFullYear();
  for (const ano of [anoBase - 1, anoBase, anoBase + 1]) {
    const t = ocorrencia(ano, mes, dia);
    if (t >= janela.inicio && t <= janela.fim) return t;
  }
  return null;
}

interface Achado {
  pessoa: PessoaDatasRegistro;
  data: Date;
  quando: number;
}

export interface DependenciasServicoAniversariantes {
  uow: UnidadeTrabalho;
  repo: RepositorioAniversariantes;
  contatos: FonteContatosExternos;
  linhaDoTempo: PublicadorLinhaDoTempo;
  notificador: Notificador;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** Aniversariantes e tempo de casa (RF-ANI-01..07, RN-ANI-01..03). */
export class ServicoAniversariantes {
  constructor(private readonly d: DependenciasServicoAniversariantes) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private hoje(): number {
    return inicioDoDia(this.d.relogio.agora());
  }

  /** RN-ANI-02: privacidade aplicada antes de qualquer filtro. */
  private achar(pessoas: readonly PessoaDatasRegistro[], tipo: TipoMensagemAniversario, janela: Janela): Achado[] {
    const achados: Achado[] = [];
    for (const pessoa of pessoas) {
      const data = tipo === TipoMensagemAniversario.ANIVERSARIO ? pessoa.nascimento : pessoa.admissao;
      const exibir = tipo === TipoMensagemAniversario.ANIVERSARIO ? pessoa.exibirAniversario : pessoa.exibirTempoCasa;
      if (!data || !exibir) continue;
      const quando = naJanela(data.getUTCMonth() + 1, data.getUTCDate(), janela);
      if (quando !== null) achados.push({ pessoa, data, quando });
    }
    return achados.sort((a, b) => a.quando - b.quando || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt-BR'));
  }

  private dto(a: Achado, hoje: number): AniversarianteDto {
    const { id, nome, unidade, cargo, departamento } = a.pessoa;
    return { usuario: { id, nome, unidade, cargo, departamento }, dia: a.data.getUTCDate(), mes: a.data.getUTCMonth() + 1, hoje: a.quando === hoje };
  }

  /** RF-ANI-01/02 — dia e mês apenas; nunca ano ou idade (RN-ANI-01). */
  listar(ator: UsuarioAutenticado, query: ListarAniversariantesQuery): Promise<AniversarianteDto[]> {
    return this.executar(ator, async (ctx) => {
      const hoje = this.hoje();
      return this.achar(await this.d.repo.pessoas(ctx), TipoMensagemAniversario.ANIVERSARIO, janelaDe(query, hoje)).map((a) => this.dto(a, hoje));
    });
  }

  /** RF-ANI-04: anos completos de empresa (≥ 1) na data da ocorrência. */
  tempoDeCasa(ator: UsuarioAutenticado, query: ListarAniversariantesQuery): Promise<AniversarioEmpresaDto[]> {
    return this.executar(ator, async (ctx) => {
      const hoje = this.hoje();
      return this.achar(await this.d.repo.pessoas(ctx), TipoMensagemAniversario.TEMPO_CASA, janelaDe(query, hoje))
        .map((a) => ({ ...this.dto(a, hoje), anos: new Date(a.quando).getUTCFullYear() - a.data.getUTCFullYear() }))
        .filter((a) => a.anos >= 1);
    });
  }

  /** RF-ANI-05 (via port; vazio até a Wave 07). */
  contatos(ator: UsuarioAutenticado, query: ListarAniversariantesQuery): Promise<AniversarioContatoDto[]> {
    return this.executar(ator, async (ctx) => {
      const janela = janelaDe(query, this.hoje());
      return (await this.d.contatos.aniversarios(ctx, ator))
        .map((c) => ({ c, quando: naJanela(c.mes, c.dia, janela) }))
        .filter((x): x is { c: (typeof x)['c']; quando: number } => x.quando !== null)
        .sort((a, b) => a.quando - b.quando)
        .map(({ c }) => ({ contato: { id: c.id, nome: c.nome, organizacao: c.organizacao }, dia: c.dia, mes: c.mes }));
    });
  }

  /** RF-ANI-03: parabéns publicados na linha do tempo do homenageado. Oculto/inativo → 404. */
  enviarMensagem(ator: UsuarioAutenticado, usuarioId: Id, entrada: EnviarMensagemAniversarioEntrada, meta: MetadadosRequisicao): Promise<MensagemAniversarioDto> {
    return this.executar(ator, async (ctx) => {
      if (usuarioId === ator.usuarioId) throw new ErroValidacao('Não é possível enviar parabéns a si mesmo.');
      const pessoa = await this.d.repo.pessoa(ctx, usuarioId);
      if (!pessoa) throw new ErroNaoEncontrado('Colaborador não encontrado.');
      const hoje = this.hoje();
      const janela = { inicio: hoje - JANELA_MENSAGEM_DIAS * DIA_MS, fim: hoje };
      const [achado] = this.achar([pessoa], entrada.tipo, janela);
      if (!achado) {
        if ((entrada.tipo === TipoMensagemAniversario.ANIVERSARIO ? pessoa.exibirAniversario : pessoa.exibirTempoCasa) === false) {
          throw new ErroNaoEncontrado('Colaborador não encontrado.');
        }
        throw new ErroValidacao('A data comemorativa não está no período de envio de mensagens.');
      }
      const ano = new Date(achado.quando).getUTCFullYear();
      if (entrada.tipo === TipoMensagemAniversario.TEMPO_CASA && ano - achado.data.getUTCFullYear() < 1) {
        throw new ErroValidacao('A data comemorativa não está no período de envio de mensagens.');
      }
      const publicacaoId = await this.d.linhaDoTempo.publicarNoContexto(ctx, {
        autorId: ator.usuarioId,
        alvoId: usuarioId,
        texto: entrada.texto,
        mencoes: [],
        regra: PUBLICO,
        publicadoEm: this.d.relogio.agora(),
      });
      const id = await this.d.repo.registrarMensagem(ctx, { remetenteId: ator.usuarioId, destinatarioId: usuarioId, tipo: entrada.tipo, ano, texto: entrada.texto });
      await this.d.auditoria.registrar(ctx, { acao: 'aniversariantes.mensagem', entidade: 'mensagens_aniversario', entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
      return { id, publicacao_id: publicacaoId };
    });
  }

  /**
   * Job diário (RF-ANI-06/07, RN-ANI-02/03): um cartão agrupado por tipo e dia (idempotente por
   * `chaveAutomatica`) e aviso aos gestores. Quem ocultou a data não aparece nem gera publicação.
   */
  async rotinaDiaria(ctx: ContextoTransacao, agora: Date): Promise<void> {
    const hoje = inicioDoDia(agora);
    const dia = new Date(hoje).toISOString().slice(0, 10);
    const pessoas = await this.d.repo.pessoas(ctx);
    const janela = { inicio: hoje, fim: hoje };
    const aniversariantes = this.achar(pessoas, TipoMensagemAniversario.ANIVERSARIO, janela).map((a) => a.pessoa);
    const tempoCasa = this.achar(pessoas, TipoMensagemAniversario.TEMPO_CASA, janela)
      .filter((a) => new Date(a.quando).getUTCFullYear() - a.data.getUTCFullYear() >= 1)
      .map((a) => a.pessoa);
    const novos = pessoas.filter((p) => p.admissao && inicioDoDia(p.admissao) === hoje);

    const cartoes: { origem: OrigemPublicacaoAutomatica; grupo: PessoaDatasRegistro[]; texto: (nomes: string) => string }[] = [
      { origem: OrigemPublicacaoAutomatica.ANIVERSARIO, grupo: aniversariantes, texto: (n) => `Hoje é aniversário de ${n}. Deixe sua mensagem de parabéns!` },
      { origem: OrigemPublicacaoAutomatica.TEMPO_CASA, grupo: tempoCasa, texto: (n) => `Hoje ${n} celebra(m) mais um ano de casa. Parabéns!` },
      { origem: OrigemPublicacaoAutomatica.NOVO_COLABORADOR, grupo: novos, texto: (n) => `Boas-vindas a ${n}, que chega hoje ao time!` },
    ];
    for (const { origem, grupo, texto } of cartoes) {
      const [primeiro] = grupo;
      if (!primeiro) continue;
      const criado = await this.d.linhaDoTempo.publicarAutomatica(ctx, {
        autorId: primeiro.id,
        alvoId: null,
        texto: texto(grupo.map((p) => p.nome).join(', ')),
        mencoes: grupo.map((p) => p.id),
        regra: PUBLICO,
        publicadoEm: agora,
        origemAutomatica: origem,
        chaveAutomatica: `${origem}:${dia}`,
      });
      if (criado !== null && origem === OrigemPublicacaoAutomatica.ANIVERSARIO) await this.avisarGestores(ctx, grupo, dia);
    }
  }

  /** RF-ANI-07: cada gestor recebe um aviso com os aniversariantes da própria equipe. */
  private async avisarGestores(ctx: ContextoTransacao, grupo: readonly PessoaDatasRegistro[], dia: string): Promise<void> {
    const porGestor = new Map<Id, PessoaDatasRegistro[]>();
    for (const p of grupo) if (p.superiorId !== null) porGestor.set(p.superiorId, [...(porGestor.get(p.superiorId) ?? []), p]);
    for (const [gestorId, equipe] of porGestor) {
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.ANI,
        tipo: 'aniversariantes.equipe',
        titulo: 'Aniversário na sua equipe',
        texto: `Hoje é aniversário de ${equipe.map((p) => p.nome).join(', ')}.`,
        link: '/aniversariantes',
        autorId: null,
        destinatarios: [gestorId],
        chaveAgrupamento: `aniversariantes.equipe:${dia}`,
      });
    }
  }
}
