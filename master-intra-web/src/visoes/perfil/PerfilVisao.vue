<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { HeartPulse } from 'lucide-vue-next';
import type { PerfilColaboradorDto, PerfilProprioDto } from '@master-intra/contratos';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import AbaCurriculo from '@/visoes/perfil/AbaCurriculo.vue';
import AbaFichaMedica from '@/visoes/perfil/AbaFichaMedica.vue';
import AbaLgpd from '@/visoes/perfil/AbaLgpd.vue';
import AbaLinhaTempo from '@/visoes/perfil/AbaLinhaTempo.vue';
import AbaQuadroOrganizacional from '@/visoes/perfil/AbaQuadroOrganizacional.vue';
import AbaSobreMim from '@/visoes/perfil/AbaSobreMim.vue';
import CabecalhoPerfil from '@/visoes/perfil/CabecalhoPerfil.vue';
import { useMensagens } from '@/composables/useMensagens';
import { ehNaoEncontrado } from '@/servicos/erros';
import { buscarFichaColega, buscarMeuPerfil, buscarPerfilColega } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';

type AbaPerfil = 'sobre' | 'linhaTempo' | 'organograma' | 'curriculo' | 'ficha' | 'lgpd';
const ABAS_PROPRIAS: readonly AbaPerfil[] = ['sobre', 'linhaTempo', 'organograma', 'curriculo', 'ficha', 'lgpd'];
const ABAS_COLEGA: readonly AbaPerfil[] = ['sobre', 'linhaTempo', 'organograma', 'curriculo'];

/** RF-PER-01..17: perfil próprio (6 abas) ou de um colega (sem ficha/LGPD; 404 → não encontrado). */
const t = useMensagens();
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();
const abasRef = ref<{ idPainel: (valor: AbaPerfil) => string } | null>(null);

const perfil = ref<PerfilColaboradorDto | null>(null);
const proprio = ref<PerfilProprioDto | null>(null);
const fichaLiberada = ref(false);
const carregando = ref(true);
const erro = ref(false);

const idRota = computed(() => (rota.params['usuarioId'] ? Number(rota.params['usuarioId']) : null));
const ehProprio = computed(() => idRota.value === null || idRota.value === auth.usuario?.id);
const permitidas = computed(() => (ehProprio.value ? ABAS_PROPRIAS : ABAS_COLEGA));
const abas = computed(() => permitidas.value.map((valor) => ({ valor, rotulo: t.perfil.abas[valor] })));
const aba = computed<AbaPerfil>({
  get: () => {
    const q = rota.query['aba'];
    return typeof q === 'string' && (permitidas.value as readonly string[]).includes(q) ? (q as AbaPerfil) : 'sobre';
  },
  set: (valor) => void roteador.replace({ query: { ...rota.query, aba: valor } }),
});
const titulo = computed(() => (ehProprio.value ? t.perfil.titulo : t.perfil.tituloColega));
const migalhas = computed(() => [{ rotulo: t.comum.inicioMigalha, para: '/' }, { rotulo: perfil.value && !ehProprio.value ? perfil.value.nome : titulo.value }]);

async function carregar(): Promise<void> {
  if (idRota.value !== null && (!Number.isInteger(idRota.value) || idRota.value <= 0)) {
    void roteador.replace({ name: 'sem-acesso' });
    return;
  }
  carregando.value = true;
  erro.value = false;
  fichaLiberada.value = false;
  try {
    if (ehProprio.value) {
      proprio.value = await buscarMeuPerfil();
      perfil.value = proprio.value;
    } else if (idRota.value !== null) {
      proprio.value = null;
      perfil.value = await buscarPerfilColega(idRota.value);
      void sondarFicha(idRota.value);
    }
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      void roteador.replace({ name: 'sem-acesso' });
      return;
    }
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

/** Atualiza após edições sem desmontar a aba atual. */
async function recarregar(): Promise<void> {
  try {
    if (ehProprio.value) {
      proprio.value = await buscarMeuPerfil();
      perfil.value = proprio.value;
    } else if (idRota.value !== null) perfil.value = await buscarPerfilColega(idRota.value);
  } catch {
    erro.value = true;
  }
}

/** Só mostra o atalho para a ficha do colega se houver concessão vigente (a API devolve 404 sem ela). */
async function sondarFicha(id: number): Promise<void> {
  try {
    await buscarFichaColega(id);
    fichaLiberada.value = true;
  } catch {
    fichaLiberada.value = false;
  }
}

watch(idRota, carregar, { immediate: true });
</script>

<template>
  <LayoutModulo :titulo="titulo" :subtitulo="ehProprio ? t.perfil.subtitulo : t.perfil.subtituloColega" :migalhas="migalhas">
    <template v-if="fichaLiberada && perfil" #acoes>
      <BotaoBase variante="secundario" :icone="HeartPulse" @click="roteador.push(`/perfil/${perfil.id}/ficha-medica`)">{{ t.perfil.ficha.verFicha }}</BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <div v-else-if="perfil" class="grid grid-cols-1 gap-5">
      <CabecalhoPerfil :perfil="perfil" :completude="proprio?.completude ?? null" />
      <div>
        <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="t.perfil.rotuloAbas" />
        <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-5 focus:outline-none">
          <AbaSobreMim v-if="aba === 'sobre'" :perfil="perfil" :proprio="proprio" @recarregar="recarregar" />
          <AbaLinhaTempo v-else-if="aba === 'linhaTempo'" :usuario-id="perfil.id" :nome="perfil.apelido ?? perfil.nome" :proprio="ehProprio" />
          <AbaQuadroOrganizacional v-else-if="aba === 'organograma'" :usuario-id="perfil.id" />
          <AbaCurriculo v-else-if="aba === 'curriculo'" :itens="perfil.curriculo" :proprio="ehProprio" @recarregar="recarregar" />
          <AbaFichaMedica v-else-if="aba === 'ficha'" :titular-id="perfil.id" />
          <AbaLgpd v-else />
        </div>
      </div>
    </div>
  </LayoutModulo>
</template>
