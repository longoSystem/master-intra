import { defineStore } from 'pinia';
import { ref } from 'vue';
import { consultarSaude } from '@/servicos/clienteHttp';

export type EstadoApi = 'verificando' | 'disponivel' | 'indisponivel';

export const useSaudeStore = defineStore('saude', () => {
  const estado = ref<EstadoApi>('verificando');

  async function verificar(): Promise<void> {
    estado.value = 'verificando';
    try {
      await consultarSaude();
      estado.value = 'disponivel';
    } catch {
      estado.value = 'indisponivel';
    }
  }

  return { estado, verificar };
});
