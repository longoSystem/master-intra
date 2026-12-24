import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import type { SoftwareDto } from '@master-intra/contratos';
import { definirFavorito, listarTodosSoftwares } from '@/servicos/softwares';
import { useAuthStore } from '@/stores/auth';

/** RF-SOF-04: favoritos do usuário, compartilhados entre a tela de softwares e o menu lateral. */
export const useSoftwaresFavoritosStore = defineStore('softwaresFavoritos', () => {
  const itens = ref<SoftwareDto[]>([]);
  const carregado = ref(false);
  const auth = useAuthStore();

  /** Troca de sessão no mesmo navegador não pode herdar os favoritos de outra pessoa. */
  watch(() => auth.usuario?.id, () => {
    itens.value = [];
    carregado.value = false;
  }, { flush: 'sync' });

  async function carregar(): Promise<void> {
    try {
      itens.value = await listarTodosSoftwares({ favoritos: true });
    } catch {
      itens.value = [];
    } finally {
      carregado.value = true;
    }
  }

  /** Alterna o favorito na API e reflete imediatamente na lista. Devolve o novo estado. */
  async function alternar(software: SoftwareDto): Promise<boolean> {
    const novo = !itens.value.some((s) => s.id === software.id);
    await definirFavorito(software.id, novo);
    itens.value = novo
      ? [...itens.value, { ...software, favorito: true }].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      : itens.value.filter((s) => s.id !== software.id);
    return novo;
  }

  function ehFavorito(id: number): boolean {
    return itens.value.some((s) => s.id === id);
  }

  return { itens, carregado, carregar, alternar, ehFavorito };
});
