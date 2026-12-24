<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Plus, X } from 'lucide-vue-next';
import { definirCompetenciasCargoEntradaSchema, type CargoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarCargo, definirCompetenciasCargo, listarEstrutura } from '@/servicos/estrutura';
import { useToastStore } from '@/stores/toast';

interface Linha {
  competencia_id: number;
  nome: string;
  nivel_esperado: number | null;
}

/** RF-EST-03/04: competências esperadas de um cargo, com nível de 1 a 5. */
const props = defineProps<{ cargo: CargoDto | null }>();
const emit = defineEmits<{ fechar: [] }>();
const t = useMensagens();
const tg = t.estrutura.cargos;
const toast = useToastStore();

const linhas = ref<Linha[]>([]);
const catalogo = ref<{ valor: number; rotulo: string }[]>([]);
const escolhida = ref<number | null>(null);
const carregando = ref(false);
const erro = ref<string | null>(null);
const salvando = ref(false);
const erroNivel = ref<number | null>(null);

const disponiveis = computed(() => catalogo.value.filter((o) => !linhas.value.some((l) => l.competencia_id === o.valor)));

async function carregar(id: number): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [cargo, comp] = await Promise.all([buscarCargo(id), listarEstrutura('competencias', { pagina: 1, porPagina: 100 })]);
    linhas.value = cargo.competencias.map((c) => ({ ...c }));
    catalogo.value = comp.itens.map((c) => ({ valor: c.id, rotulo: c.nome }));
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(
  () => props.cargo,
  (c) => {
    escolhida.value = null;
    erroNivel.value = null;
    if (c) void carregar(c.id);
  },
);

function adicionar(): void {
  const op = catalogo.value.find((o) => o.valor === escolhida.value);
  if (!op) return;
  linhas.value.push({ competencia_id: op.valor, nome: op.rotulo, nivel_esperado: null });
  escolhida.value = null;
}

async function salvar(): Promise<void> {
  if (!props.cargo) return;
  const r = definirCompetenciasCargoEntradaSchema.safeParse({
    competencias: linhas.value.map((l) => ({ competencia_id: l.competencia_id, nivel_esperado: l.nivel_esperado })),
  });
  if (!r.success) {
    const indice = r.error.issues[0]?.path[1];
    erroNivel.value = typeof indice === 'number' ? (linhas.value[indice]?.competencia_id ?? null) : null;
    return;
  }
  salvando.value = true;
  try {
    await definirCompetenciasCargo(props.cargo.id, r.data);
    toast.sucesso(tg.competenciasSalvas);
    emit('fechar');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="cargo !== null" :titulo="cargo ? tg.competenciasTitulo(cargo.nome) : ''" largura="lg" :fechar-ao-clicar-fora="false" @fechar="emit('fechar')">
    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="cargo && carregar(cargo.id)" />
    <template v-else>
      <div class="flex flex-wrap items-end gap-2">
        <CampoSelecao v-model="escolhida" class="min-w-0 flex-1" :opcoes="disponiveis" :rotulo="tg.adicionarCompetencia" />
        <BotaoBase variante="secundario" :icone="Plus" :desabilitado="escolhida === null" @click="adicionar">{{ tg.adicionarCompetencia }}</BotaoBase>
      </div>
      <EstadoVazio v-if="linhas.length === 0" class="mt-4" :titulo="tg.semCompetencias" />
      <ul v-else class="mt-4 divide-y divide-borda rounded-lg border border-borda">
        <li v-for="l in linhas" :key="l.competencia_id" class="flex flex-wrap items-end gap-3 px-3 py-3">
          <span class="min-w-0 flex-1 self-center font-medium text-texto">{{ l.nome }}</span>
          <CampoNumero
            v-model="l.nivel_esperado"
            class="w-40"
            :rotulo="tg.nivelEsperado"
            :ajuda="tg.nivelAjuda"
            :minimo="1"
            :maximo="5"
            :erro="erroNivel === l.competencia_id ? t.comum.campoObrigatorio : undefined"
          />
          <button
            type="button"
            class="inline-flex size-11 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo focus-visible:outline-2 focus-visible:outline-primaria"
            :aria-label="tg.removerCompetencia(l.nome)"
            @click="linhas = linhas.filter((x) => x.competencia_id !== l.competencia_id)"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </template>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" :desabilitado="carregando || erro !== null" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
