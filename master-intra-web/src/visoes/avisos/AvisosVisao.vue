<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { BellRing, Check, ChevronRight, SlidersHorizontal } from 'lucide-vue-next';
import { AbaAvisos, type AvisoResumoDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { listarAvisos, vistarAviso } from '@/servicos/avisos';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useLayoutStore } from '@/stores/layout';
import { useToastStore } from '@/stores/toast';
import { FUSO_PADRAO, formatarDataHora } from '@/utils/formatacao';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';
import ModalDetalheAviso from '@/visoes/avisos/ModalDetalheAviso.vue';

/** RF-AVI-01..05: lista com data em calendário, abas Não vistos/Vistos e filtros; vistar só pelo botão. */
const t = useMensagens();
const ta = t.avisos;
const auth = useAuthStore();
const layout = useLayoutStore();
const toast = useToastStore();
const roteador = useRouter();

const aba = ref<AbaAvisos>(AbaAvisos.NAO_VISTOS);
const abas = Object.values(AbaAvisos).map((valor) => ({ valor, rotulo: ta.abas[valor] }));
const abasRef = ref<{ idPainel: (valor: AbaAvisos) => string } | null>(null);
const filtrosAbertos = ref(false);
const de = ref<string | null>(null);
const ate = ref<string | null>(null);
const assunto = ref('');
const criador = ref<PessoaEncontrada | null>(null);
const abertoId = ref<number | null>(null);
const vistando = ref<number | null>(null);
const modalRef = ref<{ marcarVisto: (visto: string) => void } | null>(null);
const temFiltro = computed(() => Boolean(de.value || ate.value || assunto.value.trim() || criador.value));

const lista = useListaPaginada<AvisoResumoDto>((pagina) =>
  listarAvisos({ pagina, aba: aba.value, de: de.value ?? undefined, ate: ate.value ?? undefined, assunto: assunto.value, autorId: criador.value?.id }),
);

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(assunto, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void lista.reiniciar(), 350);
});
watch([aba, de, ate, criador], () => void lista.reiniciar(), { immediate: true });

function limpar(): void {
  de.value = null;
  ate.value = null;
  assunto.value = '';
  criador.value = null;
}

const formatoDia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', timeZone: FUSO_PADRAO });
const formatoMes = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: FUSO_PADRAO });
function calendario(iso: string | null): { dia: string; mes: string } {
  if (!iso) return { dia: '--', mes: '' };
  const d = new Date(iso);
  return { dia: formatoDia.format(d), mes: formatoMes.format(d).replace('.', '') };
}

async function vistar(id: number): Promise<void> {
  vistando.value = id;
  try {
    const visto = await vistarAviso(id);
    modalRef.value?.marcarVisto(visto);
    toast.sucesso(ta.vistado);
    void layout.atualizarContadores();
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    vistando.value = null;
  }
}
</script>

<template>
  <LayoutModulo :titulo="ta.titulo" :subtitulo="ta.subtitulo" :migalhas="[{ rotulo: ta.titulo }]">
    <template v-if="auth.pode('AVI', 'CRIAR')" #acoes>
      <BotaoBase variante="secundario" @click="roteador.push({ name: 'avisos-gestao' })">{{ ta.gestao.menu }}</BotaoBase>
    </template>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="ta.rotuloAbas" class="min-w-0 flex-1" />
      <BotaoBase variante="fantasma" tamanho="sm" :icone="SlidersHorizontal" :aria-expanded="filtrosAbertos" aria-controls="filtros-avisos" @click="filtrosAbertos = !filtrosAbertos">
        {{ ta.filtros }}
      </BotaoBase>
    </div>

    <div v-show="filtrosAbertos" id="filtros-avisos" class="superficie mt-4 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <CampoData v-model="de" :rotulo="ta.de" />
      <CampoData v-model="ate" :rotulo="ta.ate" />
      <CampoTexto v-model="assunto" :rotulo="ta.assunto" tipo="search" :maxlength="150" />
      <BuscaPessoa v-model="criador" :rotulo="ta.criador" :buscar="buscarUsuariosAtivos" />
      <div v-if="temFiltro" class="sm:col-span-2 lg:col-span-4">
        <BotaoBase variante="fantasma" tamanho="sm" @click="limpar">{{ ta.limpar }}</BotaoBase>
      </div>
    </div>

    <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-4 focus:outline-none">
      <EstadoCarregando v-if="lista.carregando.value && !lista.itens.value.length" :linhas="4" />
      <EstadoErro v-else-if="lista.erro.value" :mensagem="lista.erro.value" @tentar="lista.carregar" />
      <EstadoVazio v-else-if="!lista.itens.value.length" :titulo="ta.vazio[aba]" :icone="BellRing" />
      <ul v-else class="flex flex-col gap-3">
        <li v-for="a in lista.itens.value" :key="a.id" class="superficie flex items-stretch gap-3 p-3 sm:gap-4 sm:p-4">
          <div
            class="flex w-14 shrink-0 flex-col items-center justify-center rounded-lg border"
            :class="a.visto_em ? 'border-borda bg-canvas text-texto-secundario' : 'border-primaria/30 bg-primaria-suave text-primaria'"
            aria-hidden="true"
          >
            <span class="text-xl font-bold leading-none tabular-nums">{{ calendario(a.publicado_em).dia }}</span>
            <span class="mt-1 text-xs uppercase">{{ calendario(a.publicado_em).mes }}</span>
          </div>
          <button
            type="button"
            class="group flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-primaria"
            :aria-label="ta.abrir(a.titulo)"
            @click="abertoId = a.id"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium text-texto group-hover:text-primaria">{{ a.titulo }}</span>
              <span class="mt-0.5 block text-sm text-texto-secundario">
                {{ ta.por(a.autor.nome) }} · <span class="tabular-nums">{{ formatarDataHora(a.publicado_em) }}</span>
              </span>
              <span v-if="a.visto_em" class="mt-0.5 flex items-center gap-1 text-xs text-sucesso">
                <Check class="size-3.5" aria-hidden="true" />{{ ta.vistoEm(formatarDataHora(a.visto_em)) }}
              </span>
              <span v-else-if="a.expirado" class="mt-0.5 block text-xs text-texto-apagado">{{ ta.expirado }}</span>
            </span>
            <ChevronRight class="size-4 shrink-0 text-texto-apagado" aria-hidden="true" />
          </button>
          <div v-if="!a.visto_em && !a.expirado" class="flex shrink-0 items-center">
            <BotaoBase variante="secundario" tamanho="sm" :icone="Check" :carregando="vistando === a.id" :aria-label="ta.vistarItem(a.titulo)" @click="vistar(a.id)">
              <span class="hidden sm:inline">{{ ta.vistar }}</span>
            </BotaoBase>
          </div>
        </li>
      </ul>
      <div v-if="lista.paginacao.value && lista.paginacao.value.total > lista.paginacao.value.por_pagina" class="mt-4 flex justify-center gap-2">
        <BotaoBase variante="secundario" tamanho="sm" :desabilitado="lista.pagina.value <= 1" @click="lista.irPara(lista.pagina.value - 1)">{{ t.comum.anterior }}</BotaoBase>
        <BotaoBase
          variante="secundario"
          tamanho="sm"
          :desabilitado="lista.pagina.value * lista.paginacao.value.por_pagina >= lista.paginacao.value.total"
          @click="lista.irPara(lista.pagina.value + 1)"
        >
          {{ t.comum.proxima }}
        </BotaoBase>
      </div>
    </div>

    <ModalDetalheAviso ref="modalRef" :aviso-id="abertoId" :vistando="vistando !== null" @fechar="abertoId = null" @vistar="vistar" />
  </LayoutModulo>
</template>
