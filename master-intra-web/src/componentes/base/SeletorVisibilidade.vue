<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { Globe2, Lock } from 'lucide-vue-next';
import { CriterioVisibilidade, Visibilidade, type RegraVisibilidade } from '@master-intra/contratos';
import { listarOpcoesCriterio, type OpcaoCriterio } from '@/servicos/comuns';
import { useMensagens } from '@/composables/useMensagens';

/** RF-GER-02: público ou privado por unidade, departamento, cargo e segmento. */
const modelo = defineModel<RegraVisibilidade>({ required: true });
const t = useMensagens();
const id = useId();

const criterios = Object.values(CriterioVisibilidade);
const opcoes = ref<Partial<Record<CriterioVisibilidade, OpcaoCriterio[]>>>({});
const erroOpcoes = ref<Partial<Record<CriterioVisibilidade, boolean>>>({});
const privado = computed(() => modelo.value.visibilidade === Visibilidade.PRIVADO);
const semCriterio = computed(() => privado.value && modelo.value.criterios.length === 0);

async function carregarOpcoes(): Promise<void> {
  await Promise.all(
    criterios.map(async (criterio) => {
      if (opcoes.value[criterio]) return;
      try {
        // Espera antes de copiar: as cargas são simultâneas e não podem sobrescrever umas às outras.
        const lista = await listarOpcoesCriterio(criterio);
        opcoes.value = { ...opcoes.value, [criterio]: lista };
        erroOpcoes.value = { ...erroOpcoes.value, [criterio]: false };
      } catch {
        erroOpcoes.value = { ...erroOpcoes.value, [criterio]: true };
      }
    }),
  );
}

watch(privado, (valor) => {
  if (valor) void carregarOpcoes();
}, { immediate: true });

function definirVisibilidade(valor: Visibilidade): void {
  modelo.value = { visibilidade: valor, criterios: valor === Visibilidade.PUBLICO ? [] : modelo.value.criterios };
}

function selecionado(criterio: CriterioVisibilidade, idOpcao: number): boolean {
  return modelo.value.criterios.some((c) => c.criterio === criterio && c.ids.includes(idOpcao));
}

function alternar(criterio: CriterioVisibilidade, idOpcao: number): void {
  const atual = modelo.value.criterios.find((c) => c.criterio === criterio)?.ids ?? [];
  const ids = atual.includes(idOpcao) ? atual.filter((i) => i !== idOpcao) : [...atual, idOpcao];
  const outros = modelo.value.criterios.filter((c) => c.criterio !== criterio);
  modelo.value = { ...modelo.value, criterios: ids.length > 0 ? [...outros, { criterio, ids }] : outros };
}
</script>

<template>
  <fieldset>
    <legend class="rotulo-campo">{{ t.visibilidade.rotulo }}</legend>
    <div class="grid gap-2 sm:grid-cols-2">
      <label
        v-for="opcao in [
          { valor: Visibilidade.PUBLICO, rotulo: t.visibilidade.publico, descricao: t.visibilidade.publicoDescricao, icone: Globe2 },
          { valor: Visibilidade.PRIVADO, rotulo: t.visibilidade.privado, descricao: t.visibilidade.privadoDescricao, icone: Lock },
        ]"
        :key="opcao.valor"
        class="flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors"
        :class="modelo.visibilidade === opcao.valor ? 'border-primaria bg-primaria-suave/50' : 'border-borda hover:bg-canvas'"
      >
        <input
          type="radio"
          :name="`${id}-visibilidade`"
          class="mt-1 accent-[rgb(var(--cor-primaria))]"
          :checked="modelo.visibilidade === opcao.valor"
          @change="definirVisibilidade(opcao.valor)"
        />
        <component :is="opcao.icone" class="mt-0.5 h-5 w-5 text-texto-secundario" aria-hidden="true" />
        <span class="text-sm">
          <span class="block font-semibold text-texto">{{ opcao.rotulo }}</span>
          <span class="text-texto-apagado">{{ opcao.descricao }}</span>
        </span>
      </label>
    </div>

    <div v-if="privado" class="mt-3 grid gap-3 sm:grid-cols-2">
      <fieldset v-for="criterio in criterios" :key="criterio" class="rounded-lg border border-borda p-3">
        <legend class="px-1 text-sm font-semibold text-texto">{{ t.visibilidade.criterios[criterio] }}</legend>
        <p v-if="erroOpcoes[criterio]" class="text-sm text-perigo">{{ t.visibilidade.erroOpcoes }}</p>
        <p v-else-if="!opcoes[criterio]" class="text-sm text-texto-apagado">{{ t.comum.carregando }}</p>
        <p v-else-if="opcoes[criterio]?.length === 0" class="text-sm text-texto-apagado">{{ t.visibilidade.semOpcoes }}</p>
        <ul v-else class="max-h-40 space-y-1 overflow-y-auto">
          <li v-for="item in opcoes[criterio]" :key="item.id">
            <label class="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                class="h-4 w-4 accent-[rgb(var(--cor-primaria))]"
                :checked="selecionado(criterio, item.id)"
                @change="alternar(criterio, item.id)"
              />
              {{ item.nome }}
            </label>
          </li>
        </ul>
      </fieldset>
    </div>
    <p v-if="semCriterio" class="mt-2 text-sm text-alerta" role="status">{{ t.visibilidade.informeCriterio }}</p>
  </fieldset>
</template>
