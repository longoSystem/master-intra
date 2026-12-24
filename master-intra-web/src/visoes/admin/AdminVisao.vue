<script setup lang="ts">
import { computed, watchEffect, type Component } from 'vue';
import { Building2, HardDrive, Image, KeyRound, LayoutList, Mail, ScrollText, ShieldCheck, Users } from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { ehSecaoAdmin, secoesPermitidas, type SecaoAdmin } from '@/composables/useSecoesAdmin';
import { useMensagens } from '@/composables/useMensagens';
import { useAuthStore } from '@/stores/auth';
import SecaoArmazenamento from '@/visoes/admin/SecaoArmazenamento.vue';
import SecaoAuditoria from '@/visoes/admin/SecaoAuditoria.vue';
import SecaoComunicacao from '@/visoes/admin/SecaoComunicacao.vue';
import SecaoIdentidade from '@/visoes/admin/SecaoIdentidade.vue';
import SecaoMenu from '@/visoes/admin/SecaoMenu.vue';
import SecaoPerfis from '@/visoes/admin/SecaoPerfis.vue';
import SecaoSeguranca from '@/visoes/admin/SecaoSeguranca.vue';
import SecaoUsuarios from '@/visoes/admin/SecaoUsuarios.vue';

/** Administração: navegação lateral por seção; seção sem permissão = tela de não encontrado (CA-04). */
const t = useMensagens();
const auth = useAuthStore();
const rota = useRoute();
const roteador = useRouter();

const ICONES: Readonly<Record<SecaoAdmin, Component>> = {
  usuarios: Users,
  perfis: KeyRound,
  menu: LayoutList,
  identidade: Image,
  seguranca: ShieldCheck,
  auditoria: ScrollText,
  comunicacao: Mail,
  armazenamento: HardDrive,
};
const COMPONENTES: Readonly<Record<SecaoAdmin, Component>> = {
  usuarios: SecaoUsuarios,
  perfis: SecaoPerfis,
  menu: SecaoMenu,
  identidade: SecaoIdentidade,
  seguranca: SecaoSeguranca,
  auditoria: SecaoAuditoria,
  comunicacao: SecaoComunicacao,
  armazenamento: SecaoArmazenamento,
};

const permitidas = computed(() => secoesPermitidas((m, a) => auth.pode(m, a)));
const podeEstrutura = computed(() => auth.pode('EST', 'VISUALIZAR') || auth.pode('EST', 'GERENCIAR'));
const parametro = computed(() => rota.params['secao']);
const secao = computed<SecaoAdmin | null>(() => {
  const p = parametro.value;
  if (p === undefined || p === '') return permitidas.value[0] ?? null;
  return ehSecaoAdmin(p) && permitidas.value.includes(p) ? p : null;
});
const migalhas = computed(() => [{ rotulo: t.admin.titulo, para: '/admin' }, ...(secao.value ? [{ rotulo: t.admin.secoes[secao.value] }] : [])]);

watchEffect(() => {
  if (secao.value === null) void roteador.replace({ name: 'sem-acesso' });
});
</script>

<template>
  <LayoutModulo v-if="secao" :titulo="t.admin.secoes[secao]" :subtitulo="t.admin.subtitulo" :migalhas="migalhas">
    <template #menu>
      <ul class="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0" :aria-label="t.admin.rotuloSecoes">
        <li v-for="s in permitidas" :key="s" class="shrink-0">
          <RouterLink
            :to="`/admin/${s}`"
            class="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
            :class="s === secao ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto-secundario hover:bg-canvas hover:text-texto'"
            :aria-current="s === secao ? 'page' : undefined"
          >
            <component :is="ICONES[s]" class="h-4 w-4 shrink-0" aria-hidden="true" />
            {{ t.admin.secoes[s] }}
          </RouterLink>
        </li>
        <li v-if="podeEstrutura" class="shrink-0 lg:mt-2 lg:border-t lg:border-borda lg:pt-2">
          <RouterLink
            to="/estrutura"
            class="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-texto-secundario transition-colors duration-150 hover:bg-canvas hover:text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
          >
            <Building2 class="h-4 w-4 shrink-0" aria-hidden="true" />
            {{ t.admin.secoes.estrutura }}
          </RouterLink>
        </li>
      </ul>
    </template>
    <component :is="COMPONENTES[secao]" :key="secao" />
  </LayoutModulo>
</template>
