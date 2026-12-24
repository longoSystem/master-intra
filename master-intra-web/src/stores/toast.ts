import { defineStore } from 'pinia';
import { ref } from 'vue';

export type TipoToast = 'sucesso' | 'erro' | 'info';

export interface ItemToast {
  readonly id: number;
  readonly tipo: TipoToast;
  readonly mensagem: string;
}

const DURACAO_MS = 5000;

export const useToastStore = defineStore('toast', () => {
  const itens = ref<ItemToast[]>([]);
  let sequencia = 0;

  function remover(id: number): void {
    itens.value = itens.value.filter((t) => t.id !== id);
  }

  function mostrar(mensagem: string, tipo: TipoToast = 'info'): void {
    const id = ++sequencia;
    itens.value = [...itens.value, { id, tipo, mensagem }];
    window.setTimeout(() => remover(id), DURACAO_MS);
  }

  return {
    itens,
    remover,
    mostrar,
    sucesso: (m: string) => mostrar(m, 'sucesso'),
    erro: (m: string) => mostrar(m, 'erro'),
  };
});
