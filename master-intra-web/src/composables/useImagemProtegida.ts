import { onBeforeUnmount, ref, watch, type Ref } from 'vue';

/** Baixa uma imagem que exige o access token e expõe um object URL revogado ao desmontar. */
export function useImagemProtegida(chave: Ref<number | null>, baixar: (id: number) => Promise<Blob>) {
  const url = ref<string | null>(null);
  const falhou = ref(false);

  function revogar(): void {
    if (url.value) URL.revokeObjectURL(url.value);
    url.value = null;
  }

  watch(
    chave,
    async (id) => {
      revogar();
      falhou.value = false;
      if (id === null) return;
      try {
        url.value = URL.createObjectURL(await baixar(id));
      } catch {
        falhou.value = true;
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(revogar);
  return { url, falhou };
}
