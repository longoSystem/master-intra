import { computed, ref } from 'vue';
import type { PublicacaoDto } from '@master-intra/contratos';
import { buscarFeed } from '@/servicos/social';
import { extrairErro } from '@/servicos/erros';

/** RF-SOC-04: feed cronológico por cursor (fixadas no topo) com carregamento contínuo. */
export function useFeed(opcoes: { limite?: number; usuarioId?: () => number | undefined } = {}) {
  const limite = opcoes.limite ?? 10;
  const fixadas = ref<PublicacaoDto[]>([]);
  const itens = ref<PublicacaoDto[]>([]);
  const cursor = ref<string | null>(null);
  const carregando = ref(false);
  const carregandoMais = ref(false);
  const erro = ref(false);
  const erroMais = ref<string | null>(null);

  const vazio = computed(() => fixadas.value.length === 0 && itens.value.length === 0);
  const temMais = computed(() => cursor.value !== null);

  /** Descarta respostas de uma carga anterior (ex.: troca de perfil). */
  let sequencia = 0;

  async function carregar(): Promise<void> {
    const atual = ++sequencia;
    carregando.value = true;
    erro.value = false;
    try {
      const feed = await buscarFeed(undefined, limite, opcoes.usuarioId?.());
      if (atual !== sequencia) return;
      fixadas.value = feed.fixadas;
      itens.value = feed.itens.filter((p) => !feed.fixadas.some((f) => f.id === p.id));
      cursor.value = feed.proximo_cursor;
    } catch {
      if (atual === sequencia) erro.value = true;
    } finally {
      if (atual === sequencia) carregando.value = false;
    }
  }

  async function carregarMais(): Promise<void> {
    if (!cursor.value || carregandoMais.value) return;
    const atual = sequencia;
    carregandoMais.value = true;
    erroMais.value = null;
    try {
      const feed = await buscarFeed(cursor.value, limite, opcoes.usuarioId?.());
      if (atual !== sequencia) return;
      const ids = new Set([...fixadas.value, ...itens.value].map((p) => p.id));
      itens.value = [...itens.value, ...feed.itens.filter((p) => !ids.has(p.id))];
      cursor.value = feed.proximo_cursor;
    } catch (e) {
      if (atual === sequencia) erroMais.value = extrairErro(e).mensagem;
    } finally {
      carregandoMais.value = false;
    }
  }

  /** Publicação nova entra no topo só se já estiver publicada (agendadas aparecem na data). */
  function inserir(pub: PublicacaoDto): void {
    if (pub.publicado_em !== null && !pub.agendada) itens.value = [pub, ...itens.value];
  }

  function substituir(pub: PublicacaoDto): void {
    const fixada = pub.fixada_ate !== null && new Date(pub.fixada_ate).getTime() > Date.now();
    const semEla = (l: PublicacaoDto[]): PublicacaoDto[] => l.filter((p) => p.id !== pub.id);
    if (pub.moderacao === 'REMOVIDA') {
      remover(pub.id);
      return;
    }
    const estavaFixada = fixadas.value.some((p) => p.id === pub.id);
    if (fixada === estavaFixada) {
      fixadas.value = fixadas.value.map((p) => (p.id === pub.id ? pub : p));
      itens.value = itens.value.map((p) => (p.id === pub.id ? pub : p));
    } else if (fixada) {
      itens.value = semEla(itens.value);
      fixadas.value = [pub, ...fixadas.value];
    } else {
      fixadas.value = semEla(fixadas.value);
      itens.value = [pub, ...itens.value].sort((a, b) => (b.publicado_em ?? '').localeCompare(a.publicado_em ?? ''));
    }
  }

  function remover(id: number): void {
    fixadas.value = fixadas.value.filter((p) => p.id !== id);
    itens.value = itens.value.filter((p) => p.id !== id);
  }

  return { fixadas, itens, cursor, carregando, carregandoMais, erro, erroMais, vazio, temMais, carregar, carregarMais, inserir, substituir, remover };
}
