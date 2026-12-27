<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Lightbulb, MessageSquare, Plus, ThumbsUp } from 'lucide-vue-next';
import {
  OrdemIdeias,
  SituacaoCampanha,
  type CampanhaDetalheDto,
  type IdeiaResumoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarCampanha, encerrarCampanha, listarIdeias } from '@/servicos/ideias';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';
import ModalEnviarIdeia from '@/visoes/ideias/ModalEnviarIdeia.vue';

const t = useMensagens();
const ti = t.ideias;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();
const toast = useToastStore();

const idCampanha = computed(() => Number(rota.params['id']));
const campanha = ref<CampanhaDetalheDto | null>(null);
const ideias = shallowRef<readonly IdeiaResumoDto[]>([]);
const ordem = ref<OrdemIdeias>(OrdemIdeias.RECENTES);
const carregando = ref(true);
const erro = ref<string | null>(null);
const modalEnviarAberto = ref(false);

const envioHabilitado = computed(() => Boolean(campanha.value && campanha.value.situacao === SituacaoCampanha.ABERTA && campanha.value.pode_enviar));

const opcoesOrdem = [
  { valor: OrdemIdeias.RECENTES, rotulo: ti.ordem.RECENTES },
  { valor: OrdemIdeias.MAIS_VOTADAS, rotulo: ti.ordem.MAIS_VOTADAS },
];

async function carregar(): Promise<void> {
  if (!Number.isInteger(idCampanha.value) || idCampanha.value <= 0) {
    await roteador.replace({ name: 'nao-encontrado' });
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    campanha.value = await buscarCampanha(idCampanha.value);
    ideias.value = (await listarIdeias({ campanha_id: idCampanha.value, ordem: ordem.value, por_pagina: 30 })).itens;
  } catch (e) {
    const det = extrairErro(e);
    if (det.status === 404) {
      await roteador.replace({ name: 'nao-encontrado' });
      return;
    }
    erro.value = det.mensagem;
  } finally {
    carregando.value = false;
  }
}

watch([idCampanha, ordem], () => void carregar(), { immediate: true });

async function encerrar(): Promise<void> {
  if (!campanha.value) return;
  try {
    campanha.value = await encerrarCampanha(campanha.value.id);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="campanha?.titulo ?? ti.titulo"
    :migalhas="[{ rotulo: ti.titulo, para: '/ideias' }, { rotulo: campanha?.titulo ?? t.comum.detalhes }]"
  >
    <template v-if="campanha" #acoes>
      <BotaoBase
        v-if="auth.pode('IDE', 'CRIAR')"
        :icone="Plus"
        :desabilitado="!envioHabilitado"
        :title="!envioHabilitado ? ti.envioBloqueado : undefined"
        @click="modalEnviarAberto = true"
      >
        {{ ti.enviarIdeia }}
      </BotaoBase>
      <BotaoBase v-if="campanha.pode_gerenciar && campanha.situacao === SituacaoCampanha.ABERTA" variante="secundario" @click="encerrar">
        {{ ti.encerrarCampanha }}
      </BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <div v-else-if="campanha" class="space-y-5">
      <div class="superficie space-y-3 p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <EtiquetaStatus :texto="ti.situacaoCampanha[campanha.situacao]" :tom="campanha.situacao === 'ABERTA' ? 'sucesso' : campanha.situacao === 'AGENDADA' ? 'alerta' : 'neutro'" />
          <span class="numeros text-xs text-texto-apagado">{{ formatarData(campanha.inicio_em) }} – {{ formatarData(campanha.termino_em) }}</span>
        </div>
        <p v-if="!envioHabilitado" class="rounded-lg bg-canvas px-3 py-2 text-xs text-texto-secundario">{{ ti.envioBloqueado }}</p>
        <div v-if="campanha.descricao_html" class="conteudo-rico" v-html="campanha.descricao_html" />
        <p v-if="campanha.premiacao" class="text-sm text-texto-secundario"><strong>{{ ti.campos.premiacao }}:</strong> {{ campanha.premiacao }}</p>
      </div>

      <div class="flex items-center justify-between">
        <h2 class="text-base font-semibold text-texto">{{ ti.ideiasContagem(ideias.length) }}</h2>
        <ControleSegmentado v-model="ordem" :opcoes="opcoesOrdem" :rotulo="ti.titulo" />
      </div>

      <EstadoVazio v-if="ideias.length === 0" :titulo="ti.vazioIdeias" :icone="Lightbulb" />
      <div v-else class="space-y-3">
        <article v-for="id in ideias" :key="id.id" class="superficie flex flex-wrap items-center justify-between gap-3 p-4">
          <div class="min-w-0">
            <RouterLink :to="{ name: 'ideia-detalhe', params: { id: id.id } }" class="font-semibold text-texto hover:text-primaria">
              {{ id.titulo }}
            </RouterLink>
            <p class="mt-0.5 text-xs text-texto-apagado">
              {{ id.anonima || !id.autor ? ti.anonima : id.autor.nome }} · {{ formatarData(id.criado_em) }}
            </p>
          </div>
          <div class="flex items-center gap-3 text-xs">
            <span class="numeros flex items-center gap-1 text-texto-secundario"><ThumbsUp class="h-3.5 w-3.5" aria-hidden="true" />{{ id.total_votos }}</span>
            <span class="numeros flex items-center gap-1 text-texto-secundario"><MessageSquare class="h-3.5 w-3.5" aria-hidden="true" />{{ id.total_comentarios }}</span>
            <EtiquetaStatus :texto="ti.situacaoIdeia[id.situacao]" :tom="id.situacao === 'RECUSADA' ? 'perigo' : id.situacao === 'PREMIADA' || id.situacao === 'APROVADA' || id.situacao === 'IMPLANTADA' ? 'sucesso' : 'info'" />
          </div>
        </article>
      </div>
    </div>

    <ModalEnviarIdeia
      v-if="campanha"
      :aberto="modalEnviarAberto"
      :campanha-id="campanha.id"
      :aceita-anonimo="campanha.aceita_anonimo"
      @fechar="modalEnviarAberto = false"
      @enviada="modalEnviarAberto = false; void carregar()"
    />
  </LayoutModulo>
</template>
