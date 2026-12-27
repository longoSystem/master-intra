<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CheckCircle2, Lock, Plus } from 'lucide-vue-next';
import type { CursoResumoDto, TrilhaDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarCursos, listarTrilhas, salvarTrilha } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const carregando = ref(true);
const erro = ref<string | null>(null);
const trilhas = ref<TrilhaDto[]>([]);
const cursos = ref<CursoResumoDto[]>([]);
const modalAberto = ref(false);

const titulo = ref('');
const descricao = ref('');
const sequencial = ref(true);
const cursosSelecionados = ref<number[]>([]);

const podeGerenciar = computed(() => auth.pode('CAP', 'GERENCIAR'));

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [listaTrilhas, listaCursos] = await Promise.all([listarTrilhas(), listarCursos({ por_pagina: 100 })]);
    trilhas.value = listaTrilhas;
    cursos.value = listaCursos.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function alternarCurso(id: number): void {
  cursosSelecionados.value = cursosSelecionados.value.includes(id)
    ? cursosSelecionados.value.filter((c) => c !== id)
    : [...cursosSelecionados.value, id];
}

async function salvar(): Promise<void> {
  if (titulo.value.trim().length < 3 || cursosSelecionados.value.length === 0) return;
  try {
    const criada = await salvarTrilha(null, {
      titulo: titulo.value.trim(),
      descricao: descricao.value.trim() || null,
      sequencial: sequencial.value,
      ativa: true,
      cursos_ids: cursosSelecionados.value,
    });
    trilhas.value = [...trilhas.value, criada];
    modalAberto.value = false;
    titulo.value = '';
    descricao.value = '';
    cursosSelecionados.value = [];
    toast.sucesso('Trilha criada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.capacitacao.trilhas"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.capacitacao.titulo, para: '/capacitacao' },
      { rotulo: t.capacitacao.trilhas },
    ]"
    :pode-adicionar="podeGerenciar"
    @adicionar="modalAberto = true"
  >
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="trilhas.length === 0" :titulo="t.capacitacao.vazioTrilhas" />

    <div v-else class="space-y-4">
      <section v-for="trilha in trilhas" :key="trilha.id" class="rounded-xl border border-borda bg-superficie p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base font-semibold text-texto">{{ trilha.titulo }}</h2>
            <p v-if="trilha.descricao" class="text-sm text-texto-secundario">{{ trilha.descricao }}</p>
          </div>
          <span class="text-sm font-bold tabular-nums text-primaria">{{ Math.round(trilha.progresso) }}%</span>
        </div>

        <ol class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="(c, idx) in trilha.cursos" :key="c.id">
            <RouterLink
              v-if="c.liberado"
              :to="{ name: 'capacitacao-curso', params: { id: c.id } }"
              class="flex items-center justify-between rounded-lg border border-borda bg-canvas px-3 py-2 text-sm hover:border-primaria"
            >
              <span class="truncate">{{ idx + 1 }}. {{ c.nome }}</span>
              <CheckCircle2 v-if="c.concluido" class="h-4 w-4 shrink-0 text-sucesso" aria-hidden="true" />
            </RouterLink>
            <div v-else class="flex items-center justify-between rounded-lg border border-borda bg-canvas/60 px-3 py-2 text-sm text-texto-apagado">
              <span class="truncate">{{ idx + 1 }}. {{ c.nome }}</span>
              <Lock class="h-4 w-4 shrink-0" aria-hidden="true" />
            </div>
          </li>
        </ol>
      </section>
    </div>

    <ModalBase :aberto="modalAberto" titulo="Nova trilha" @fechar="modalAberto = false">
      <div class="space-y-4">
        <CampoTexto v-model="titulo" rotulo="Título da trilha" obrigatorio />
        <CampoAreaTexto v-model="descricao" rotulo="Descrição" />
        <CaixaSelecao v-model="sequencial" rotulo="Exigir conclusão sequencial dos cursos" />
        <div class="space-y-1.5">
          <p class="rotulo-campo">Cursos da trilha</p>
          <div class="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-borda p-2">
            <label v-for="c in cursos" :key="c.id" class="flex items-center gap-2 text-sm">
              <input type="checkbox" :checked="cursosSelecionados.includes(c.id)" @change="alternarCurso(c.id)" />
              <span>{{ c.nome }}</span>
            </label>
          </div>
        </div>
      </div>
      <template #rodape>
        <BotaoBase variante="fantasma" @click="modalAberto = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :icone="Plus" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
