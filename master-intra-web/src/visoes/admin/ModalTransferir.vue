<script setup lang="ts">
import { ref, watch } from 'vue';
import type { UsuarioDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { transferirAtividades } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';

/** RF-ADM-10: transferência de atividades pendentes para outro colaborador ativo. */
const props = defineProps<{ aberto: boolean; usuario: UsuarioDto | null }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const toast = useToastStore();
const tu = t.admin.usuarios;

const destino = ref<PessoaEncontrada | null>(null);
const erro = ref<string | undefined>();
const salvando = ref(false);

watch(
  () => props.aberto,
  (a) => {
    if (a) {
      destino.value = null;
      erro.value = undefined;
    }
  },
);

async function confirmar(): Promise<void> {
  if (!props.usuario) return;
  if (!destino.value) {
    erro.value = t.comum.campoObrigatorio;
    return;
  }
  salvando.value = true;
  try {
    const r = await transferirAtividades(props.usuario.id, destino.value.id);
    toast.sucesso(tu.transferido(r.itens.reduce((s, i) => s + i.quantidade, 0)));
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="usuario ? tu.transferirTitulo(usuario.nome) : ''" :descricao="tu.transferirTexto" @fechar="emit('fechar')">
    <BuscaPessoa v-model="destino" :rotulo="tu.destino" :buscar="buscarUsuariosAtivos" obrigatorio :erro="erro" :ajuda="tu.digiteParaBuscar" :ignorar="usuario ? [usuario.id] : []" />
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="confirmar">{{ tu.transferir }}</BotaoBase>
    </template>
  </ModalBase>
</template>
