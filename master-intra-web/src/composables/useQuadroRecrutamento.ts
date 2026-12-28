import { ref } from 'vue';
import type {
  AvaliacaoCandidatoDto,
  CandidatoDto,
  CandidaturaDto,
  CriarAvaliacaoCandidatoEntrada,
  CriarIndicacaoEntrada,
  CriarVagaEntrada,
  IndicacaoDto,
  QuadroVagaDto,
  StatusCandidatura,
  VagaDto,
} from '@master-intra/contratos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import * as api from '@/servicos/recrutamento';

/**
 * Composable de Recrutamento e Seleção (RF-REC-01..08, RN-REC-01).
 * Inclui movimentação no quadro por teclado (sem mouse).
 */
export function useQuadroRecrutamento() {
  const vagas = ref<VagaDto[]>([]);
  const vagaAtual = ref<VagaDto | null>(null);
  const quadro = ref<QuadroVagaDto | null>(null);
  const minhasCandidaturas = ref<CandidaturaDto[]>([]);
  const candidatos = ref<CandidatoDto[]>([]);
  const indicacoes = ref<IndicacaoDto[]>([]);
  const avaliacoesPorCandidatura = ref<Record<number, AvaliacaoCandidatoDto[]>>({});

  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const naoEncontrado = ref(false);

  async function carregarVagas(termo = ''): Promise<void> {
    carregando.value = true;
    erro.value = null;
    try {
      const resp = await api.listarVagas(termo.trim() ? { termo: termo.trim() } : {});
      vagas.value = resp.itens;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }

  async function criarNovaVaga(entrada: CriarVagaEntrada): Promise<VagaDto> {
    const criada = await api.criarVaga(entrada);
    vagas.value = [criada, ...vagas.value];
    return criada;
  }

  async function carregarDetalheVaga(vagaId: number, carregarQuadro: boolean): Promise<void> {
    carregando.value = true;
    erro.value = null;
    naoEncontrado.value = false;
    try {
      vagaAtual.value = await api.obterVaga(vagaId);
      if (carregarQuadro) {
        try {
          quadro.value = await api.obterQuadroVaga(vagaId);
        } catch {
          quadro.value = null;
        }
      }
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

  async function candidatar(vagaId: number): Promise<CandidaturaDto> {
    const criada = await api.candidatarInternamente(vagaId);
    minhasCandidaturas.value = [criada, ...minhasCandidaturas.value];
    return criada;
  }

  async function carregarMinhasCandidaturas(): Promise<void> {
    minhasCandidaturas.value = await api.listarMinhasCandidaturas();
  }

  async function carregarBaseCurriculos(termo = ''): Promise<void> {
    const resp = await api.listarCandidatos(termo.trim() ? { termo: termo.trim() } : {});
    candidatos.value = resp.itens;
  }

  async function moverParaEtapa(candidaturaId: number, etapaId: number): Promise<void> {
    const atualizada = await api.moverEtapaCandidatura(candidaturaId, { etapa_id: etapaId });
    if (!quadro.value) return;
    quadro.value = {
      ...quadro.value,
      colunas: quadro.value.colunas.map((col) => {
        const filtradas = col.candidaturas.filter((c) => c.id !== candidaturaId);
        if (col.etapa.id === etapaId) {
          return { ...col, candidaturas: [...filtradas, atualizada] };
        }
        return { ...col, candidaturas: filtradas };
      }),
    };
  }

  /** Navegação acessível por teclado: avança ou retrocede o candidato entre etapas. */
  async function moverCandidaturaPorTeclado(
    candidaturaId: number,
    direcao: 'anterior' | 'proxima',
  ): Promise<boolean> {
    if (!quadro.value) return false;
    const indiceAtual = quadro.value.colunas.findIndex((c) =>
      c.candidaturas.some((cand) => cand.id === candidaturaId),
    );
    if (indiceAtual < 0) return false;
    const destinoIdx = direcao === 'proxima' ? indiceAtual + 1 : indiceAtual - 1;
    const colunaDestino = quadro.value.colunas[destinoIdx];
    if (!colunaDestino) return false;
    await moverParaEtapa(candidaturaId, colunaDestino.etapa.id);
    return true;
  }

  async function alterarStatusCandidatura(candidaturaId: number, status: StatusCandidatura): Promise<void> {
    const atualizada = await api.atualizarStatusCandidatura(candidaturaId, { status });
    if (!quadro.value) return;
    quadro.value = {
      ...quadro.value,
      colunas: quadro.value.colunas.map((col) => ({
        ...col,
        candidaturas: col.candidaturas.map((c) => (c.id === candidaturaId ? atualizada : c)),
      })),
    };
  }

  async function carregarIndicacoes(vagaId: number): Promise<void> {
    indicacoes.value = await api.listarIndicacoesDaVaga(vagaId);
  }

  async function indicarPessoa(vagaId: number, entrada: CriarIndicacaoEntrada): Promise<IndicacaoDto> {
    const ind = await api.criarIndicacao(vagaId, entrada);
    indicacoes.value = [ind, ...indicacoes.value];
    return ind;
  }

  async function carregarAvaliacoes(candidaturaId: number): Promise<void> {
    const lista = await api.listarAvaliacoesCandidatura(candidaturaId);
    avaliacoesPorCandidatura.value = { ...avaliacoesPorCandidatura.value, [candidaturaId]: lista };
  }

  async function avaliar(candidaturaId: number, entrada: CriarAvaliacaoCandidatoEntrada): Promise<void> {
    const av = await api.avaliarCandidatura(candidaturaId, entrada);
    const atuais = avaliacoesPorCandidatura.value[candidaturaId] ?? [];
    avaliacoesPorCandidatura.value = { ...avaliacoesPorCandidatura.value, [candidaturaId]: [av, ...atuais] };
  }

  return {
    vagas,
    vagaAtual,
    quadro,
    minhasCandidaturas,
    candidatos,
    indicacoes,
    avaliacoesPorCandidatura,
    carregando,
    erro,
    naoEncontrado,
    carregarVagas,
    criarNovaVaga,
    carregarDetalheVaga,
    candidatar,
    carregarMinhasCandidaturas,
    carregarBaseCurriculos,
    moverParaEtapa,
    moverCandidaturaPorTeclado,
    alterarStatusCandidatura,
    carregarIndicacoes,
    indicarPessoa,
    carregarAvaliacoes,
    avaliar,
  };
}
