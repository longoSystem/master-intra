<script setup lang="ts">
import { ref, watch } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import {
  BeneficiarioArquivo,
  CriterioVisibilidade,
  NivelPermissaoArquivo,
  type PermissaoArquivoDto,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  definirPermissoesArquivo,
  definirPermissoesPasta,
  obterPermissoesArquivo,
  obterPermissoesPasta,
} from '@/servicos/arquivos';
import { listarOpcoesCriterio, type OpcaoCriterio } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';
import { listarUsuarios } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  tipo: 'PASTA' | 'ARQUIVO';
  itemId: number | null;
  nomeItem: string;
}>();

const emit = defineEmits<{
  'update:aberto': [valor: boolean];
  salvo: [];
}>();

const t = useMensagens();
const ta = t.arquivos;
const toast = useToastStore();

const carregando = ref(false);
const salvando = ref(false);
const herda = ref(true);
const permissoes = ref<PermissaoArquivoDto[]>([]);

const novoBeneficiario = ref<BeneficiarioArquivo>(BeneficiarioArquivo.TODOS);
const novoNivel = ref<NivelPermissaoArquivo>(NivelPermissaoArquivo.VER);
const pessoaSelecionada = ref<PessoaEncontrada | null>(null);
const opcoesCriterio = ref<OpcaoCriterio[]>([]);
const criterioSelecionadoId = ref('');

const opcoesBeneficiario = Object.values(BeneficiarioArquivo).map((b) => ({
  valor: b,
  rotulo: ta.beneficiarios[b],
}));

const opcoesNivel = Object.values(NivelPermissaoArquivo).map((n) => ({
  valor: n,
  rotulo: ta.niveis[n],
}));

async function carregar(): Promise<void> {
  if (!props.itemId) return;
  carregando.value = true;
  try {
    const res =
      props.tipo === 'PASTA'
        ? await obterPermissoesPasta(props.itemId)
        : await obterPermissoesArquivo(props.itemId);
    herda.value = res.herda;
    permissoes.value = res.permissoes;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregando.value = false;
  }
}

watch(novoBeneficiario, async (b) => {
  pessoaSelecionada.value = null;
  criterioSelecionadoId.value = '';
  opcoesCriterio.value = [];
  if (b === BeneficiarioArquivo.DEPARTAMENTO) {
    opcoesCriterio.value = await listarOpcoesCriterio(CriterioVisibilidade.DEPARTAMENTO);
  } else if (b === BeneficiarioArquivo.CARGO) {
    opcoesCriterio.value = await listarOpcoesCriterio(CriterioVisibilidade.CARGO);
  } else if (b === BeneficiarioArquivo.SEGMENTO) {
    opcoesCriterio.value = await listarOpcoesCriterio(CriterioVisibilidade.SEGMENTO);
  }
});

async function buscarColaboradores(termo: string): Promise<readonly PessoaEncontrada[]> {
  const res = await listarUsuarios({ pagina: 1, busca: termo });
  return res.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.email }));
}

function adicionarRegra(): void {
  let beneficiarioId: number | null = null;
  if (novoBeneficiario.value === BeneficiarioArquivo.USUARIO) {
    if (!pessoaSelecionada.value) return;
    beneficiarioId = pessoaSelecionada.value.id;
  } else if (novoBeneficiario.value !== BeneficiarioArquivo.TODOS) {
    if (!criterioSelecionadoId.value) return;
    beneficiarioId = Number(criterioSelecionadoId.value);
  }

  const chave = `${novoBeneficiario.value}:${beneficiarioId ?? ''}`;
  const filtradas = permissoes.value.filter((p) => `${p.beneficiario}:${p.beneficiario_id ?? ''}` !== chave);
  permissoes.value = [
    ...filtradas,
    { beneficiario: novoBeneficiario.value, beneficiario_id: beneficiarioId, nivel: novoNivel.value },
  ];
}

function removerRegra(indice: number): void {
  permissoes.value = permissoes.value.filter((_, i) => i !== indice);
}

async function salvar(): Promise<void> {
  if (!props.itemId) return;
  salvando.value = true;
  try {
    const entrada = { herda: herda.value, permissoes: herda.value ? [] : permissoes.value };
    if (props.tipo === 'PASTA') await definirPermissoesPasta(props.itemId, entrada);
    else await definirPermissoesArquivo(props.itemId, entrada);
    toast.sucesso(t.comum.salvo);
    emit('salvo');
    emit('update:aberto', false);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

watch(
  () => props.aberto,
  (abriu) => {
    if (abriu) void carregar();
  },
);
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="`${ta.permissoes}: ${nomeItem}`" largura="lg" @update:aberto="emit('update:aberto', $event)">
    <EstadoCarregando v-if="carregando" />
    <div v-else class="flex flex-col gap-4">
      <CaixaSelecao v-model="herda" :rotulo="ta.herdarPermissoes" />

      <div v-if="!herda" class="flex flex-col gap-3 rounded-xl border border-borda bg-canvas p-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <CampoSelecao v-model="novoBeneficiario" rotulo="Beneficiário" :opcoes="opcoesBeneficiario" />
          <CampoSelecao v-model="novoNivel" rotulo="Nível" :opcoes="opcoesNivel" />
          <div class="flex items-end">
            <BotaoBase variacao="secundario" :icone="Plus" class="w-full" @click="adicionarRegra">
              {{ t.comum.adicionar }}
            </BotaoBase>
          </div>
        </div>

        <BuscaPessoa v-if="novoBeneficiario === 'USUARIO'" v-model="pessoaSelecionada" rotulo="Pessoa" :buscar="buscarColaboradores" />
        <CampoSelecao
          v-else-if="novoBeneficiario !== 'TODOS'"
          v-model="criterioSelecionadoId"
          rotulo="Selecionar"
          :opcoes="opcoesCriterio.map((o) => ({ valor: String(o.id), rotulo: o.nome }))"
        />

        <ul v-if="permissoes.length > 0" class="divide-y divide-borda rounded-lg border border-borda bg-superficie px-3">
          <li v-for="(p, i) in permissoes" :key="`${p.beneficiario}-${p.beneficiario_id}`" class="flex items-center justify-between py-2 text-sm">
            <span>
              <strong>{{ ta.beneficiarios[p.beneficiario] }}</strong>
              <span v-if="p.beneficiario_id" class="numeros ml-1 text-xs text-texto-apagado">#{{ p.beneficiario_id }}</span>
              — {{ ta.niveis[p.nivel] }}
            </span>
            <button type="button" class="text-texto-apagado hover:text-perigo" aria-label="Remover regra" @click="removerRegra(i)">
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>

      <div class="flex justify-end gap-2 border-t border-borda pt-3">
        <BotaoBase variacao="fantasma" @click="emit('update:aberto', false)">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </div>
  </ModalBase>
</template>
