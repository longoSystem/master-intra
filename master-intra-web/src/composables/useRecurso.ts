import { ref, shallowRef, type Ref, type ShallowRef } from 'vue';

export interface Recurso<T> {
  readonly dados: ShallowRef<T>;
  readonly carregando: Ref<boolean>;
  readonly erro: Ref<boolean>;
  readonly carregar: () => Promise<void>;
}

/** Estados carregando/erro/dados de uma consulta de tela (sempre desenhados). */
export function useRecurso<T>(buscar: () => Promise<T>, inicial: T): Recurso<T> {
  const dados = shallowRef<T>(inicial);
  const carregando = ref(false);
  const erro = ref(false);

  async function carregar(): Promise<void> {
    carregando.value = true;
    erro.value = false;
    try {
      dados.value = await buscar();
    } catch {
      erro.value = true;
    } finally {
      carregando.value = false;
    }
  }

  return { dados, carregando, erro, carregar };
}
