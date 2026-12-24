<script setup lang="ts">
import { ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { Mail, MessageCircle, Phone, UserRound } from 'lucide-vue-next';
import type { ColaboradorPainelDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import PainelLateral from '@/componentes/base/PainelLateral.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarColaborador } from '@/servicos/contatos';
import { useAuthStore } from '@/stores/auth';
import { formatarDiaMes } from '@/visoes/aniversariantes/regrasAniversario';
import { formatarTelefone } from '@/visoes/contatos/regrasContato';

/** RF-CTT-05/10: resumo lateral com "Acessar perfil" e ações de e-mail, ligação e conversa. */
const props = defineProps<{ colaboradorId: number | null }>();
const emit = defineEmits<{ fechar: [] }>();
const t = useMensagens();
const tp = t.contatos.painel;
const auth = useAuthStore();
const dados = ref<ColaboradorPainelDto | null>(null);
const carregando = ref(false);
const falhou = ref(false);

async function carregar(): Promise<void> {
  if (props.colaboradorId === null) return;
  carregando.value = true;
  falhou.value = false;
  dados.value = null;
  try {
    dados.value = await buscarColaborador(props.colaboradorId);
  } catch {
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

watch(() => props.colaboradorId, () => void carregar(), { immediate: true });

const acaoClasse =
  'flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-borda px-3 text-sm font-medium text-texto transition-colors duration-150 hover:border-primaria/60 hover:text-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria';
</script>

<template>
  <PainelLateral :aberto="colaboradorId !== null" :titulo="tp.titulo" @fechar="emit('fechar')">
    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="falhou" compacto @tentar="carregar" />
    <div v-else-if="dados" class="flex flex-col gap-5">
      <div class="flex items-center gap-3">
        <Avatar :nome="dados.nome" tamanho="lg" />
        <div class="min-w-0">
          <p class="truncate text-base font-semibold text-texto">{{ dados.nome }}</p>
          <p class="truncate text-sm text-texto-secundario">{{ [dados.cargo?.nome, dados.departamento?.nome].filter(Boolean).join(' · ') }}</p>
          <p v-if="dados.unidade" class="truncate text-sm text-texto-apagado">{{ dados.unidade.nome }}</p>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <a v-if="dados.email" :href="`mailto:${dados.email}`" :class="acaoClasse"><Mail class="size-4" aria-hidden="true" />{{ tp.enviarEmail }}</a>
        <a v-if="dados.telefone" :href="`tel:+${dados.telefone.length <= 11 ? '55' + dados.telefone : dados.telefone}`" :class="acaoClasse">
          <Phone class="size-4" aria-hidden="true" />{{ tp.ligar }}
        </a>
        <RouterLink v-if="auth.pode('CHT')" to="/chat" :class="acaoClasse"><MessageCircle class="size-4" aria-hidden="true" />{{ tp.conversar }}</RouterLink>
      </div>

      <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        <dt class="text-texto-secundario">{{ tp.email }}</dt>
        <dd class="break-all text-texto">{{ dados.email ?? tp.naoInformado }}</dd>
        <dt class="text-texto-secundario">{{ tp.telefone }}</dt>
        <dd class="numeros text-texto">{{ formatarTelefone(dados.telefone) || tp.naoInformado }}</dd>
        <dt class="text-texto-secundario">{{ tp.ramal }}</dt>
        <dd class="numeros text-texto">{{ dados.ramal ?? tp.naoInformado }}</dd>
        <dt class="text-texto-secundario">{{ tp.superior }}</dt>
        <dd class="text-texto">{{ dados.superior?.nome ?? tp.naoInformado }}</dd>
        <dt class="text-texto-secundario">{{ tp.aniversario }}</dt>
        <dd class="text-texto">{{ dados.aniversario ? formatarDiaMes(dados.aniversario.dia, dados.aniversario.mes) : tp.naoInformado }}</dd>
      </dl>
    </div>
    <template v-if="dados" #rodape>
      <RouterLink
        :to="`/perfil/${dados.id}`"
        class="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-primaria px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-primaria-forte focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
      >
        <UserRound class="size-4" aria-hidden="true" />{{ tp.acessarPerfil }}
      </RouterLink>
    </template>
  </PainelLateral>
</template>
