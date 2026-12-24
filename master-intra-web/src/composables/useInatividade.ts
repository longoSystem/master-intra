import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/** RNF-SEG-06: 30 min sem uso para administradores, 8 h para os demais. */
export const LIMITE_INATIVIDADE_ADMIN_MS = 30 * 60 * 1000;
export const LIMITE_INATIVIDADE_PADRAO_MS = 8 * 60 * 60 * 1000;
export const AVISO_ANTES_MS = 60 * 1000;

const EVENTOS: readonly (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'];

/** Avisa antes de encerrar a sessão por inatividade e chama `aoExpirar` no limite. */
export function useInatividade(limiteMs: Ref<number>, aoExpirar: () => void) {
  const avisoVisivel = ref(false);
  const segundosRestantes = ref(0);
  let ultimaAtividade = Date.now();
  let intervalo: number | undefined;

  function registrarAtividade(): void {
    if (avisoVisivel.value) return;
    ultimaAtividade = Date.now();
  }

  function continuar(): void {
    avisoVisivel.value = false;
    ultimaAtividade = Date.now();
  }

  function verificar(): void {
    const restante = limiteMs.value - (Date.now() - ultimaAtividade);
    if (restante <= 0) {
      avisoVisivel.value = false;
      aoExpirar();
      return;
    }
    if (restante <= AVISO_ANTES_MS) {
      avisoVisivel.value = true;
      segundosRestantes.value = Math.ceil(restante / 1000);
    }
  }

  onMounted(() => {
    for (const evento of EVENTOS) window.addEventListener(evento, registrarAtividade, { passive: true });
    intervalo = window.setInterval(verificar, 1000);
  });

  onBeforeUnmount(() => {
    for (const evento of EVENTOS) window.removeEventListener(evento, registrarAtividade);
    window.clearInterval(intervalo);
  });

  return { avisoVisivel, segundosRestantes, continuar };
}
