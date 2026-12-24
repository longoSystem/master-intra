import { computed, ref } from 'vue';
import type { ChaveImportacao, ResultadoImportacao, SimulacaoImportacao } from '@master-intra/contratos';
import { extrairErro } from '@/servicos/erros';
import { aplicarImportacao, simularImportacao } from '@/servicos/usuarios';

export type PassoImportacao = 'arquivo' | 'simulacao' | 'resultado';

export const TAMANHO_MAXIMO_CSV = 5_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DependenciasImportacao {
  readonly simular: typeof simularImportacao;
  readonly aplicar: typeof aplicarImportacao;
}

/**
 * Assistente de importação CSV (RF-ADM-02/03, RN-ADM-03): a simulação é obrigatória e
 * mostra inclusões, alterações e inativações antes de aplicar; inativação em massa
 * exige um segundo administrador com o código de aprovação.
 */
export function useImportacaoCsv(deps: DependenciasImportacao = { simular: simularImportacao, aplicar: aplicarImportacao }) {
  const passo = ref<PassoImportacao>('arquivo');
  const nomeArquivo = ref<string | null>(null);
  const csv = ref('');
  const chave = ref<ChaveImportacao>('EMAIL');
  const inativarAusentes = ref(false);
  const codigoAprovacao = ref('');
  const simulacao = ref<SimulacaoImportacao | null>(null);
  const resultado = ref<ResultadoImportacao | null>(null);
  const processando = ref(false);
  const erro = ref<string | null>(null);

  const podeAplicar = computed(() => simulacao.value !== null && simulacao.value.erros.length === 0);
  const codigoValido = computed(() => codigoAprovacao.value.trim() === '' || UUID.test(codigoAprovacao.value.trim()));
  const totalMudancas = computed(() =>
    simulacao.value ? simulacao.value.inclusoes.length + simulacao.value.alteracoes.length + simulacao.value.inativacoes.length : 0,
  );

  async function carregarArquivo(arquivo: File, mensagemGrande: string): Promise<void> {
    erro.value = null;
    if (arquivo.size > TAMANHO_MAXIMO_CSV) {
      erro.value = mensagemGrande;
      return;
    }
    nomeArquivo.value = arquivo.name;
    csv.value = await arquivo.text();
  }

  async function simular(mensagemSemArquivo: string): Promise<void> {
    if (!csv.value) {
      erro.value = mensagemSemArquivo;
      return;
    }
    processando.value = true;
    erro.value = null;
    try {
      simulacao.value = await deps.simular({ csv: csv.value, chave: chave.value, inativar_ausentes: inativarAusentes.value });
      passo.value = 'simulacao';
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      processando.value = false;
    }
  }

  async function aplicar(): Promise<void> {
    if (!podeAplicar.value || !codigoValido.value) return;
    processando.value = true;
    erro.value = null;
    try {
      const codigo = codigoAprovacao.value.trim();
      resultado.value = await deps.aplicar({
        csv: csv.value,
        chave: chave.value,
        inativar_ausentes: inativarAusentes.value,
        ...(codigo ? { aprovacao_id: codigo } : {}),
      });
      passo.value = 'resultado';
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      processando.value = false;
    }
  }

  function voltarArquivo(): void {
    simulacao.value = null;
    passo.value = 'arquivo';
  }

  function reiniciar(): void {
    passo.value = 'arquivo';
    nomeArquivo.value = null;
    csv.value = '';
    chave.value = 'EMAIL';
    inativarAusentes.value = false;
    codigoAprovacao.value = '';
    simulacao.value = null;
    resultado.value = null;
    erro.value = null;
  }

  return {
    passo,
    nomeArquivo,
    csv,
    chave,
    inativarAusentes,
    codigoAprovacao,
    simulacao,
    resultado,
    processando,
    erro,
    podeAplicar,
    codigoValido,
    totalMudancas,
    carregarArquivo,
    simular,
    aplicar,
    voltarArquivo,
    reiniciar,
  };
}
