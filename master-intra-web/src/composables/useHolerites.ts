import { ref } from 'vue';
import type {
  CriarDivergenciaEntrada,
  CriarTipoHoleriteEntrada,
  DivergenciaHoleriteDto,
  FormatoExportacao,
  HoleriteDetalheDto,
  HoleriteResumoDto,
  ImportacaoHoleriteDto,
  ImportarHoleriteEntrada,
  ResponderDivergenciaEntrada,
  TipoHoleriteDto,
} from '@master-intra/contratos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import * as api from '@/servicos/holerites';

/**
 * Regras de tela para Holerite Online (RF-HOL-01..08, RN-HOL-02, CA-07).
 * Nunca armazena dados do holerite ou token de reautenticação em cache persistente.
 */
export function useHolerites() {
  const tipos = ref<TipoHoleriteDto[]>([]);
  const holerites = ref<HoleriteResumoDto[]>([]);
  const holeriteAtual = ref<HoleriteDetalheDto | null>(null);
  const importacoes = ref<ImportacaoHoleriteDto[]>([]);
  const importacaoAtual = ref<ImportacaoHoleriteDto | null>(null);
  const divergencias = ref<DivergenciaHoleriteDto[]>([]);

  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const naoEncontrado = ref(false);
  const exigeReautenticacao = ref(false);
  const revelarValores = ref(false);

  /** Token efêmero em memória; descartado ao sair da sessão/componente. */
  const tokenReautenticacao = ref<string | null>(null);

  async function carregarTipos(): Promise<void> {
    tipos.value = await api.listarTiposHolerite();
  }

  async function criarTipo(entrada: CriarTipoHoleriteEntrada): Promise<TipoHoleriteDto> {
    const criado = await api.criarTipoHolerite(entrada);
    tipos.value = [...tipos.value, criado];
    return criado;
  }

  async function carregarHolerites(filtros: { competencia?: string; tipo_holerite_id?: number } = {}): Promise<void> {
    carregando.value = true;
    erro.value = null;
    try {
      const resp = await api.listarHolerites(filtros);
      holerites.value = resp.itens;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }

  async function abrirHolerite(id: number): Promise<void> {
    carregando.value = true;
    erro.value = null;
    naoEncontrado.value = false;
    exigeReautenticacao.value = false;
    revelarValores.value = false;
    holeriteAtual.value = null;
    try {
      holeriteAtual.value = await api.obterHolerite(id, tokenReautenticacao.value);
    } catch (e) {
      if (ehNaoEncontrado(e)) {
        naoEncontrado.value = true;
        return;
      }
      const info = extrairErro(e);
      if (info.status === 401 || info.status === 403 || info.codigo === 'REAUTENTICACAO_NECESSARIA') {
        exigeReautenticacao.value = true;
      } else {
        erro.value = info.mensagem;
      }
    } finally {
      carregando.value = false;
    }
  }

  async function confirmarIdentidade(senha: string, holeriteId: number): Promise<boolean> {
    erro.value = null;
    try {
      const resp = await api.reautenticarHolerite(senha);
      tokenReautenticacao.value = resp.token_reautenticacao;
      exigeReautenticacao.value = false;
      await abrirHolerite(holeriteId);
      return true;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
      return false;
    }
  }

  function alternarVisibilidadeValores(): void {
    revelarValores.value = !revelarValores.value;
  }

  async function baixarPdf(id: number): Promise<Blob> {
    return api.baixarPdfHolerite(id, tokenReautenticacao.value);
  }

  async function registrarCiencia(id: number): Promise<void> {
    await api.registrarCienciaHolerite(id);
    if (holeriteAtual.value && holeriteAtual.value.id === id) {
      holeriteAtual.value = {
        ...holeriteAtual.value,
        ciente: true,
        ciente_em: new Date().toISOString(),
      };
    }
  }

  async function apontarDivergencia(id: number, entrada: CriarDivergenciaEntrada): Promise<DivergenciaHoleriteDto> {
    const criada = await api.apontarDivergenciaHolerite(id, entrada);
    if (holeriteAtual.value && holeriteAtual.value.id === id) {
      holeriteAtual.value = {
        ...holeriteAtual.value,
        divergencias_abertas: holeriteAtual.value.divergencias_abertas + 1,
        divergencias: [criada, ...holeriteAtual.value.divergencias],
      };
    }
    return criada;
  }

  async function carregarImportacoes(): Promise<void> {
    const resp = await api.listarImportacoesHolerite();
    importacoes.value = resp.itens;
  }

  async function enviarLote(entrada: ImportarHoleriteEntrada): Promise<ImportacaoHoleriteDto> {
    const imp = await api.importarLoteHolerite(entrada);
    importacaoAtual.value = imp;
    importacoes.value = [imp, ...importacoes.value];
    return imp;
  }

  async function publicarLote(id: number): Promise<ImportacaoHoleriteDto> {
    const pub = await api.publicarImportacaoHolerite(id);
    importacaoAtual.value = pub;
    importacoes.value = importacoes.value.map((i) => (i.id === id ? pub : i));
    return pub;
  }

  async function exportarConferencia(id: number, formato: FormatoExportacao): Promise<Blob> {
    return api.exportarConferenciaHolerite(id, formato);
  }

  async function carregarDivergenciasRh(): Promise<void> {
    const resp = await api.listarDivergenciasHolerite();
    divergencias.value = resp.itens;
  }

  async function responderDivergenciaRh(id: number, entrada: ResponderDivergenciaEntrada): Promise<void> {
    const atualizada = await api.responderDivergenciaHolerite(id, entrada);
    divergencias.value = divergencias.value.map((d) => (d.id === id ? atualizada : d));
  }

  function limparDadosSensiveis(): void {
    holeriteAtual.value = null;
    holerites.value = [];
    tokenReautenticacao.value = null;
    revelarValores.value = false;
  }

  return {
    tipos,
    holerites,
    holeriteAtual,
    importacoes,
    importacaoAtual,
    divergencias,
    carregando,
    erro,
    naoEncontrado,
    exigeReautenticacao,
    revelarValores,
    carregarTipos,
    criarTipo,
    carregarHolerites,
    abrirHolerite,
    confirmarIdentidade,
    alternarVisibilidadeValores,
    baixarPdf,
    registrarCiencia,
    apontarDivergencia,
    carregarImportacoes,
    enviarLote,
    publicarLote,
    exportarConferencia,
    carregarDivergenciasRh,
    responderDivergenciaRh,
    limparDadosSensiveis,
  };
}
