import { computed, onBeforeUnmount, ref, watch } from 'vue';
import {
  TipoItemConhecimento,
  Visibilidade,
  type ItemConhecimentoResumoDto,
  type RegraVisibilidade,
  type SalvarItemConhecimentoEntrada,
} from '@master-intra/contratos';
import { sugerirConhecimento } from '@/servicos/conhecimento';

/**
 * RF-BAS-02/03/04 e RN-BAS-02: pergunta em duas etapas com sugestões ao vivo
 * enquanto o usuário digita e confirmação explícita antes de publicar.
 */
export function usePerguntaConhecimento() {
  const etapa = ref<1 | 2>(1);
  const pergunta = ref('');
  const detalhesHtml = ref('');
  const assuntoId = ref<number | null>(null);
  const palavrasRelacionadas = ref<string[]>([]);
  const novaPalavra = ref('');
  const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
  const compartilhadoComIds = ref<number[]>([]);

  const sugestoes = ref<ItemConhecimentoResumoDto[]>([]);
  const buscandoSugestoes = ref(false);
  const nenhumaSolucaoServiu = ref(false);
  const erro = ref<string | null>(null);

  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let sequencia = 0;

  const caracteresRestantes = computed(() => Math.max(0, 500 - pergunta.value.length));
  const precisaConfirmarSugestoes = computed(() => sugestoes.value.length > 0 && !nenhumaSolucaoServiu.value);
  const podeAvancarEtapa2 = computed(() => {
    const tamanho = pergunta.value.trim().length;
    return tamanho >= 5 && tamanho <= 500 && !precisaConfirmarSugestoes.value;
  });

  async function atualizarSugestoes(termo: string): Promise<void> {
    const limpo = termo.trim();
    if (limpo.length < 3) {
      sugestoes.value = [];
      buscandoSugestoes.value = false;
      return;
    }
    const atual = ++sequencia;
    buscandoSugestoes.value = true;
    try {
      const resposta = await sugerirConhecimento(limpo);
      if (atual === sequencia) {
        sugestoes.value = resposta.itens;
      }
    } catch {
      if (atual === sequencia) sugestoes.value = [];
    } finally {
      if (atual === sequencia) buscandoSugestoes.value = false;
    }
  }

  watch(pergunta, (valor) => {
    nenhumaSolucaoServiu.value = false;
    erro.value = null;
    clearTimeout(temporizador);
    if (valor.trim().length < 3) {
      sugestoes.value = [];
      return;
    }
    temporizador = setTimeout(() => {
      void atualizarSugestoes(valor);
    }, 280);
  });

  onBeforeUnmount(() => clearTimeout(temporizador));

  function confirmarNenhumaSolucao(): void {
    nenhumaSolucaoServiu.value = true;
  }

  function avancarEtapa(): boolean {
    erro.value = null;
    const texto = pergunta.value.trim();
    if (texto.length < 5) {
      erro.value = 'Descreva a dúvida com pelo menos 5 caracteres.';
      return false;
    }
    if (texto.length > 500) {
      erro.value = 'A pergunta pode ter no máximo 500 caracteres.';
      return false;
    }
    if (precisaConfirmarSugestoes.value) {
      erro.value = 'Confirme que nenhuma solução sugerida resolveu antes de continuar.';
      return false;
    }
    etapa.value = 2;
    return true;
  }

  function voltarEtapa(): void {
    erro.value = null;
    etapa.value = 1;
  }

  function adicionarPalavra(raw?: string): boolean {
    erro.value = null;
    const limpa = (raw ?? novaPalavra.value).trim();
    if (limpa.length < 5) {
      erro.value = 'Cada palavra relacionada deve ter no mínimo 5 caracteres.';
      return false;
    }
    if (limpa.length > 60) {
      erro.value = 'Cada palavra relacionada deve ter no máximo 60 caracteres.';
      return false;
    }
    if (palavrasRelacionadas.value.length >= 3) {
      erro.value = 'Selecione no máximo 3 palavras relacionadas.';
      return false;
    }
    if (palavrasRelacionadas.value.some((p) => p.toLowerCase() === limpa.toLowerCase())) {
      erro.value = 'Essa palavra relacionada já foi adicionada.';
      return false;
    }
    palavrasRelacionadas.value = [...palavrasRelacionadas.value, limpa];
    novaPalavra.value = '';
    return true;
  }

  function removerPalavra(indice: number): void {
    palavrasRelacionadas.value = palavrasRelacionadas.value.filter((_, i) => i !== indice);
  }

  function montarEntrada(): SalvarItemConhecimentoEntrada | null {
    erro.value = null;
    if (palavrasRelacionadas.value.length < 1) {
      erro.value = 'Adicione pelo menos 1 palavra relacionada (máximo 3).';
      return null;
    }
    if (regra.value.visibilidade === Visibilidade.PRIVADO && regra.value.criterios.length === 0) {
      erro.value = 'Selecione ao menos um critério de público para pergunta privada.';
      return null;
    }
    return {
      tipo: TipoItemConhecimento.PERGUNTA,
      pergunta: pergunta.value.trim(),
      detalhes_html: detalhesHtml.value.trim() ? detalhesHtml.value : null,
      palavras_relacionadas: palavrasRelacionadas.value,
      assunto_id: assuntoId.value,
      nenhuma_solucao_serviu: nenhumaSolucaoServiu.value || sugestoes.value.length === 0,
      regra: regra.value,
      compartilhado_com_ids: compartilhadoComIds.value,
    };
  }

  function resetar(): void {
    clearTimeout(temporizador);
    etapa.value = 1;
    pergunta.value = '';
    detalhesHtml.value = '';
    assuntoId.value = null;
    palavrasRelacionadas.value = [];
    novaPalavra.value = '';
    regra.value = { visibilidade: Visibilidade.PUBLICO, criterios: [] };
    compartilhadoComIds.value = [];
    sugestoes.value = [];
    buscandoSugestoes.value = false;
    nenhumaSolucaoServiu.value = false;
    erro.value = null;
  }

  return {
    etapa,
    pergunta,
    detalhesHtml,
    assuntoId,
    palavrasRelacionadas,
    novaPalavra,
    regra,
    compartilhadoComIds,
    sugestoes,
    buscandoSugestoes,
    nenhumaSolucaoServiu,
    caracteresRestantes,
    precisaConfirmarSugestoes,
    podeAvancarEtapa2,
    erro,
    atualizarSugestoes,
    confirmarNenhumaSolucao,
    avancarEtapa,
    voltarEtapa,
    adicionarPalavra,
    removerPalavra,
    montarEntrada,
    resetar,
  };
}
