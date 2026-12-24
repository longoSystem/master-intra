import { computed, ref, shallowRef, watch } from 'vue';
import { Ban, Pencil, RotateCcw, Trash2 } from 'lucide-vue-next';
import type { PaginacaoMeta } from '@master-intra/contratos';
import type { AcaoMenu } from '@/componentes/MenuAcoes.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { alternarEstrutura, excluirEstrutura, listarEstrutura, type DtoEstrutura, type EntidadeEstrutura } from '@/servicos/estrutura';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

/** Texto de formulário → valor aceito pelos contratos (vazio vira null). */
export function textoOuNulo(valor: string): string | null {
  const limpo = valor.trim();
  return limpo ? limpo : null;
}

/** Erros de validação Zod → mapa campo → mensagem genérica de campo obrigatório/inválido. */
export function mapaErros(issues: readonly { path: readonly (string | number)[] }[], mensagem: string): Record<string, string> {
  return Object.fromEntries(issues.map((i) => [String(i.path[0] ?? ''), mensagem]));
}

/** RF-EST-01..07: listagem paginada, busca, inativação/reativação e exclusão de um cadastro da estrutura. */
export function useCadastroEstrutura<E extends EntidadeEstrutura>(
  entidade: E,
  opcoes: { readonly porPagina?: number; readonly recarregar?: () => Promise<void> } = {},
) {
  const porPagina = opcoes.porPagina ?? 20;
  const t = useMensagens();
  const tc = t.estrutura.comum;
  const toast = useToastStore();
  const auth = useAuthStore();
  const podeGerenciar = computed(() => auth.pode('EST', 'GERENCIAR'));

  const busca = ref('');
  const incluirInativos = ref(false);
  const pagina = ref(1);
  const itens = shallowRef<readonly DtoEstrutura<E>[]>([]);
  const paginacao = ref<PaginacaoMeta | null>(null);
  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const excluindo = shallowRef<DtoEstrutura<E> | null>(null);
  const processando = ref(false);

  async function carregar(): Promise<void> {
    carregando.value = true;
    erro.value = null;
    try {
      const r = await listarEstrutura(entidade, { pagina: pagina.value, busca: busca.value, incluirInativos: incluirInativos.value, porPagina });
      itens.value = r.itens;
      paginacao.value = r.paginacao;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }

  function irPara(p: number): void {
    pagina.value = p;
    void carregar();
  }

  let espera: ReturnType<typeof setTimeout> | undefined;
  watch(busca, () => {
    clearTimeout(espera);
    espera = setTimeout(() => irPara(1), 300);
  });
  watch(incluirInativos, () => irPara(1));

  async function alternar(item: DtoEstrutura<E>): Promise<void> {
    try {
      await alternarEstrutura(entidade, item.id, !item.ativo);
      toast.sucesso(tc.alternado);
      await (opcoes.recarregar ?? carregar)();
    } catch (e) {
      toast.erro(extrairErro(e).mensagem);
    }
  }

  async function confirmarExclusao(): Promise<void> {
    const alvo = excluindo.value;
    if (!alvo) return;
    processando.value = true;
    try {
      await excluirEstrutura(entidade, alvo.id);
      toast.sucesso(tc.excluido);
      excluindo.value = null;
      await (opcoes.recarregar ?? carregar)();
    } catch (e) {
      toast.erro(extrairErro(e).mensagem);
    } finally {
      processando.value = false;
    }
  }

  /** Ações padrão da linha; `extras` entram logo após "Editar". */
  function acoes(item: DtoEstrutura<E>, editar: () => void, extras: readonly AcaoMenu[] = []): AcaoMenu[] {
    return [
      { rotulo: tc.editar, icone: Pencil, executar: editar },
      ...extras,
      item.ativo
        ? { rotulo: tc.inativar, icone: Ban, executar: () => void alternar(item) }
        : { rotulo: tc.reativar, icone: RotateCcw, executar: () => void alternar(item) },
      { rotulo: tc.excluir, icone: Trash2, perigo: true, executar: () => { excluindo.value = item; } },
    ];
  }

  return { podeGerenciar, busca, incluirInativos, pagina, itens, paginacao, carregando, erro, excluindo, processando, carregar, irPara, alternar, confirmarExclusao, acoes };
}
