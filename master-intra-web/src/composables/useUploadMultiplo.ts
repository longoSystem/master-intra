import { computed, ref } from 'vue';
import type { AnexoDto } from '@master-intra/contratos';
import { enviarAnexo } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';

export type EstadoItemUpload = 'pendente' | 'enviando' | 'concluida' | 'falhou';

export interface ItemUploadMultiplo {
  readonly chave: string;
  readonly arquivo: File;
  readonly estado: EstadoItemUpload;
  readonly anexoId: number | null;
  readonly erro: string | null;
}

/**
 * RF-GAL-08 / RF-EVE-05: fila de envio múltiplo com progresso por arquivo e
 * reenvio apenas dos itens que falharam.
 */
export function useUploadMultiplo(enviarArquivo: (arquivo: File) => Promise<AnexoDto> = enviarAnexo) {
  const itens = ref<readonly ItemUploadMultiplo[]>([]);
  const processando = ref(false);
  let sequencia = 0;

  const total = computed(() => itens.value.length);
  const concluidas = computed(() => itens.value.filter((i) => i.estado === 'concluida').length);
  const falhas = computed(() => itens.value.filter((i) => i.estado === 'falhou').length);
  const percentual = computed(() => (total.value === 0 ? 0 : Math.round(((concluidas.value + falhas.value) / total.value) * 100)));
  const anexoIdsConcluidos = computed(() => itens.value.map((i) => i.anexoId).filter((id): id is number => id !== null));

  function atualizar(chave: string, patch: Partial<Omit<ItemUploadMultiplo, 'chave' | 'arquivo'>>): void {
    itens.value = itens.value.map((item) => (item.chave === chave ? { ...item, ...patch } : item));
  }

  async function processarFila(chavesAlvo?: readonly string[]): Promise<number[]> {
    processando.value = true;
    const novosIds: number[] = [];
    try {
      const lista = itens.value.filter((item) =>
        chavesAlvo ? chavesAlvo.includes(item.chave) : item.estado === 'pendente',
      );
      for (const item of lista) {
        atualizar(item.chave, { estado: 'enviando', erro: null });
        try {
          const anexo = await enviarArquivo(item.arquivo);
          atualizar(item.chave, { estado: 'concluida', anexoId: anexo.id, erro: null });
          novosIds.push(anexo.id);
        } catch (e) {
          atualizar(item.chave, { estado: 'falhou', erro: extrairErro(e).mensagem });
        }
      }
      return novosIds;
    } finally {
      processando.value = false;
    }
  }

  async function adicionarArquivos(arquivos: readonly File[]): Promise<number[]> {
    const novos: ItemUploadMultiplo[] = arquivos.map((arquivo) => ({
      chave: `${++sequencia}-${arquivo.name}`,
      arquivo,
      estado: 'pendente',
      anexoId: null,
      erro: null,
    }));
    itens.value = [...itens.value, ...novos];
    return processarFila(novos.map((n) => n.chave));
  }

  async function reenviarFalhas(): Promise<number[]> {
    const chaves = itens.value.filter((i) => i.estado === 'falhou').map((i) => i.chave);
    if (chaves.length === 0) return [];
    return processarFila(chaves);
  }

  function removerItem(chave: string): void {
    itens.value = itens.value.filter((i) => i.chave !== chave);
  }

  function limpar(): void {
    itens.value = [];
  }

  return {
    itens,
    processando,
    total,
    concluidas,
    falhas,
    percentual,
    anexoIdsConcluidos,
    adicionarArquivos,
    reenviarFalhas,
    removerItem,
    limpar,
  };
}
