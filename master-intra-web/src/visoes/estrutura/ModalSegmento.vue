<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Eye, UserMinus, Users, Workflow } from 'lucide-vue-next';
import { TipoSegmento, type MembroResumo, type PreviaSegmentoResposta, type SegmentoDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { textoOuNulo } from '@/composables/useCadastroEstrutura';
import { useMensagens } from '@/composables/useMensagens';
import { useOpcoesEstrutura } from '@/composables/useOpcoesEstrutura';
import { listarPerfisAcesso } from '@/servicos/acessos';
import { extrairErro } from '@/servicos/erros';
import { atualizarEstrutura, criarEstrutura, previaSegmento, previaSegmentoSalvo } from '@/servicos/estrutura';
import { useToastStore } from '@/stores/toast';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';
import EditorRegraSegmento, { type OpcoesRegra } from '@/visoes/estrutura/EditorRegraSegmento.vue';
import { deRegra, paraRegra, type CondicaoEditavel } from '@/visoes/estrutura/regraSegmento';

type Tipo = (typeof TipoSegmento)[keyof typeof TipoSegmento];

/** RF-EST-06/07: segmento manual (pessoas escolhidas) ou por regra (critérios com prévia). */
const props = defineProps<{ aberto: boolean; segmento: SegmentoDto | null }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const ts = t.estrutura.segmentos;
const toast = useToastStore();
const estrutura = useOpcoesEstrutura();

const nome = ref('');
const descricao = ref('');
const tipo = ref<Tipo>('MANUAL');
const condicoes = ref<CondicaoEditavel[]>([]);
const membros = ref<MembroResumo[]>([]);
const membrosCompletos = ref(true);
const totalMembros = ref(0);
const novaPessoa = ref<PessoaEncontrada | null>(null);
const perfis = ref<{ valor: number; rotulo: string }[]>([]);
const previa = ref<PreviaSegmentoResposta | null>(null);
const carregandoPrevia = ref(false);
const carregandoMembros = ref(false);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});

const opcoes = computed<OpcoesRegra>(() => ({
  UNIDADE: estrutura.unidades.value,
  DEPARTAMENTO: estrutura.departamentos.value,
  CARGO: estrutura.cargos.value,
  PERFIL: perfis.value,
}));
const regra = computed(() => paraRegra(condicoes.value));

async function carregarOpcoes(): Promise<void> {
  await Promise.allSettled([
    estrutura.carregar(),
    listarPerfisAcesso().then((p) => {
      perfis.value = p.filter((x) => x.ativo).map((x) => ({ valor: x.id, rotulo: x.nome }));
    }),
  ]);
}

async function carregarMembros(id: number): Promise<void> {
  carregandoMembros.value = true;
  try {
    const r = await previaSegmentoSalvo(id);
    totalMembros.value = r.total;
    membrosCompletos.value = r.total === r.amostra.length;
    membros.value = membrosCompletos.value ? [...r.amostra] : [];
  } catch (e) {
    membrosCompletos.value = false;
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregandoMembros.value = false;
  }
}

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    const s = props.segmento;
    nome.value = s?.nome ?? '';
    descricao.value = s?.descricao ?? '';
    tipo.value = s?.tipo ?? 'MANUAL';
    condicoes.value = deRegra(s?.regra ?? null);
    membros.value = [];
    membrosCompletos.value = true;
    totalMembros.value = 0;
    novaPessoa.value = null;
    previa.value = null;
    erros.value = {};
    void carregarOpcoes();
    if (s && s.tipo === 'MANUAL') void carregarMembros(s.id);
  },
);

watch(condicoes, () => { previa.value = null; }, { deep: true });

watch(novaPessoa, (p) => {
  if (!p) return;
  if (!membros.value.some((m) => m.id === p.id)) membros.value.push({ id: p.id, nome: p.nome, email: p.detalhe ?? '' });
  novaPessoa.value = null;
});

async function verPrevia(): Promise<void> {
  if (!regra.value) {
    erros.value = { regra: ts.regraIncompleta };
    return;
  }
  erros.value = {};
  carregandoPrevia.value = true;
  try {
    previa.value = await previaSegmento(regra.value);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregandoPrevia.value = false;
  }
}

async function salvar(): Promise<void> {
  const novos: Record<string, string> = {};
  const nomeLimpo = nome.value.trim();
  if (nomeLimpo.length < 2) novos['nome'] = t.comum.campoObrigatorio;
  if (tipo.value === 'REGRA' && !regra.value) novos['regra'] = ts.regraIncompleta;
  erros.value = novos;
  if (Object.keys(novos).length) return;

  const ehRegra = tipo.value === 'REGRA';
  const listaMembros = !ehRegra && membrosCompletos.value ? membros.value.map((m) => m.id) : undefined;
  salvando.value = true;
  try {
    if (props.segmento) {
      await atualizarEstrutura('segmentos', props.segmento.id, {
        nome: nomeLimpo,
        descricao: textoOuNulo(descricao.value),
        ...(ehRegra && regra.value ? { regra: regra.value } : {}),
        ...(listaMembros ? { membros: listaMembros } : {}),
      });
    } else {
      await criarEstrutura('segmentos', {
        nome: nomeLimpo,
        descricao: textoOuNulo(descricao.value),
        tipo: tipo.value,
        regra: ehRegra ? regra.value : null,
        ...(listaMembros ? { membros: listaMembros } : {}),
      });
    }
    toast.sucesso(t.estrutura.comum.salvo);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="segmento ? ts.editar : ts.novo" largura="xl" :fechar-ao-clicar-fora="false" @fechar="emit('fechar')">
    <div class="grid gap-4">
      <CampoTexto v-model="nome" :rotulo="ts.campos.nome" obrigatorio :maxlength="150" :erro="erros['nome']" />
      <CampoAreaTexto v-model="descricao" :rotulo="ts.campos.descricao" :maxlength="500" :linhas="2" />

      <fieldset>
        <legend class="rotulo-campo">{{ ts.campos.tipo }}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label
            v-for="opcao in Object.values(TipoSegmento)"
            :key="opcao"
            class="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors duration-150"
            :class="[tipo === opcao ? 'border-primaria bg-primaria-suave' : 'border-borda hover:bg-canvas', segmento ? 'cursor-not-allowed opacity-70' : '']"
          >
            <input v-model="tipo" type="radio" name="tipo-segmento" :value="opcao" :disabled="segmento !== null" class="mt-1 accent-[var(--cor-primaria)]" />
            <span>
              <span class="flex items-center gap-1.5 font-medium text-texto">
                <component :is="opcao === 'MANUAL' ? Users : Workflow" class="size-4" aria-hidden="true" />
                {{ ts.tipos[opcao] }}
              </span>
              <span class="block text-sm text-texto-secundario">{{ ts.tiposDescricao[opcao] }}</span>
            </span>
          </label>
        </div>
      </fieldset>

      <template v-if="tipo === 'REGRA'">
        <EditorRegraSegmento v-model="condicoes" :opcoes="opcoes" />
        <p v-if="erros['regra']" class="text-sm text-perigo" role="alert">{{ erros['regra'] }}</p>
        <div class="rounded-lg border border-borda bg-canvas p-3">
          <BotaoBase variante="secundario" tamanho="sm" :icone="Eye" :carregando="carregandoPrevia" @click="verPrevia">{{ ts.previa }}</BotaoBase>
          <div v-if="previa" class="mt-3" aria-live="polite">
            <p class="font-medium text-texto">{{ ts.previaTotal(previa.total) }}</p>
            <template v-if="previa.amostra.length">
              <p class="mt-2 text-xs font-medium text-texto-apagado">{{ ts.previaAmostra }}</p>
              <ul class="mt-1 grid gap-1 text-sm sm:grid-cols-2">
                <li v-for="m in previa.amostra" :key="m.id" class="truncate text-texto-secundario">{{ m.nome }}</li>
              </ul>
            </template>
          </div>
        </div>
      </template>

      <fieldset v-else>
        <legend class="rotulo-campo">{{ ts.campos.membros }}</legend>
        <EstadoCarregando v-if="carregandoMembros" :linhas="2" />
        <p v-else-if="!membrosCompletos" class="rounded-lg bg-alerta-suave p-3 text-sm text-texto">{{ ts.membrosParciais(totalMembros) }}</p>
        <template v-else>
          <BuscaPessoa v-model="novaPessoa" :rotulo="ts.membrosBuscar" :buscar="buscarUsuariosAtivos" :ignorar="membros.map((m) => m.id)" />
          <p class="mt-3 text-sm text-texto-secundario" aria-live="polite">{{ membros.length ? ts.membrosN(membros.length) : ts.semMembros }}</p>
          <ul v-if="membros.length" class="mt-2 max-h-60 divide-y divide-borda overflow-y-auto rounded-lg border border-borda">
            <li v-for="m in membros" :key="m.id" class="flex items-center gap-2 py-1 pl-3 pr-1">
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-texto">{{ m.nome }}</span>
                <span v-if="m.email" class="block truncate text-xs text-texto-apagado">{{ m.email }}</span>
              </span>
              <button
                type="button"
                class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo focus-visible:outline-2 focus-visible:outline-primaria"
                :aria-label="ts.removerMembro(m.nome)"
                @click="membros = membros.filter((x) => x.id !== m.id)"
              >
                <UserMinus class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </template>
      </fieldset>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" :desabilitado="carregandoMembros" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
