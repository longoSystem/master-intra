<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ArrowDown, ArrowUp } from 'lucide-vue-next';
import { salvarMenuEntradaSchema, type ModuloMenuAdminDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarMenuAdmin, salvarMenuAdmin } from '@/servicos/admin';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { NOMES_ICONES, iconeModulo } from '@/utils/modulos';

/** RF-ADM-01/02: ordem, nome, ícone, grupo, cor e exibição de cada módulo. */
const t = useMensagens();
const tm = t.admin.menu;
const toast = useToastStore();
const CLASSE_ENTRADA = 'entrada-base min-h-[44px] w-full';

const modulos = ref<ModuloMenuAdminDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const errosLinha = ref<Record<string, string>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    modulos.value = [...(await buscarMenuAdmin())].sort((a, b) => a.ordem - b.ordem);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function mover(indice: number, delta: -1 | 1): void {
  const lista = [...modulos.value];
  const alvo = indice + delta;
  const a = lista[indice];
  const b = lista[alvo];
  if (!a || !b) return;
  lista[indice] = b;
  lista[alvo] = a;
  modulos.value = lista;
}

async function salvar(): Promise<void> {
  const r = salvarMenuEntradaSchema.safeParse({
    modulos: modulos.value.map((m, i) => ({
      codigo: m.codigo,
      ativo: m.ativo,
      rotulo: m.rotulo,
      icone: m.icone,
      cor: m.cor,
      ordem: i,
      grupo: m.grupo?.trim() ? m.grupo.trim() : null,
    })),
  });
  if (!r.success) {
    errosLinha.value = Object.fromEntries(
      r.error.issues.map((i) => {
        const m = modulos.value[Number(i.path[1])];
        return [`${m?.codigo ?? ''}.${String(i.path[2])}`, i.path[2] === 'cor' ? tm.corInvalida : t.comum.campoObrigatorio];
      }),
    );
    return;
  }
  errosLinha.value = {};
  salvando.value = true;
  try {
    modulos.value = [...(await salvarMenuAdmin(r.data))].sort((a, b) => a.ordem - b.ordem);
    toast.sucesso(tm.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="6" />
  <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
  <EstadoVazio v-else-if="modulos.length === 0" :titulo="tm.vazio" />
  <section v-else class="superficie p-4">
    <p class="text-sm text-texto-secundario">{{ tm.descricao }}</p>
    <ol class="mt-4 grid gap-3">
      <li v-for="(m, i) in modulos" :key="m.codigo" class="rounded-xl border border-borda p-3" :class="m.ativo ? '' : 'bg-canvas'">
        <div class="flex flex-wrap items-center gap-3">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white" :style="{ backgroundColor: m.cor }" aria-hidden="true">
            <component :is="iconeModulo(m.icone)" class="h-4 w-4" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-texto">{{ m.rotulo || m.nome_padrao }}</p>
            <p class="text-xs text-texto-apagado">{{ m.nome_padrao }}</p>
          </div>
          <label class="flex min-h-[44px] items-center gap-2 text-sm text-texto">
            <input v-model="m.ativo" type="checkbox" class="h-4 w-4 rounded border-borda text-primaria" :aria-label="tm.ativo(m.rotulo)" />
            {{ tm.colunas.ativo }}
          </label>
          <div class="flex gap-1">
            <button
              type="button"
              class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-canvas disabled:opacity-40"
              :disabled="i === 0"
              :aria-label="tm.subir(m.rotulo)"
              @click="mover(i, -1)"
            >
              <ArrowUp class="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-canvas disabled:opacity-40"
              :disabled="i === modulos.length - 1"
              :aria-label="tm.descer(m.rotulo)"
              @click="mover(i, 1)"
            >
              <ArrowDown class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label class="grid gap-1">
            <span class="rotulo-campo">{{ tm.colunas.rotulo }} <span class="text-perigo" aria-hidden="true">*</span></span>
            <input v-model="m.rotulo" :class="CLASSE_ENTRADA" maxlength="60" required :aria-invalid="!!errosLinha[`${m.codigo}.rotulo`]" />
            <span v-if="errosLinha[`${m.codigo}.rotulo`]" class="text-xs text-perigo">{{ errosLinha[`${m.codigo}.rotulo`] }}</span>
          </label>
          <label class="grid gap-1">
            <span class="rotulo-campo">{{ tm.colunas.icone }}</span>
            <select v-model="m.icone" :class="CLASSE_ENTRADA">
              <option v-if="!NOMES_ICONES.includes(m.icone)" :value="m.icone">{{ m.icone }}</option>
              <option v-for="n in NOMES_ICONES" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <label class="grid gap-1">
            <span class="rotulo-campo">{{ tm.colunas.grupo }}</span>
            <input v-model="m.grupo" :class="CLASSE_ENTRADA" maxlength="60" />
            <span v-if="errosLinha[`${m.codigo}.grupo`]" class="text-xs text-perigo">{{ errosLinha[`${m.codigo}.grupo`] }}</span>
          </label>
          <label class="grid gap-1">
            <span class="rotulo-campo">{{ tm.colunas.cor }}</span>
            <span class="flex items-center gap-2">
              <input v-model="m.cor" type="color" class="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-borda bg-superficie p-1" :aria-label="tm.colunas.cor" />
              <input v-model="m.cor" :class="CLASSE_ENTRADA" class="numeros" maxlength="7" :aria-invalid="!!errosLinha[`${m.codigo}.cor`]" />
            </span>
            <span v-if="errosLinha[`${m.codigo}.cor`]" class="text-xs text-perigo">{{ errosLinha[`${m.codigo}.cor`] }}</span>
          </label>
        </div>
      </li>
    </ol>
    <div class="mt-4 flex justify-end">
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </div>
  </section>
</template>
