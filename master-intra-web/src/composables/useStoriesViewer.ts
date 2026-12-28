import { computed, ref, type Ref } from 'vue';
import type { StoryDto } from '@master-intra/contratos';

export function storyEstaExpirado(story: Pick<StoryDto, 'expira_em'>, agora: Date = new Date()): boolean {
  const ts = Date.parse(story.expira_em);
  return Number.isNaN(ts) || ts <= agora.getTime();
}

/**
 * Controle de navegação por teclado, pausa e expiração do visualizador de stories (RF-ENG-01, RN-ENG-01).
 */
export function useStoriesViewer(stories: Ref<readonly StoryDto[]>) {
  const aberto = ref(false);
  const indice = ref(0);
  const pausado = ref(false);

  const storiesVigentes = computed(() => stories.value.filter((s) => !storyEstaExpirado(s)));
  const atual = computed<StoryDto | null>(() => storiesVigentes.value[indice.value] ?? null);

  function abrir(idStory?: number): void {
    const lista = storiesVigentes.value;
    if (lista.length === 0) return;
    const idx = idStory !== undefined ? lista.findIndex((s) => s.id === idStory) : 0;
    indice.value = idx >= 0 ? idx : 0;
    pausado.value = false;
    aberto.value = true;
  }

  function fechar(): void {
    aberto.value = false;
    pausado.value = false;
  }

  function avancar(): void {
    if (indice.value + 1 < storiesVigentes.value.length) {
      indice.value += 1;
    } else {
      fechar();
    }
  }

  function voltar(): void {
    if (indice.value > 0) indice.value -= 1;
  }

  function alternarPausa(): void {
    pausado.value = !pausado.value;
  }

  function tratarTeclado(ev: KeyboardEvent): void {
    if (!aberto.value) return;
    if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      avancar();
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      voltar();
    } else if (ev.key === ' ' || ev.key === 'Spacebar') {
      ev.preventDefault();
      alternarPausa();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      fechar();
    }
  }

  return {
    aberto,
    indice,
    pausado,
    storiesVigentes,
    atual,
    abrir,
    fechar,
    avancar,
    voltar,
    alternarPausa,
    tratarTeclado,
  };
}
