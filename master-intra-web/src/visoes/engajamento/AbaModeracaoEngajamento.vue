<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Check, X } from 'lucide-vue-next';
import { DecisaoModeracao } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  listarClassificados,
  listarComunidades,
  listarReconhecimentos,
  moderarRecursoEngajamento,
  type TipoRecursoModeracaoEngajamento,
} from '@/servicos/engajamento';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

interface ItemModeracao {
  readonly tipo: TipoRecursoModeracaoEngajamento;
  readonly id: number;
  readonly titulo: string;
  readonly autor: string;
}

/** RF-ENG-06: Moderação unificada dos recursos de engajamento. */
const t = useMensagens();
const tm = t.engajamento.moderacao;
const toast = useToastStore();

const itens = ref<ItemModeracao[]>([]);
const carregando = ref(true);
const motivo = ref('Revisão de conformidade');

async function carregar(): Promise<void> {
  carregando.value = true;
  try {
    const [recs, clas, coms] = await Promise.all([
      listarReconhecimentos(1),
      listarClassificados({ pagina: 1 }),
      listarComunidades(1),
    ]);
    const lista: ItemModeracao[] = [];
    for (const r of recs.itens) {
      lista.push({ tipo: 'RECONHECIMENTO', id: r.id, titulo: `${r.valor_empresa}: ${r.mensagem.slice(0, 60)}`, autor: r.remetente.nome });
    }
    for (const c of clas.itens) {
      lista.push({ tipo: 'CLASSIFICADO', id: c.id, titulo: c.titulo, autor: c.autor.nome });
    }
    for (const co of coms.itens) {
      lista.push({ tipo: 'COMUNIDADE', id: co.id, titulo: co.nome, autor: `Comunidade #${co.id}` });
    }
    itens.value = lista;
  } finally {
    carregando.value = false;
  }
}

async function decidir(item: ItemModeracao, decisao: DecisaoModeracao): Promise<void> {
  const textoMotivo = motivo.value.trim();
  if (textoMotivo.length < 3) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  try {
    await moderarRecursoEngajamento(item.tipo, item.id, { decisao, motivo: textoMotivo });
    toast.sucesso(t.comum.salvo);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(carregar);
</script>

<template>
  <section class="space-y-4">
    <h2 class="text-lg font-bold text-texto">{{ tm.titulo }}</h2>
    <CampoTexto v-model="motivo" :rotulo="tm.motivo" obrigatorio />

    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoVazio v-else-if="itens.length === 0" :titulo="tm.vazio" />

    <ul v-else class="divide-y divide-borda rounded-2xl border border-borda bg-superficie">
      <li v-for="item in itens" :key="`${item.tipo}-${item.id}`" class="flex flex-wrap items-center justify-between gap-3 p-4">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-primaria">{{ item.tipo }} · {{ item.autor }}</p>
          <p class="truncate text-sm font-medium text-texto">{{ item.titulo }}</p>
        </div>
        <div class="flex gap-2">
          <BotaoBase variante="secundario" tamanho="sm" :icone="Check" @click="decidir(item, DecisaoModeracao.MANTER)">
            {{ tm.aprovar }}
          </BotaoBase>
          <BotaoBase variante="perigo" tamanho="sm" :icone="X" @click="decidir(item, DecisaoModeracao.REMOVER)">
            {{ tm.reprovar }}
          </BotaoBase>
        </div>
      </li>
    </ul>
  </section>
</template>
