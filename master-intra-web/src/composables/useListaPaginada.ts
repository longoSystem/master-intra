import { ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import type { PaginacaoMeta } from '@master-intra/contratos';
import { extrairErro } from '@/servicos/erros';
import type { Pagina } from '@/servicos/lgpd';

export interface ListaPaginada<T> {
  readonly itens: ShallowRef<readonly T[]>;
  readonly paginacao: Ref<PaginacaoMeta | null>;
  readonly pagina: Ref<number>;
  readonly carregando: Ref<boolean>;
  readonly erro: Ref<string | null>;
  readonly carregar: () => Promise<void>;
  readonly irPara: (pagina: number) => Promise<void>;
  readonly reiniciar: () => Promise<void>;
}

/** Listagem paginada com estados carregando/erro/vazio sempre disponíveis para a tela. */
export function useListaPaginada<T>(buscar: (pagina: number) => Promise<Pagina<T>>): ListaPaginada<T> {
  const itens = shallowRef<readonly T[]>([]);
  const paginacao = ref<PaginacaoMeta | null>(null);
  const pagina = ref(1);
  const carregando = ref(false);
  const erro = ref<string | null>(null);
  let sequencia = 0;

  async function carregar(): Promise<void> {
    const atual = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await buscar(pagina.value);
      if (atual !== sequencia) return;
      itens.value = resposta.itens;
      paginacao.value = resposta.paginacao;
    } catch (e) {
      if (atual === sequencia) erro.value = extrairErro(e).mensagem;
    } finally {
      if (atual === sequencia) carregando.value = false;
    }
  }

  async function irPara(nova: number): Promise<void> {
    pagina.value = nova;
    await carregar();
  }

  return { itens, paginacao, pagina, carregando, erro, carregar, irPara, reiniciar: () => irPara(1) };
}
