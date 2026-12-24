<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Trash2 } from 'lucide-vue-next';
import type { ModuloCodigo, PerfilAcessoDto, UsuarioDto, UsuarioPerfilDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { atribuirPerfil, listarPerfisAcesso, listarPerfisDoUsuario, removerPerfilDoUsuario } from '@/servicos/acessos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { ROTULO_MODULO } from '@/utils/modulos';

/** RF-ADM-05: perfis atribuídos ao usuário, inclusive administrador de um módulo. */
const props = defineProps<{ aberto: boolean; usuario: UsuarioDto | null }>();
const emit = defineEmits<{ fechar: [] }>();
const t = useMensagens();
const toast = useToastStore();
const tu = t.admin.usuarios;

const vinculos = ref<UsuarioPerfilDto[]>([]);
const perfis = ref<PerfilAcessoDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const perfilId = ref<number | null>(null);
const modulo = ref<ModuloCodigo | null>(null);
const erroPerfil = ref<string | undefined>();
const salvando = ref(false);

const opcoesPerfil = computed(() => perfis.value.filter((p) => p.ativo).map((p) => ({ valor: p.id, rotulo: p.nome })));
const opcoesModulo = (Object.entries(ROTULO_MODULO) as [ModuloCodigo, string][]).map(([valor, rotulo]) => ({ valor, rotulo }));

async function carregar(): Promise<void> {
  if (!props.usuario) return;
  carregando.value = true;
  erro.value = null;
  try {
    [vinculos.value, perfis.value] = await Promise.all([listarPerfisDoUsuario(props.usuario.id), listarPerfisAcesso()]);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function atribuir(): Promise<void> {
  if (!props.usuario) return;
  if (perfilId.value === null) {
    erroPerfil.value = t.comum.campoObrigatorio;
    return;
  }
  erroPerfil.value = undefined;
  salvando.value = true;
  try {
    const v = await atribuirPerfil(props.usuario.id, perfilId.value, modulo.value);
    vinculos.value = [...vinculos.value, v];
    perfilId.value = null;
    modulo.value = null;
    toast.sucesso(tu.perfilAtribuido);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function remover(v: UsuarioPerfilDto): Promise<void> {
  if (!props.usuario) return;
  try {
    await removerPerfilDoUsuario(props.usuario.id, v.id);
    vinculos.value = vinculos.value.filter((x) => x.id !== v.id);
    toast.sucesso(tu.perfilRemovido);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(
  () => props.aberto,
  (a) => {
    if (a) {
      perfilId.value = null;
      modulo.value = null;
      void carregar();
    }
  },
);
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="usuario ? tu.perfisTitulo(usuario.nome) : ''" largura="lg" @fechar="emit('fechar')">
    <EstadoCarregando v-if="carregando" :linhas="3" />
    <EstadoErro v-else-if="erro" :mensagem="erro" compacto @tentar="carregar" />
    <template v-else>
      <EstadoVazio v-if="vinculos.length === 0" :titulo="tu.perfisVazio" compacto />
      <ul v-else class="divide-y divide-borda rounded-xl border border-borda">
        <li v-for="v in vinculos" :key="v.id" class="flex items-center justify-between gap-3 px-3 py-2">
          <div>
            <p class="text-sm font-medium text-texto">{{ v.nome }}</p>
            <p class="text-xs text-texto-apagado">{{ v.modulo ? (ROTULO_MODULO[v.modulo] ?? v.modulo) : tu.todosModulos }}</p>
          </div>
          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-perigo-suave hover:text-perigo focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
            :aria-label="tu.removerPerfil(v.nome)"
            @click="remover(v)"
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <form class="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" @submit.prevent="atribuir">
        <CampoSelecao v-model="perfilId" :opcoes="opcoesPerfil" :rotulo="tu.perfil" obrigatorio :erro="erroPerfil" />
        <CampoSelecao v-model="modulo" :opcoes="opcoesModulo" :rotulo="tu.moduloOpcional" :placeholder="tu.todosModulos" />
        <BotaoBase tipo="submit" :carregando="salvando">{{ tu.atribuir }}</BotaoBase>
      </form>
    </template>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.fechar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
