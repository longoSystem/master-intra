<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Lock } from 'lucide-vue-next';
import { CanalNotificacao, type ModuloCodigo, type PreferenciaNotificacaoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarPreferencias, salvarPreferencias } from '@/servicos/notificacoes';
import { useToastStore } from '@/stores/toast';
import { ROTULO_MODULO } from '@/utils/modulos';

/** RF-NOT-06, RN-NOT-02: canais por módulo; obrigatórias ficam travadas. */
const t = useMensagens();
const toast = useToastStore();
const canais = Object.values(CanalNotificacao);

const preferencias = ref<PreferenciaNotificacaoDto[]>([]);
const carregando = ref(false);
const erro = ref(false);
const salvando = ref(false);

const modulos = computed<ModuloCodigo[]>(() => [...new Set(preferencias.value.map((p) => p.modulo))]);

function achar(modulo: ModuloCodigo, canal: CanalNotificacao): PreferenciaNotificacaoDto | undefined {
  return preferencias.value.find((p) => p.modulo === modulo && p.canal === canal);
}

function alternar(pref: PreferenciaNotificacaoDto, ativo: boolean): void {
  if (pref.obrigatoria) return;
  preferencias.value = preferencias.value.map((p) => (p === pref ? { ...p, ativo } : p));
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    preferencias.value = await listarPreferencias();
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function salvar(): Promise<void> {
  salvando.value = true;
  try {
    preferencias.value = await salvarPreferencias({
      preferencias: preferencias.value.filter((p) => !p.obrigatoria).map(({ modulo, canal, ativo }) => ({ modulo, canal, ativo })),
    });
    toast.sucesso(t.notificacoes.preferenciasSalvas);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <section class="space-y-4" aria-labelledby="pref-titulo">
    <div>
      <h2 id="pref-titulo" class="text-lg font-semibold text-texto">{{ t.notificacoes.preferenciasTitulo }}</h2>
      <p class="text-sm text-texto-secundario">{{ t.notificacoes.preferenciasSubtitulo }}</p>
    </div>
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="modulos.length === 0" :titulo="t.comum.nenhumResultado" />
    <form v-else @submit.prevent="salvar">
      <div class="overflow-x-auto rounded-xl border border-borda bg-superficie">
        <table class="w-full min-w-[560px] text-sm">
          <caption class="sr-only">{{ t.notificacoes.preferenciasTitulo }}</caption>
          <thead class="bg-canvas text-left text-xs uppercase tracking-wide text-texto-secundario">
            <tr>
              <th scope="col" class="px-4 py-3">{{ t.notificacoes.modulo }}</th>
              <th v-for="canal in canais" :key="canal" scope="col" class="px-4 py-3 text-center">{{ t.notificacoes.canais[canal] }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-borda">
            <tr v-for="mod in modulos" :key="mod">
              <th scope="row" class="px-4 py-3 text-left font-medium text-texto">{{ ROTULO_MODULO[mod] ?? mod }}</th>
              <td v-for="canal in canais" :key="canal" class="px-4 py-3 text-center">
                <template v-if="achar(mod, canal)">
                  <label class="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1">
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-primaria"
                      :checked="achar(mod, canal)?.ativo"
                      :disabled="achar(mod, canal)?.obrigatoria"
                      @change="alternar(achar(mod, canal)!, ($event.target as HTMLInputElement).checked)"
                    />
                    <Lock v-if="achar(mod, canal)?.obrigatoria" class="h-3.5 w-3.5 text-texto-apagado" aria-hidden="true" />
                    <span class="sr-only">
                      {{ ROTULO_MODULO[mod] ?? mod }} — {{ t.notificacoes.canais[canal] }}<template v-if="achar(mod, canal)?.obrigatoria"> ({{ t.notificacoes.obrigatoria }})</template>
                    </span>
                  </label>
                </template>
                <span v-else class="text-texto-apagado" aria-hidden="true">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mt-4 flex justify-end">
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </section>
</template>
