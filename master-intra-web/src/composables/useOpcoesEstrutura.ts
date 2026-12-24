import { ref } from 'vue';
import { listarEstrutura } from '@/servicos/estrutura';

export interface OpcaoEstrutura {
  valor: number;
  rotulo: string;
}

/** Opções ativas de unidade, departamento e cargo para seletores (até 100 de cada). */
export function useOpcoesEstrutura() {
  const unidades = ref<OpcaoEstrutura[]>([]);
  const departamentos = ref<OpcaoEstrutura[]>([]);
  const cargos = ref<OpcaoEstrutura[]>([]);

  async function carregar(): Promise<void> {
    const filtro = { pagina: 1, porPagina: 100 } as const;
    const [u, d, c] = await Promise.all([
      listarEstrutura('unidades', filtro),
      listarEstrutura('departamentos', filtro),
      listarEstrutura('cargos', filtro),
    ]);
    unidades.value = u.itens.map((i) => ({ valor: i.id, rotulo: i.nome }));
    departamentos.value = d.itens.map((i) => ({ valor: i.id, rotulo: i.nome }));
    cargos.value = c.itens.map((i) => ({ valor: i.id, rotulo: i.nome }));
  }

  function nome(lista: readonly OpcaoEstrutura[], id: number | null): string {
    if (id === null) return '–';
    return lista.find((o) => o.valor === id)?.rotulo ?? `#${id}`;
  }

  return { unidades, departamentos, cargos, carregar, nome };
}
