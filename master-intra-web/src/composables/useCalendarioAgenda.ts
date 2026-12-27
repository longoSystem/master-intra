import { computed, ref } from 'vue';
import type { FeriadoDto, IntervaloAgendaQuery, OcorrenciaDto } from '@master-intra/contratos';

export type VisaoCalendario = 'semana' | 'dia' | 'mes' | 'lista';

const DIA_MS = 86_400_000;

export function inicioDoDia(data: Date): Date {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate(), 0, 0, 0, 0);
}

export function somarDias(data: Date, dias: number): Date {
  const copia = new Date(data.getTime());
  copia.setDate(copia.getDate() + dias);
  return copia;
}

export function chaveDiaLocal(data: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
}

export function inicioDaSemana(data: Date): Date {
  const d = inicioDoDia(data);
  return somarDias(d, -d.getDay());
}

/**
 * RF-AGE-01/02/08: estado de navegação, intervalo [de, ate), dias visíveis,
 * feriados e navegação por teclado do calendário da Agenda.
 */
export function useCalendarioAgenda(dataInicial: Date = new Date()) {
  const visao = ref<VisaoCalendario>('semana');
  const ancora = ref<Date>(inicioDoDia(dataInicial));
  const diaFocado = ref<string>(chaveDiaLocal(dataInicial));

  const intervalo = computed<IntervaloAgendaQuery>(() => {
    const base = inicioDoDia(ancora.value);
    if (visao.value === 'dia') {
      return { de: base.toISOString(), ate: somarDias(base, 1).toISOString() };
    }
    if (visao.value === 'mes') {
      const primeiro = new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0, 0);
      const fim = new Date(base.getFullYear(), base.getMonth() + 1, 1, 0, 0, 0, 0);
      return { de: primeiro.toISOString(), ate: fim.toISOString() };
    }
    if (visao.value === 'lista') {
      return { de: base.toISOString(), ate: somarDias(base, 30).toISOString() };
    }
    const dom = inicioDaSemana(base);
    return { de: dom.toISOString(), ate: somarDias(dom, 7).toISOString() };
  });

  const diasVisiveis = computed<readonly Date[]>(() => {
    const base = inicioDoDia(ancora.value);
    if (visao.value === 'dia') return [base];
    if (visao.value === 'mes') {
      const primeiro = new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0, 0);
      const gradeInicio = inicioDaSemana(primeiro);
      const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0, 0, 0, 0, 0);
      const total = Math.ceil((ultimo.getTime() - gradeInicio.getTime()) / DIA_MS) + (7 - ultimo.getDay());
      return Array.from({ length: Math.max(total, 35) }, (_, i) => somarDias(gradeInicio, i));
    }
    const dom = inicioDaSemana(base);
    return Array.from({ length: 7 }, (_, i) => somarDias(dom, i));
  });

  const tituloPeriodo = computed(() => {
    const d = ancora.value;
    if (visao.value === 'dia') {
      return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
    }
    if (visao.value === 'mes') {
      return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(d);
    }
    if (visao.value === 'lista') {
      return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
    }
    const ini = inicioDaSemana(d);
    const fim = somarDias(ini, 6);
    const fmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
    return `${fmt.format(ini)} – ${fmt.format(fim)} · ${fim.getFullYear()}`;
  });

  function irHoje(hoje: Date = new Date()): void {
    ancora.value = inicioDoDia(hoje);
    diaFocado.value = chaveDiaLocal(hoje);
  }

  function navegar(direcao: -1 | 1): void {
    const d = ancora.value;
    if (visao.value === 'dia') {
      ancora.value = somarDias(d, direcao);
    } else if (visao.value === 'mes') {
      ancora.value = new Date(d.getFullYear(), d.getMonth() + direcao, 1, 0, 0, 0, 0);
    } else if (visao.value === 'lista') {
      ancora.value = somarDias(d, direcao * 30);
    } else {
      ancora.value = somarDias(d, direcao * 7);
    }
    diaFocado.value = chaveDiaLocal(ancora.value);
  }

  function moverFocoTeclado(tecla: string): string | null {
    const partes = diaFocado.value.split('-').map(Number);
    const ano = partes[0] ?? ancora.value.getFullYear();
    const mes = (partes[1] ?? ancora.value.getMonth() + 1) - 1;
    const dia = partes[2] ?? ancora.value.getDate();
    const atual = new Date(ano, mes, dia, 0, 0, 0, 0);
    const deltas: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (tecla === 'Home') {
      const dom = inicioDaSemana(atual);
      diaFocado.value = chaveDiaLocal(dom);
      return diaFocado.value;
    }
    if (tecla === 'End') {
      const sab = somarDias(inicioDaSemana(atual), 6);
      diaFocado.value = chaveDiaLocal(sab);
      return diaFocado.value;
    }
    const delta = deltas[tecla];
    if (delta === undefined) return null;
    const novo = somarDias(atual, delta);
    diaFocado.value = chaveDiaLocal(novo);
    return diaFocado.value;
  }

  function ocorrenciasDoDia(ocorrencias: readonly OcorrenciaDto[], chaveDia: string): OcorrenciaDto[] {
    return ocorrencias.filter((o) => {
      const ini = chaveDiaLocal(new Date(o.inicio_em));
      const fim = chaveDiaLocal(new Date(Math.max(new Date(o.termino_em).getTime() - 1, new Date(o.inicio_em).getTime())));
      return chaveDia >= ini && chaveDia <= fim;
    });
  }

  function feriadosDoDia(feriados: readonly FeriadoDto[], chaveDia: string): FeriadoDto[] {
    const mmdd = chaveDia.slice(5);
    return feriados.filter((f) => (f.recorrente_anual ? f.data.slice(5) === mmdd : f.data === chaveDia));
  }

  return {
    visao,
    ancora,
    diaFocado,
    intervalo,
    diasVisiveis,
    tituloPeriodo,
    irHoje,
    navegar,
    moverFocoTeclado,
    ocorrenciasDoDia,
    feriadosDoDia,
  };
}
