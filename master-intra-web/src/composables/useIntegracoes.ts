import { ref } from 'vue';

export interface SegredoUnico {
  readonly titulo: string;
  readonly identificador: string;
  readonly segredo: string;
}

/** Gerencia exibição única de segredo de credencial/webhook (RF-API-07). */
export function useSegredoUnico() {
  const segredoAtual = ref<SegredoUnico | null>(null);
  const copiado = ref(false);

  function exibirSegredo(dados: SegredoUnico): void {
    copiado.value = false;
    segredoAtual.value = dados;
  }

  function limparSegredo(): void {
    segredoAtual.value = null;
    copiado.value = false;
  }

  async function copiarSegredo(): Promise<boolean> {
    if (!segredoAtual.value) return false;
    try {
      await navigator.clipboard.writeText(segredoAtual.value.segredo);
      copiado.value = true;
      return true;
    } catch {
      return false;
    }
  }

  return { segredoAtual, copiado, exibirSegredo, limparSegredo, copiarSegredo };
}

export function validarUrlWebhookHttps(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
