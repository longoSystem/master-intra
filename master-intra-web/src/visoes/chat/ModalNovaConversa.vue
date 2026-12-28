<script setup lang="ts">
import { computed, ref } from 'vue';
import { X } from 'lucide-vue-next';
import { TipoConversa, type ConversaResumoDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { criarConversa } from '@/servicos/chat';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

defineProps<{ aberto: boolean }>();
const emit = defineEmits<{ fechar: []; criada: [conversa: ConversaResumoDto] }>();

const t = useMensagens();
const tc = t.chat.modalConversa;
const auth = useAuthStore();
const toast = useToastStore();

const tipo = ref<TipoConversa>(TipoConversa.INDIVIDUAL);
const tituloGrupo = ref('');
const pessoaSelecionada = ref<PessoaEncontrada | null>(null);
const selecionados = ref<PessoaEncontrada[]>([]);
const salvando = ref(false);
const erroForm = ref<string | undefined>();

const opcoesTipo = computed(() => [
  { valor: TipoConversa.INDIVIDUAL, rotulo: tc.individual },
  { valor: TipoConversa.GRUPO, rotulo: tc.grupo },
]);

const idsIgnorados = computed(() => {
  const eu = auth.usuario?.id ? [auth.usuario.id] : [];
  return [...eu, ...selecionados.value.map((p) => p.id)];
});

async function buscarColegas(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo ?? n.departamento }));
}

function adicionarPessoa(p: PessoaEncontrada | null): void {
  if (!p) return;
  if (tipo.value === TipoConversa.INDIVIDUAL) {
    selecionados.value = [p];
  } else if (!selecionados.value.some((s) => s.id === p.id)) {
    selecionados.value.push(p);
  }
  pessoaSelecionada.value = null;
}

function removerPessoa(id: number): void {
  selecionados.value = selecionados.value.filter((p) => p.id !== id);
}

async function salvar(): Promise<void> {
  erroForm.value = undefined;
  if (selecionados.value.length === 0) {
    erroForm.value = t.comum.obrigatorio;
    return;
  }
  if (tipo.value === TipoConversa.GRUPO && !tituloGrupo.value.trim()) {
    erroForm.value = t.comum.obrigatorio;
    return;
  }
  salvando.value = true;
  try {
    const conversa = await criarConversa({
      tipo: tipo.value,
      titulo: tipo.value === TipoConversa.GRUPO ? tituloGrupo.value.trim() : null,
      participantes_ids: selecionados.value.map((p) => p.id),
    });
    emit('criada', conversa);
    tituloGrupo.value = '';
    selecionados.value = [];
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tc.titulo" @fechar="emit('fechar')">
    <form class="space-y-4" @submit.prevent="salvar">
      <div>
        <span class="mb-1.5 block text-sm font-medium text-texto">{{ tc.tipo }}</span>
        <ControleSegmentado v-model="tipo" :opcoes="opcoesTipo" :rotulo="tc.tipo" />
      </div>

      <CampoTexto
        v-if="tipo === TipoConversa.GRUPO"
        v-model="tituloGrupo"
        :rotulo="tc.tituloGrupo"
        obrigatorio
      />

      <BuscaPessoa
        :model-value="pessoaSelecionada"
        :rotulo="tc.participantes"
        :buscar="buscarColegas"
        :ignorar="idsIgnorados"
        obrigatorio
        :erro="erroForm"
        @update:model-value="adicionarPessoa"
      />

      <ul v-if="selecionados.length" class="flex flex-wrap gap-2">
        <li
          v-for="p in selecionados"
          :key="p.id"
          class="inline-flex items-center gap-1.5 rounded-full bg-primaria-suave px-3 py-1 text-xs font-medium text-primaria"
        >
          <span>{{ p.nome }}</span>
          <button
            type="button"
            class="rounded-full p-0.5 hover:bg-primaria/10"
            :aria-label="`${t.comum.excluir} ${p.nome}`"
            @click="removerPessoa(p.id)"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </li>
      </ul>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variante="fantasma" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ tc.criar }}</BotaoBase>
      </div>
    </form>
  </ModalBase>
</template>
