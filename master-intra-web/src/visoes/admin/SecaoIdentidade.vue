<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ImageOff, Trash2, Upload } from 'lucide-vue-next';
import { SlotImagemIdentidade, salvarIdentidadeEntradaSchema, type IdentidadeVisualDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { useMensagens } from '@/composables/useMensagens';
import { baixarImagemIdentidade, buscarIdentidade, enviarImagemIdentidade, removerImagemIdentidade, salvarIdentidade } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { CONTRASTE_MINIMO, hexParaRgb, razaoContraste } from '@/utils/tema';

type Slot = (typeof SlotImagemIdentidade)[keyof typeof SlotImagemIdentidade];

/** RF-ADM-03: identidade visual com prévia ao vivo e checagem de contraste (WCAG AA). */
const t = useMensagens();
const ti = t.admin.identidade;
const toast = useToastStore();
const SLOTS = Object.values(SlotImagemIdentidade);
const BRANCO = { r: 255, g: 255, b: 255 };

const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const identidade = ref<IdentidadeVisualDto | null>(null);
const nome = ref('');
const corPrimaria = ref('#000000');
const corDestaque = ref('#000000');
const erros = ref<Record<string, string>>({});
const urls = ref<Partial<Record<Slot, string>>>({});
const enviando = ref<Slot | null>(null);

function contraste(hex: string): number | null {
  const rgb = hexParaRgb(hex);
  return rgb ? razaoContraste(rgb, BRANCO) : null;
}
const contrastePrimaria = computed(() => contraste(corPrimaria.value));
const contrasteDestaque = computed(() => contraste(corDestaque.value));
const contrasteOk = computed(
  () => (contrastePrimaria.value ?? 0) >= CONTRASTE_MINIMO && (contrasteDestaque.value ?? 0) >= CONTRASTE_MINIMO,
);

function textoContraste(r: number | null): string {
  if (r === null) return t.admin.menu.corInvalida;
  const v = r.toFixed(1).replace('.', ',');
  return r >= CONTRASTE_MINIMO ? ti.contrasteOk(v) : ti.contrasteBaixo(v);
}

function liberarUrl(slot: Slot): void {
  const u = urls.value[slot];
  if (u) URL.revokeObjectURL(u);
  delete urls.value[slot];
}

async function carregarImagens(dto: IdentidadeVisualDto): Promise<void> {
  for (const slot of SLOTS) {
    liberarUrl(slot);
    if (dto.imagens[slot]) {
      const blob = await baixarImagemIdentidade(slot).catch(() => null);
      if (blob) urls.value[slot] = URL.createObjectURL(blob);
    }
  }
}

function aplicarDto(dto: IdentidadeVisualDto): void {
  identidade.value = dto;
  nome.value = dto.nome_exibicao;
  corPrimaria.value = dto.cor_primaria;
  corDestaque.value = dto.cor_destaque;
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const dto = await buscarIdentidade();
    aplicarDto(dto);
    await carregarImagens(dto);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  const r = salvarIdentidadeEntradaSchema.safeParse({ nome_exibicao: nome.value, cor_primaria: corPrimaria.value, cor_destaque: corDestaque.value });
  if (!r.success || !contrasteOk.value) {
    erros.value = r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.path[0] === 'nome_exibicao' ? t.comum.campoObrigatorio : t.admin.menu.corInvalida]));
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    aplicarDto(await salvarIdentidade(r.data));
    toast.sucesso(ti.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function enviar(slot: Slot, evento: Event): Promise<void> {
  const entrada = evento.target as HTMLInputElement;
  const arquivo = entrada.files?.[0];
  if (!arquivo) return;
  enviando.value = slot;
  try {
    const dto = await enviarImagemIdentidade(slot, arquivo);
    identidade.value = dto;
    liberarUrl(slot);
    urls.value[slot] = URL.createObjectURL(arquivo);
    toast.sucesso(ti.imagemEnviada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = null;
    entrada.value = '';
  }
}

async function remover(slot: Slot): Promise<void> {
  try {
    identidade.value = await removerImagemIdentidade(slot);
    liberarUrl(slot);
    toast.sucesso(ti.imagemRemovida);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(carregar);
onBeforeUnmount(() => SLOTS.forEach(liberarUrl));
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="6" />
  <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
  <div v-else class="grid gap-5">
    <div class="grid gap-5 lg:grid-cols-[1fr_20rem]">
      <form class="superficie grid gap-4 p-5" novalidate @submit.prevent="salvar">
        <p class="text-sm text-texto-secundario">{{ ti.descricao }}</p>
        <CampoTexto v-model="nome" :rotulo="ti.nome_exibicao" obrigatorio :maxlength="100" :erro="erros['nome_exibicao']" />
        <div v-for="campo in (['primaria', 'destaque'] as const)" :key="campo" class="grid gap-1">
          <label :for="`cor-${campo}`" class="rotulo-campo">{{ campo === 'primaria' ? ti.cor_primaria : ti.cor_destaque }} <span class="text-perigo" aria-hidden="true">*</span></label>
          <div class="flex items-center gap-2">
            <input
              v-if="campo === 'primaria'"
              v-model="corPrimaria"
              type="color"
              class="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-borda bg-superficie p-1"
              :aria-label="ti.cor_primaria"
            />
            <input v-else v-model="corDestaque" type="color" class="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-borda bg-superficie p-1" :aria-label="ti.cor_destaque" />
            <input
              v-if="campo === 'primaria'"
              :id="`cor-${campo}`"
              v-model="corPrimaria"
              class="entrada-base numeros min-h-[44px] w-32"
              maxlength="7"
              :aria-describedby="`contraste-${campo}`"
            />
            <input v-else :id="`cor-${campo}`" v-model="corDestaque" class="entrada-base numeros min-h-[44px] w-32" maxlength="7" :aria-describedby="`contraste-${campo}`" />
          </div>
          <p
            :id="`contraste-${campo}`"
            class="text-xs"
            :class="((campo === 'primaria' ? contrastePrimaria : contrasteDestaque) ?? 0) >= CONTRASTE_MINIMO ? 'text-texto-secundario' : 'text-perigo'"
          >
            {{ textoContraste(campo === 'primaria' ? contrastePrimaria : contrasteDestaque) }}
          </p>
        </div>
        <div class="flex justify-end">
          <BotaoBase tipo="submit" :carregando="salvando" :desabilitado="!contrasteOk">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>

      <section class="superficie p-5" :aria-label="ti.previa">
        <h2 class="text-sm font-semibold text-texto">{{ ti.previa }}</h2>
        <div class="mt-3 overflow-hidden rounded-xl border border-borda">
          <div class="flex items-center gap-2 px-3 py-2 text-white" :style="{ backgroundColor: corPrimaria }">
            <img v-if="urls.LOGO" :src="urls.LOGO" alt="" class="h-6 w-auto max-w-[6rem] object-contain" />
            <span class="truncate text-sm font-semibold">{{ nome }}</span>
          </div>
          <div class="grid gap-3 p-3">
            <p class="text-xs text-texto-secundario">{{ ti.previaTexto }}</p>
            <span class="inline-flex w-fit rounded-lg px-3 py-2 text-sm font-medium text-white" :style="{ backgroundColor: corPrimaria }">{{ ti.previaBotao }}</span>
            <span class="text-sm font-medium underline" :style="{ color: corDestaque }">{{ ti.previaLink }}</span>
          </div>
        </div>
      </section>
    </div>

    <section class="superficie p-5" :aria-labelledby="'titulo-imagens'">
      <h2 id="titulo-imagens" class="text-base font-semibold text-texto">{{ ti.imagens }}</h2>
      <p class="text-xs text-texto-apagado">{{ ti.formatos }}</p>
      <ul class="mt-3 grid gap-4 sm:grid-cols-3">
        <li v-for="slot in SLOTS" :key="slot" class="rounded-xl border border-borda p-3">
          <p class="text-sm font-medium text-texto">{{ ti.slots[slot] }}</p>
          <div class="mt-2 flex h-24 items-center justify-center rounded-lg bg-canvas">
            <img v-if="urls[slot]" :src="urls[slot]" :alt="ti.slots[slot]" class="max-h-20 max-w-full object-contain" />
            <span v-else class="flex flex-col items-center gap-1 text-xs text-texto-apagado"><ImageOff class="h-5 w-5" aria-hidden="true" />{{ ti.semImagem }}</span>
          </div>
          <div class="mt-2 flex flex-wrap gap-2">
            <label
              class="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-borda px-3 text-sm font-medium text-texto transition-colors duration-150 hover:bg-canvas focus-within:outline focus-within:outline-2 focus-within:outline-primaria"
            >
              <Upload class="h-4 w-4" aria-hidden="true" />{{ enviando === slot ? t.comum.carregando : ti.enviar }}
              <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" class="sr-only" :disabled="enviando !== null" @change="enviar(slot, $event)" />
            </label>
            <BotaoBase v-if="identidade?.imagens[slot]" variante="fantasma" tamanho="sm" :icone="Trash2" @click="remover(slot)">{{ ti.remover }}</BotaoBase>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
