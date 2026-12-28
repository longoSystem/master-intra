import { ref } from 'vue';
import {
  StatusChamado,
  type AvaliarChamadoEntrada,
  type CategoriaChamadoDto,
  type ChamadoDto,
  type ChamadoInteracaoDto,
  type CriarChamadoEntrada,
  type CriarChamadoInteracaoEntrada,
  type GrupoAtendimentoDto,
  type PainelHelpDeskDto,
  type SugestaoArtigoHelpDeskDto,
  type TransferirChamadoEntrada,
} from '@master-intra/contratos';
import type { TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import * as api from '@/servicos/helpdesk';

export interface IndicadorSlaVisual {
  readonly texto: string;
  readonly tom: TomStatus;
}

/** Calcula o status visual de SLA (sempre com texto + tom semântico). */
export function calcularSlaVisual(chamado: ChamadoDto, agora: Date = new Date()): IndicadorSlaVisual {
  if (chamado.status === StatusChamado.AGUARDANDO_SOLICITANTE) {
    return { texto: 'SLA pausado', tom: 'neutro' };
  }
  if (chamado.status === StatusChamado.RESOLVIDO || chamado.status === StatusChamado.ENCERRADO) {
    return { texto: 'SLA concluído', tom: 'sucesso' };
  }
  const limite = new Date(chamado.sla_solucao_ate).getTime();
  const restanteMin = Math.round((limite - agora.getTime()) / 60_000);
  if (restanteMin < 0) {
    return { texto: 'SLA vencido', tom: 'perigo' };
  }
  if (restanteMin <= 60) {
    return { texto: `Vence em ${restanteMin} min`, tom: 'alerta' };
  }
  return { texto: 'No prazo', tom: 'info' };
}

/**
 * Composable de Help Desk (RF-HLP-01..08).
 * Módulo fail-closed: 404 quando desabilitado exibe tela "não encontrado".
 */
export function useHelpDesk() {
  const grupos = ref<GrupoAtendimentoDto[]>([]);
  const categorias = ref<CategoriaChamadoDto[]>([]);
  const chamados = ref<ChamadoDto[]>([]);
  const chamadoAtual = ref<ChamadoDto | null>(null);
  const interacoes = ref<ChamadoInteracaoDto[]>([]);
  const sugestoes = ref<SugestaoArtigoHelpDeskDto[]>([]);
  const painel = ref<PainelHelpDeskDto | null>(null);

  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const naoEncontrado = ref(false);

  async function carregarCatalogos(): Promise<void> {
    try {
      const [g, c] = await Promise.all([api.listarGruposHelpDesk(), api.listarCategoriasHelpDesk()]);
      grupos.value = g;
      categorias.value = c;
    } catch (e) {
      if (ehNaoEncontrado(e)) naoEncontrado.value = true;
    }
  }

  async function buscarSugestoes(termo: string): Promise<void> {
    if (termo.trim().length < 2) {
      sugestoes.value = [];
      return;
    }
    try {
      sugestoes.value = await api.sugerirArtigosConhecimento(termo.trim());
    } catch {
      sugestoes.value = [];
    }
  }

  async function carregarChamados(filtros: { meus?: boolean; status?: StatusChamado; busca?: string } = {}): Promise<void> {
    carregando.value = true;
    erro.value = null;
    naoEncontrado.value = false;
    try {
      const resp = await api.listarChamados(filtros);
      chamados.value = resp.itens;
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

  async function abrirChamado(entrada: CriarChamadoEntrada): Promise<ChamadoDto> {
    const criado = await api.criarChamado(entrada);
    chamados.value = [criado, ...chamados.value];
    return criado;
  }

  async function carregarDetalhe(id: number): Promise<void> {
    carregando.value = true;
    erro.value = null;
    naoEncontrado.value = false;
    try {
      const [ch, ints] = await Promise.all([api.detalharChamado(id), api.listarInteracoesChamado(id)]);
      chamadoAtual.value = ch;
      interacoes.value = ints;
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

  async function assumir(id: number): Promise<void> {
    chamadoAtual.value = await api.assumirChamado(id);
  }

  async function transferir(id: number, entrada: TransferirChamadoEntrada): Promise<void> {
    chamadoAtual.value = await api.transferirChamado(id, entrada);
  }

  async function pausar(id: number, motivo?: string): Promise<void> {
    chamadoAtual.value = await api.pausarChamado(id, motivo ? { motivo } : {});
  }

  async function retomar(id: number): Promise<void> {
    chamadoAtual.value = await api.retomarChamado(id);
  }

  async function resolver(id: number, motivo?: string): Promise<void> {
    chamadoAtual.value = await api.resolverChamado(id, motivo ? { motivo } : {});
  }

  async function reabrir(id: number, motivo?: string): Promise<void> {
    chamadoAtual.value = await api.reabrirChamado(id, motivo ? { motivo } : {});
  }

  async function enviarInteracao(id: number, entrada: CriarChamadoInteracaoEntrada): Promise<void> {
    const criada = await api.interagirChamado(id, entrada);
    interacoes.value = [...interacoes.value, criada];
  }

  async function avaliar(id: number, entrada: AvaliarChamadoEntrada): Promise<void> {
    await api.avaliarChamado(id, entrada);
  }

  async function carregarPainel(): Promise<void> {
    try {
      painel.value = await api.obterPainelHelpDesk();
    } catch {
      painel.value = null;
    }
  }

  return {
    grupos,
    categorias,
    chamados,
    chamadoAtual,
    interacoes,
    sugestoes,
    painel,
    carregando,
    erro,
    naoEncontrado,
    carregarCatalogos,
    buscarSugestoes,
    carregarChamados,
    abrirChamado,
    carregarDetalhe,
    assumir,
    transferir,
    pausar,
    retomar,
    resolver,
    reabrir,
    enviarInteracao,
    avaliar,
    carregarPainel,
  };
}
