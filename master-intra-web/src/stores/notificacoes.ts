import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { ModuloCodigo, NotificacaoDto } from '@master-intra/contratos';
import * as api from '@/servicos/notificacoes';
import { useLayoutStore } from '@/stores/layout';

/** Central de notificações (RF-NOT-01..03). */
export const useNotificacoesStore = defineStore('notificacoes', () => {
  const recentes = ref<NotificacaoDto[]>([]);
  const naoLidas = ref(0);
  const carregando = ref(false);
  const erro = ref(false);

  function sincronizarContador(total: number): void {
    naoLidas.value = total;
    const layout = useLayoutStore();
    layout.contadores = { ...layout.contadores, notificacoes: total };
  }

  async function carregarRecentes(): Promise<void> {
    carregando.value = true;
    erro.value = false;
    try {
      const lista = await api.listarNotificacoes({ pagina: 1, por_pagina: 8 });
      recentes.value = lista.itens;
      sincronizarContador(lista.nao_lidas);
    } catch {
      erro.value = true;
    } finally {
      carregando.value = false;
    }
  }

  async function marcarLida(id: number): Promise<void> {
    const alvo = recentes.value.find((n) => n.id === id);
    await api.marcarLida(id);
    if (alvo && !alvo.lida) {
      recentes.value = recentes.value.map((n) => (n.id === id ? { ...n, lida: true, lida_em: new Date().toISOString() } : n));
      sincronizarContador(Math.max(naoLidas.value - 1, 0));
    }
  }

  async function marcarTodas(modulo?: ModuloCodigo): Promise<number> {
    const atualizadas = await api.marcarTodas(modulo);
    await carregarRecentes();
    return atualizadas;
  }

  return { recentes, naoLidas, carregando, erro, carregarRecentes, marcarLida, marcarTodas, sincronizarContador };
});
