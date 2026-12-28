import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  StatusPresencaChat,
  TipoEventoChatWs,
  type ConversaResumoDto,
  type EnviarMensagemEntrada,
  type EventoChatWs,
  type MensagemChatDto,
} from '@master-intra/contratos';
import {
  apagarMensagem,
  atualizarPresenca,
  buscarMensagens,
  confirmarEntrega,
  confirmarLeitura,
  detalharConversa,
  enviarMensagem,
  listarConversas,
  listarMensagens,
} from '@/servicos/chat';
import { useAuthStore } from '@/stores/auth';

export const useChatStore = defineStore('chat', () => {
  const conversas = ref<ConversaResumoDto[]>([]);
  const conversaAtivaId = ref<number | null>(null);
  const mensagensPorConversa = ref<Record<number, MensagemChatDto[]>>({});
  const carregandoConversas = ref(false);
  const carregandoMensagens = ref(false);
  const erroConversas = ref(false);
  const minhaPresenca = ref<StatusPresencaChat>(StatusPresencaChat.ONLINE);
  const anuncioAcessivel = ref('');

  const conversaAtiva = computed(
    () => conversas.value.find((c) => c.id === conversaAtivaId.value) ?? null,
  );
  const mensagensAtivas = computed<MensagemChatDto[]>(() =>
    conversaAtivaId.value ? (mensagensPorConversa.value[conversaAtivaId.value] ?? []) : [],
  );

  function mesclarMensagens(conversaId: number, novas: readonly MensagemChatDto[]): void {
    const atuais = mensagensPorConversa.value[conversaId] ?? [];
    const mapa = new Map<number, MensagemChatDto>();
    for (const m of atuais) mapa.set(m.id, m);
    for (const m of novas) mapa.set(m.id, m);
    mensagensPorConversa.value[conversaId] = [...mapa.values()].sort((a, b) => a.id - b.id);
  }

  async function carregarConversas(): Promise<void> {
    carregandoConversas.value = true;
    erroConversas.value = false;
    try {
      const res = await listarConversas(1, 50);
      conversas.value = res.itens;
    } catch {
      erroConversas.value = true;
    } finally {
      carregandoConversas.value = false;
    }
  }

  async function selecionarConversa(id: number): Promise<void> {
    conversaAtivaId.value = id;
    carregandoMensagens.value = true;
    try {
      const [conv, msgs] = await Promise.all([detalharConversa(id), listarMensagens(id, { pagina: 1, porPagina: 50 })]);
      const idx = conversas.value.findIndex((c) => c.id === id);
      if (idx >= 0) conversas.value[idx] = conv;
      else conversas.value.unshift(conv);

      mesclarMensagens(id, msgs.itens);
      const ultima = msgs.itens[msgs.itens.length - 1];
      if (ultima) {
        await confirmarLeitura(id, { ate_mensagem_id: ultima.id });
        const item = conversas.value.find((c) => c.id === id);
        if (item) item.nao_lidas = 0;
      }
    } finally {
      carregandoMensagens.value = false;
    }
  }

  async function sincronizarPolling(): Promise<void> {
    await carregarConversas();
    const id = conversaAtivaId.value;
    if (!id) return;
    const atuais = mensagensPorConversa.value[id] ?? [];
    const ultimoId = atuais.length > 0 ? atuais[atuais.length - 1]?.id : undefined;
    const res = await listarMensagens(id, { pagina: 1, porPagina: 50, aposId: ultimoId });
    if (res.itens.length > 0) {
      mesclarMensagens(id, res.itens);
      const ultima = res.itens[res.itens.length - 1];
      if (ultima) {
        anuncioAcessivel.value = `Nova mensagem de ${ultima.autor.nome}`;
        void confirmarLeitura(id, { ate_mensagem_id: ultima.id });
      }
    }
  }

  async function enviar(entrada: EnviarMensagemEntrada): Promise<MensagemChatDto | null> {
    const id = conversaAtivaId.value;
    if (!id) return null;
    const criada = await enviarMensagem(id, entrada);
    mesclarMensagens(id, [criada]);
    const conv = conversas.value.find((c) => c.id === id);
    if (conv) conv.ultima_mensagem_em = criada.criado_em;
    return criada;
  }

  async function removerMensagem(mensagemId: number): Promise<void> {
    const id = conversaAtivaId.value;
    if (!id) return;
    const atualizada = await apagarMensagem(id, mensagemId);
    mesclarMensagens(id, [atualizada]);
  }

  async function alterarMinhaPresenca(status: StatusPresencaChat): Promise<void> {
    const res = await atualizarPresenca({ status });
    minhaPresenca.value = res.status;
  }

  async function buscarNoHistorico(termo: string): Promise<MensagemChatDto[]> {
    const res = await buscarMensagens(termo, conversaAtivaId.value ?? undefined, 1);
    return res.itens;
  }

  function aplicarEventoWs(evento: EventoChatWs): void {
    const auth = useAuthStore();
    if (evento.tipo === TipoEventoChatWs.MENSAGEM_ENVIADA) {
      mesclarMensagens(evento.conversa_id, [evento.mensagem]);
      const conv = conversas.value.find((c) => c.id === evento.conversa_id);
      if (conv) {
        conv.ultima_mensagem_em = evento.mensagem.criado_em;
        if (conversaAtivaId.value !== evento.conversa_id && evento.mensagem.autor.id !== auth.usuario?.id) {
          conv.nao_lidas += 1;
        }
      }
      if (evento.mensagem.autor.id !== auth.usuario?.id) {
        anuncioAcessivel.value = `Nova mensagem de ${evento.mensagem.autor.nome}`;
        void confirmarEntrega(evento.conversa_id, evento.mensagem.id);
        if (conversaAtivaId.value === evento.conversa_id) {
          void confirmarLeitura(evento.conversa_id, { ate_mensagem_id: evento.mensagem.id });
        }
      }
    } else if (evento.tipo === TipoEventoChatWs.MENSAGEM_REMOVIDA) {
      const lista = mensagensPorConversa.value[evento.conversa_id];
      if (lista) {
        const msg = lista.find((m) => m.id === evento.mensagem_id);
        if (msg) {
          msg.removida = true;
          msg.conteudo_texto = null;
          msg.removida_em = evento.removida_em;
        }
      }
    } else if (evento.tipo === TipoEventoChatWs.MENSAGEM_ENTREGUE) {
      const lista = mensagensPorConversa.value[evento.conversa_id];
      const msg = lista?.find((m) => m.id === evento.mensagem_id);
      if (msg) {
        const rec = msg.recibos.find((r) => r.usuario_id === evento.usuario_id);
        if (rec) rec.entregue_em = evento.entregue_em;
        else msg.recibos.push({ usuario_id: evento.usuario_id, entregue_em: evento.entregue_em, lida_em: null });
      }
    } else if (evento.tipo === TipoEventoChatWs.MENSAGEM_LIDA) {
      const lista = mensagensPorConversa.value[evento.conversa_id];
      if (lista) {
        for (const msg of lista) {
          if (msg.id <= evento.ate_mensagem_id) {
            const rec = msg.recibos.find((r) => r.usuario_id === evento.usuario_id);
            if (rec) rec.lida_em = evento.lida_em;
            else msg.recibos.push({ usuario_id: evento.usuario_id, entregue_em: evento.lida_em, lida_em: evento.lida_em });
          }
        }
      }
    } else if (evento.tipo === TipoEventoChatWs.PRESENCA_ATUALIZADA) {
      for (const conv of conversas.value) {
        const part = conv.participantes.find((p) => p.usuario.id === evento.usuario_id);
        if (part) part.presenca = evento.status;
      }
    } else if (evento.tipo === TipoEventoChatWs.PARTICIPANTE_ALTERADO) {
      void carregarConversas();
      if (conversaAtivaId.value === evento.conversa_id) {
        void detalharConversa(evento.conversa_id).then((c) => {
          const idx = conversas.value.findIndex((x) => x.id === c.id);
          if (idx >= 0) conversas.value[idx] = c;
        });
      }
    }
  }

  return {
    conversas,
    conversaAtivaId,
    conversaAtiva,
    mensagensPorConversa,
    mensagensAtivas,
    carregandoConversas,
    carregandoMensagens,
    erroConversas,
    minhaPresenca,
    anuncioAcessivel,
    carregarConversas,
    selecionarConversa,
    sincronizarPolling,
    enviar,
    removerMensagem,
    alterarMinhaPresenca,
    buscarNoHistorico,
    aplicarEventoWs,
  };
});
