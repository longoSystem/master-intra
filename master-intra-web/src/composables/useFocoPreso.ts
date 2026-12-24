import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue';

const SELETOR_FOCAVEL =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

export function elementosFocaveis(raiz: HTMLElement): HTMLElement[] {
  return Array.from(raiz.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)).filter((el) => !el.hasAttribute('inert'));
}

/**
 * Foco preso em diálogos (WCAG 2.2): Tab circula dentro do conteiner, Esc fecha
 * e o foco volta ao gatilho ao fechar.
 */
export function useFocoPreso(conteiner: Ref<HTMLElement | null>, aberto: Ref<boolean>, aoEscapar: () => void): void {
  let gatilho: HTMLElement | null = null;

  function aoTeclar(evento: KeyboardEvent): void {
    const raiz = conteiner.value;
    if (!raiz) return;
    if (evento.key === 'Escape') {
      evento.stopPropagation();
      aoEscapar();
      return;
    }
    if (evento.key !== 'Tab') return;
    const focaveis = elementosFocaveis(raiz);
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (!primeiro || !ultimo) {
      evento.preventDefault();
      raiz.focus();
      return;
    }
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  watch(
    aberto,
    async (valor) => {
      if (valor) {
        gatilho = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        document.addEventListener('keydown', aoTeclar);
        await nextTick();
        const raiz = conteiner.value;
        if (raiz) (raiz.querySelector<HTMLElement>('[data-foco-inicial]') ?? elementosFocaveis(raiz)[0] ?? raiz).focus();
      } else {
        document.removeEventListener('keydown', aoTeclar);
        gatilho?.focus();
        gatilho = null;
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(() => document.removeEventListener('keydown', aoTeclar));
}
