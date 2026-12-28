import { ref } from 'vue';
import type {
  AcaoCorretivaDto,
  AuditoriaDto,
  CriarAcaoCorretivaEntrada,
  CriarAuditoriaEntrada,
  CriarNaoConformidadeEntrada,
  CriarPlanoAuditoriaEntrada,
  ExecutarAuditoriaEntrada,
  ModeloChecklistDto,
  NaoConformidadeDto,
  PlanoAuditoriaDto,
  RelatorioAuditoriaComparativoDto,
  RespostaAuditoriaEntrada,
  SalvarModeloChecklistEntrada,
} from '@master-intra/contratos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import * as api from '@/servicos/auditoriaInterna';

/** Calcula nota ponderada prevista (0–100) a partir das perguntas e respostas. */
export function calcularNotaChecklist(
  modelo: ModeloChecklistDto | null,
  respostas: readonly RespostaAuditoriaEntrada[],
): number {
  if (!modelo || modelo.perguntas.length === 0) return 0;
  let pesoTotal = 0;
  let pesoConforme = 0;
  const mapaRespostas = new Map(respostas.map((r) => [r.pergunta_id, r.conforme]));
  for (const pergunta of modelo.perguntas) {
    pesoTotal += pergunta.peso;
    if (mapaRespostas.get(pergunta.id) === true) {
      pesoConforme += pergunta.peso;
    }
  }
  if (pesoTotal === 0) return 0;
  return Math.round((pesoConforme / pesoTotal) * 100);
}

/** Composable de Auditoria Interna de Processos (RF-AUD-01..06, RN-AUD-01/02). */
export function useAuditoriaInterna() {
  const planos = ref<PlanoAuditoriaDto[]>([]);
  const modelos = ref<ModeloChecklistDto[]>([]);
  const auditorias = ref<AuditoriaDto[]>([]);
  const auditoriaAtual = ref<AuditoriaDto | null>(null);
  const naoConformidades = ref<NaoConformidadeDto[]>([]);
  const acoesPorNc = ref<Record<number, AcaoCorretivaDto[]>>({});
  const relatorio = ref<RelatorioAuditoriaComparativoDto | null>(null);

  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const naoEncontrado = ref(false);

  async function carregarVisaoGeral(): Promise<void> {
    carregando.value = true;
    erro.value = null;
    try {
      const [p, m, a] = await Promise.all([
        api.listarPlanosAuditoria(),
        api.listarModelosChecklist(),
        api.listarAuditorias(),
      ]);
      planos.value = p;
      modelos.value = m;
      auditorias.value = a.itens;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }

  async function criarPlano(entrada: CriarPlanoAuditoriaEntrada): Promise<PlanoAuditoriaDto> {
    const criado = await api.criarPlanoAuditoria(entrada);
    planos.value = [criado, ...planos.value];
    return criado;
  }

  async function criarModelo(entrada: SalvarModeloChecklistEntrada): Promise<ModeloChecklistDto> {
    const criado = await api.criarModeloChecklist(entrada);
    modelos.value = [criado, ...modelos.value];
    return criado;
  }

  async function agendarAuditoria(entrada: CriarAuditoriaEntrada): Promise<AuditoriaDto> {
    const criada = await api.criarAuditoria(entrada);
    auditorias.value = [criada, ...auditorias.value];
    return criada;
  }

  async function carregarDetalhe(id: number): Promise<void> {
    carregando.value = true;
    erro.value = null;
    naoEncontrado.value = false;
    try {
      const [aud, mods, ncs, rel] = await Promise.all([
        api.detalharAuditoria(id),
        api.listarModelosChecklist(),
        api.listarNaoConformidades(id),
        api.obterRelatorioAuditoria(id).catch(() => null),
      ]);
      auditoriaAtual.value = aud;
      modelos.value = mods;
      naoConformidades.value = ncs;
      relatorio.value = rel;
    } catch (e) {
      if (ehNaoEncontrado(e)) {
        naoEncontrado.value = true;
      } else {
        erro.value = extrairErro(e).mensagem;
      }
    } finally {
      carregando.value = false;
    }
  }

  async function executar(id: number, entrada: ExecutarAuditoriaEntrada): Promise<void> {
    auditoriaAtual.value = await api.executarAuditoria(id, entrada);
    relatorio.value = await api.obterRelatorioAuditoria(id).catch(() => null);
  }

  async function abrirNaoConformidade(
    auditoriaId: number,
    entrada: CriarNaoConformidadeEntrada,
  ): Promise<NaoConformidadeDto> {
    const nc = await api.criarNaoConformidade(auditoriaId, entrada);
    naoConformidades.value = [nc, ...naoConformidades.value];
    return nc;
  }

  async function carregarAcoes(ncId: number): Promise<void> {
    const lista = await api.listarAcoesCorretivas(ncId);
    acoesPorNc.value = { ...acoesPorNc.value, [ncId]: lista };
  }

  async function adicionarAcao(ncId: number, entrada: CriarAcaoCorretivaEntrada): Promise<void> {
    const acao = await api.criarAcaoCorretiva(ncId, entrada);
    const atuais = acoesPorNc.value[ncId] ?? [];
    acoesPorNc.value = { ...acoesPorNc.value, [ncId]: [...atuais, acao] };
  }

  async function concluirAcao(ncId: number, acaoId: number, evidencia: string): Promise<void> {
    const concluida = await api.concluirAcaoCorretiva(acaoId, { evidencia });
    const atuais = acoesPorNc.value[ncId] ?? [];
    acoesPorNc.value = {
      ...acoesPorNc.value,
      [ncId]: atuais.map((a) => (a.id === acaoId ? concluida : a)),
    };
  }

  async function verificarEficacia(ncId: number, eficaz: boolean): Promise<void> {
    const atualizada = await api.verificarEficaciaNaoConformidade(ncId, { eficaz });
    naoConformidades.value = naoConformidades.value.map((n) => (n.id === ncId ? atualizada : n));
  }

  return {
    planos,
    modelos,
    auditorias,
    auditoriaAtual,
    naoConformidades,
    acoesPorNc,
    relatorio,
    carregando,
    erro,
    naoEncontrado,
    carregarVisaoGeral,
    criarPlano,
    criarModelo,
    agendarAuditoria,
    carregarDetalhe,
    executar,
    abrirNaoConformidade,
    carregarAcoes,
    adicionarAcao,
    concluirAcao,
    verificarEficacia,
  };
}
