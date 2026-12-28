<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowDown, ArrowUp, CheckCircle2, Eye, FileEdit, Globe, Plus, Trash2 } from 'lucide-vue-next';
import {
  TipoBlocoHotsite,
  type BlocoHotsiteEntrada,
  type HotsiteDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { atualizarHotsite, criarHotsite, listarHotsites } from '@/servicos/canais';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

/** RF-CAN-03: Editor de hotsites por blocos com pré-visualização e página própria por slug. */
const t = useMensagens();
const th = t.canais.hotsites;
const auth = useAuthStore();
const toast = useToastStore();

const podeGerenciar = computed(() => auth.pode('CAN', 'GERENCIAR'));
const lista = useListaPaginada<HotsiteDto>((p) => listarHotsites(p));

const modalAberto = ref(false);
const editandoId = ref<number | null>(null);
const titulo = ref('');
const slug = ref('');
const publicado = ref(true);
const blocos = ref<BlocoHotsiteEntrada[]>([]);
const preVisualizando = ref(false);
const salvando = ref(false);

function abrirModal(h: HotsiteDto | null): void {
  editandoId.value = h?.id ?? null;
  titulo.value = h?.titulo ?? '';
  slug.value = h?.slug ?? '';
  publicado.value = h?.publicado ?? true;
  blocos.value = h
    ? [...h.blocos]
        .sort((a, b) => a.ordem - b.ordem)
        .map((b, i) => ({ ordem: i, configuracao: b.configuracao }))
    : [{ ordem: 0, configuracao: { tipo: TipoBlocoHotsite.TEXTO, titulo: '', html: '<p>Conteúdo da campanha</p>' } }];
  preVisualizando.value = false;
  modalAberto.value = true;
}

function adicionarBloco(tipo: TipoBlocoHotsite): void {
  const ordem = blocos.value.length;
  if (tipo === TipoBlocoHotsite.TEXTO) {
    blocos.value.push({ ordem, configuracao: { tipo, titulo: '', html: '<p>Novo texto</p>' } });
  } else if (tipo === TipoBlocoHotsite.BOTAO) {
    blocos.value.push({ ordem, configuracao: { tipo, rotulo: 'Saiba mais', url: 'https://exemplo.com' } });
  } else if (tipo === TipoBlocoHotsite.IMAGEM) {
    blocos.value.push({ ordem, configuracao: { tipo, url: 'https://exemplo.com/imagem.png', legenda: '' } });
  } else if (tipo === TipoBlocoHotsite.VIDEO) {
    blocos.value.push({ ordem, configuracao: { tipo, url: 'https://exemplo.com/video', titulo: '' } });
  } else if (tipo === TipoBlocoHotsite.FORMULARIO) {
    blocos.value.push({ ordem, configuracao: { tipo, titulo: 'Inscrição', campos: [{ nome: 'Nome', obrigatorio: true }] } });
  }
}

function moverBloco(idx: number, delta: -1 | 1): void {
  const destino = idx + delta;
  if (destino < 0 || destino >= blocos.value.length) return;
  const copia = [...blocos.value];
  const [removido] = copia.splice(idx, 1);
  if (!removido) return;
  copia.splice(destino, 0, removido);
  blocos.value = copia.map((b, i) => ({ ...b, ordem: i }));
}

function removerBloco(idx: number): void {
  blocos.value = blocos.value.filter((_, i) => i !== idx).map((b, i) => ({ ...b, ordem: i }));
}

async function salvar(): Promise<void> {
  if (!titulo.value.trim() || !slug.value.trim()) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    const payload = {
      titulo: titulo.value.trim(),
      slug: slug.value.trim().toLowerCase(),
      publicado: publicado.value,
      blocos: blocos.value.map((b, i) => ({ ...b, ordem: i })),
    };
    if (editandoId.value) await atualizarHotsite(editandoId.value, payload);
    else await criarHotsite(payload);
    modalAberto.value = false;
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(lista.carregar);
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-texto">{{ t.canais.abas.hotsites }}</h2>
      <BotaoBase v-if="podeGerenciar" :icone="Plus" @click="abrirModal(null)">{{ th.novo }}</BotaoBase>
    </div>

    <EstadoCarregando v-if="lista.carregando.value" :linhas="4" />
    <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="th.vazio" />

    <div v-else class="grid gap-4 md:grid-cols-2">
      <article v-for="h in lista.itens.value" :key="h.id" class="superficie flex flex-col justify-between gap-3 p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="truncate text-base font-bold text-texto">{{ h.titulo }}</h3>
            <p class="truncate text-xs text-texto-apagado">/canais/hotsites/{{ h.slug }}</p>
          </div>
          <EtiquetaStatus
            :texto="h.publicado ? th.publicado : th.rascunho"
            :tom="h.publicado ? 'sucesso' : 'neutro'"
            :icone="h.publicado ? CheckCircle2 : FileEdit"
          />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3">
          <span class="text-xs tabular-nums text-texto-secundario">{{ h.blocos.length }} blocos</span>
          <div class="flex gap-2">
            <RouterLink
              :to="`/canais/hotsites/${h.slug}`"
              class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-borda px-3 text-xs font-medium text-texto hover:bg-canvas"
            >
              <Globe class="h-3.5 w-3.5" aria-hidden="true" />
              {{ th.abrirPublico }}
            </RouterLink>
            <BotaoBase v-if="podeGerenciar" variante="secundario" tamanho="sm" @click="abrirModal(h)">
              {{ th.editar }}
            </BotaoBase>
          </div>
        </div>
      </article>
    </div>

    <ModalBase :aberto="modalAberto" :titulo="editandoId ? th.editar : th.novo" largura="xl" @fechar="modalAberto = false">
      <form class="space-y-4" @submit.prevent="salvar">
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoTexto v-model="titulo" :rotulo="th.titulo" obrigatorio />
          <CampoTexto v-model="slug" :rotulo="th.slug" obrigatorio placeholder="ex: semana-inovacao" />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <label class="inline-flex items-center gap-2 text-sm font-medium text-texto">
            <input v-model="publicado" type="checkbox" class="h-4 w-4 rounded border-borda text-primaria" />
            {{ th.publicado }}
          </label>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Eye" @click="preVisualizando = !preVisualizando">
            {{ th.preVisualizar }}
          </BotaoBase>
        </div>

        <div v-if="preVisualizando" class="space-y-3 rounded-xl border border-borda bg-canvas p-4">
          <h3 class="text-lg font-bold text-texto">{{ titulo || th.titulo }}</h3>
          <div v-for="(b, idx) in blocos" :key="idx" class="rounded-lg border border-borda bg-superficie p-3 text-sm">
            <span class="text-xs font-semibold text-primaria">{{ th.tiposBloco[b.configuracao.tipo] }}</span>
            <p v-if="b.configuracao.tipo === TipoBlocoHotsite.TEXTO" class="mt-1">{{ b.configuracao.titulo || b.configuracao.html }}</p>
            <p v-else-if="b.configuracao.tipo === TipoBlocoHotsite.BOTAO" class="mt-1 font-medium">{{ b.configuracao.rotulo }} → {{ b.configuracao.url }}</p>
            <p v-else-if="b.configuracao.tipo === TipoBlocoHotsite.IMAGEM" class="mt-1">{{ b.configuracao.url }}</p>
          </div>
        </div>

        <div v-else class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-semibold text-texto">{{ th.blocos }}:</span>
            <BotaoBase variante="secundario" tamanho="sm" @click="adicionarBloco(TipoBlocoHotsite.TEXTO)">+ {{ th.tiposBloco.TEXTO }}</BotaoBase>
            <BotaoBase variante="secundario" tamanho="sm" @click="adicionarBloco(TipoBlocoHotsite.IMAGEM)">+ {{ th.tiposBloco.IMAGEM }}</BotaoBase>
            <BotaoBase variante="secundario" tamanho="sm" @click="adicionarBloco(TipoBlocoHotsite.BOTAO)">+ {{ th.tiposBloco.BOTAO }}</BotaoBase>
          </div>

          <div v-for="(b, idx) in blocos" :key="idx" class="space-y-2 rounded-xl border border-borda bg-canvas p-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-primaria">{{ th.tiposBloco[b.configuracao.tipo] }}</span>
              <div class="flex gap-1">
                <BotaoBase variante="fantasma" tamanho="sm" :icone="ArrowUp" @click="moverBloco(idx, -1)" />
                <BotaoBase variante="fantasma" tamanho="sm" :icone="ArrowDown" @click="moverBloco(idx, 1)" />
                <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" @click="removerBloco(idx)" />
              </div>
            </div>
            <template v-if="b.configuracao.tipo === TipoBlocoHotsite.TEXTO">
              <CampoTexto
                :model-value="b.configuracao.titulo ?? ''"
                :rotulo="th.titulo"
                @update:model-value="b.configuracao.titulo = $event"
              />
              <textarea
                v-model="b.configuracao.html"
                rows="3"
                class="w-full rounded-lg border border-borda bg-superficie p-2 text-sm"
              />
            </template>
            <template v-else-if="b.configuracao.tipo === TipoBlocoHotsite.BOTAO">
              <div class="grid gap-2 sm:grid-cols-2">
                <CampoTexto v-model="b.configuracao.rotulo" rotulo="Rótulo" />
                <CampoTexto v-model="b.configuracao.url" rotulo="URL (https://)" tipo="url" />
              </div>
            </template>
            <template v-else-if="b.configuracao.tipo === TipoBlocoHotsite.IMAGEM">
              <CampoTexto
                :model-value="b.configuracao.url ?? ''"
                rotulo="URL da imagem"
                tipo="url"
                @update:model-value="b.configuracao.url = $event"
              />
            </template>
          </div>
        </div>

        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
