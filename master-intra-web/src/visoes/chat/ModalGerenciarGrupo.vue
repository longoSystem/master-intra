<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Shield, UserMinus, LogOut } from 'lucide-vue-next';
import type { ConversaResumoDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  adicionarParticipante,
  alterarAdminParticipante,
  atualizarGrupo,
  removerOuSairParticipante,
} from '@/servicos/chat';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{ aberto: boolean; conversa: ConversaResumoDto | null }>();
const emit = defineEmits<{ fechar: []; atualizada: [conversa: ConversaResumoDto]; saiu: [id: number] }>();

const t = useMensagens();
const tg = t.chat.modalGrupo;
const auth = useAuthStore();
const toast = useToastStore();

const titulo = ref('');
const pessoaNova = ref<PessoaEncontrada | null>(null);
const salvando = ref(false);

watch(
  () => props.conversa,
  (c) => {
    titulo.value = c?.titulo ?? '';
  },
  { immediate: true },
);

const participantesAtivos = computed(() => (props.conversa?.participantes ?? []).filter((p) => !p.saiu_em));
const souAdmin = computed(() =>
  participantesAtivos.value.some((p) => p.usuario.id === auth.usuario?.id && p.admin),
);
const idsIgnorados = computed(() => participantesAtivos.value.map((p) => p.usuario.id));

async function buscarColegas(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo ?? n.departamento }));
}

async function salvarNome(): Promise<void> {
  if (!props.conversa || !titulo.value.trim()) return;
  salvando.value = true;
  try {
    const atualizada = await atualizarGrupo(props.conversa.id, { titulo: titulo.value.trim() });
    emit('atualizada', atualizada);
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function aoAdicionar(p: PessoaEncontrada | null): Promise<void> {
  if (!p || !props.conversa) return;
  pessoaNova.value = null;
  try {
    const atualizada = await adicionarParticipante(props.conversa.id, { usuario_id: p.id, admin: false });
    emit('atualizada', atualizada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function alternarAdmin(usuarioId: number, admin: boolean): Promise<void> {
  if (!props.conversa) return;
  try {
    const atualizada = await alterarAdminParticipante(props.conversa.id, { usuario_id: usuarioId, admin });
    emit('atualizada', atualizada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function remover(usuarioId: number): Promise<void> {
  if (!props.conversa) return;
  try {
    await removerOuSairParticipante(props.conversa.id, usuarioId);
    if (usuarioId === auth.usuario?.id) {
      emit('saiu', props.conversa.id);
      emit('fechar');
    } else {
      const restantes = props.conversa.participantes.filter((p) => p.usuario.id !== usuarioId);
      emit('atualizada', { ...props.conversa, participantes: restantes });
    }
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tg.titulo" @fechar="emit('fechar')">
    <div v-if="conversa" class="space-y-5">
      <form v-if="souAdmin" class="flex items-end gap-2" @submit.prevent="salvarNome">
        <div class="flex-1">
          <CampoTexto v-model="titulo" :rotulo="tg.nomeGrupo" obrigatorio />
        </div>
        <BotaoBase tipo="submit" :carregando="salvando">{{ tg.salvarNome }}</BotaoBase>
      </form>

      <BuscaPessoa
        v-if="souAdmin"
        :model-value="pessoaNova"
        :rotulo="tg.adicionarParticipante"
        :buscar="buscarColegas"
        :ignorar="idsIgnorados"
        @update:model-value="aoAdicionar"
      />

      <ul class="divide-y divide-borda rounded-xl border border-borda">
        <li v-for="p in participantesAtivos" :key="p.usuario.id" class="flex items-center justify-between gap-3 px-3 py-2.5">
          <div class="flex min-w-0 items-center gap-2.5">
            <Avatar :nome="p.usuario.nome" tamanho="sm" />
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-texto">{{ p.usuario.nome }}</p>
              <p v-if="p.admin" class="text-xs font-medium text-primaria">{{ tg.admin }}</p>
            </div>
          </div>
          <div v-if="souAdmin && p.usuario.id !== auth.usuario?.id" class="flex items-center gap-1">
            <BotaoBase
              variante="fantasma"
              tamanho="sm"
              :icone="Shield"
              :title="p.admin ? tg.removerAdmin : tg.tornarAdmin"
              @click="alternarAdmin(p.usuario.id, !p.admin)"
            >
              {{ p.admin ? tg.removerAdmin : tg.tornarAdmin }}
            </BotaoBase>
            <BotaoBase
              variante="fantasma"
              tamanho="sm"
              :icone="UserMinus"
              @click="remover(p.usuario.id)"
            >
              {{ tg.remover }}
            </BotaoBase>
          </div>
        </li>
      </ul>

      <div v-if="auth.usuario" class="flex justify-between border-t border-borda pt-4">
        <BotaoBase variante="perigo" tamanho="sm" :icone="LogOut" @click="remover(auth.usuario.id)">
          {{ tg.sair }}
        </BotaoBase>
        <BotaoBase variante="fantasma" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
      </div>
    </div>
  </ModalBase>
</template>
