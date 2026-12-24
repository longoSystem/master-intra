<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Briefcase, Cake, PartyPopper } from 'lucide-vue-next';
import type { FiltroAniversariantes, TipoMensagemAniversario } from '@master-intra/contratos';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarAniversariantes, listarAniversariosContatos, listarTempoDeCasa } from '@/servicos/aniversariantes';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { FUSO_PADRAO } from '@/utils/formatacao';
import ModalParabens from '@/visoes/aniversariantes/ModalParabens.vue';
import { FILTROS_PERIODO, formatarDiaMes } from '@/visoes/aniversariantes/regrasAniversario';

type AbaAniversario = 'aniversariantes' | 'tempo-de-casa' | 'contatos';
const ABAS: readonly AbaAniversario[] = ['aniversariantes', 'tempo-de-casa', 'contatos'];

interface ItemData {
  readonly chave: string;
  readonly pessoaId: number | null;
  readonly nome: string;
  readonly detalhe: string;
  readonly dia: number;
  readonly mes: number;
  readonly hoje: boolean;
  readonly anos: number | null;
}

/** RF-ANI-01..05: aniversariantes, tempo de casa e contatos externos; nunca ano nem idade (RN-ANI-01). */
const t = useMensagens();
const ta = t.aniversariantes;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();

const abas = ABAS.map((valor) => ({ valor, rotulo: ta.abas[valor] }));
const abasRef = ref<{ idPainel: (v: AbaAniversario) => string } | null>(null);
const aba = ref<AbaAniversario>(ABAS.find((a) => a === rota.params['aba']) ?? 'aniversariantes');
const filtro = ref<FiltroAniversariantes>('ESTE_MES');
const mes = ref<number | null>(Number(new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: FUSO_PADRAO }).format(new Date())));
const opcoesFiltro = FILTROS_PERIODO.map((valor) => ({ valor, rotulo: ta.filtros[valor] }));
const opcoesMes = ta.meses.map((rotulo, i) => ({ valor: i + 1, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1) }));

const itens = ref<ItemData[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const homenageado = ref<{ id: number; nome: string } | null>(null);
const podeParabenizar = computed(() => auth.pode('ANI', 'CRIAR') && aba.value !== 'contatos');
const tipoMensagem = computed<TipoMensagemAniversario>(() => (aba.value === 'tempo-de-casa' ? 'TEMPO_CASA' : 'ANIVERSARIO'));

function hojeEm(dia: number, m: number): boolean {
  const partes = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'numeric', timeZone: FUSO_PADRAO }).formatToParts(new Date());
  const valor = (tipo: string): number => Number(partes.find((p) => p.type === tipo)?.value);
  return valor('day') === dia && valor('month') === m;
}

function detalhe(...partes: (string | null)[]): string {
  return partes.filter((p): p is string => Boolean(p)).join(' · ');
}

/** A ordem é a da API (relativa ao período, inclusive na virada do ano). */
let sequencia = 0;
async function carregar(): Promise<void> {
  if (filtro.value === 'POR_MES' && !mes.value) return;
  const atual = ++sequencia;
  carregando.value = true;
  erro.value = null;
  const f = { filtro: filtro.value, mes: mes.value };
  try {
    let novos: ItemData[];
    if (aba.value === 'aniversariantes') {
      novos = (await listarAniversariantes(f)).map((a) => ({
        chave: `u${a.usuario.id}`, pessoaId: a.usuario.id, nome: a.usuario.nome, detalhe: detalhe(a.usuario.unidade, a.usuario.departamento, a.usuario.cargo),
        dia: a.dia, mes: a.mes, hoje: a.hoje, anos: null,
      }));
    } else if (aba.value === 'tempo-de-casa') {
      novos = (await listarTempoDeCasa(f)).map((a) => ({
        chave: `u${a.usuario.id}`, pessoaId: a.usuario.id, nome: a.usuario.nome, detalhe: detalhe(a.usuario.unidade, a.usuario.departamento, a.usuario.cargo),
        dia: a.dia, mes: a.mes, hoje: a.hoje, anos: a.anos,
      }));
    } else {
      novos = (await listarAniversariosContatos(f)).map((c) => ({
        chave: `c${c.contato.id}`, pessoaId: null, nome: c.contato.nome, detalhe: c.contato.organizacao ?? '',
        dia: c.dia, mes: c.mes, hoje: hojeEm(c.dia, c.mes), anos: null,
      }));
    }
    if (atual === sequencia) itens.value = novos;
  } catch (e) {
    if (atual === sequencia) erro.value = extrairErro(e).mensagem;
  } finally {
    if (atual === sequencia) carregando.value = false;
  }
}

watch(aba, (a) => void roteador.replace({ name: 'aniversariantes', params: { aba: a === 'aniversariantes' ? undefined : a } }));
watch([aba, filtro, mes], () => void carregar(), { immediate: true });
</script>

<template>
  <LayoutModulo :titulo="ta.titulo" :subtitulo="ta.subtitulo" :migalhas="[{ rotulo: ta.titulo }]">
    <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="ta.titulo" />

    <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-4 focus:outline-none">
      <div class="flex flex-wrap items-end gap-3">
        <ControleSegmentado v-model="filtro" :opcoes="opcoesFiltro" :rotulo="ta.periodo" />
        <CampoSelecao v-if="filtro === 'POR_MES'" v-model="mes" :rotulo="ta.mes" :opcoes="opcoesMes" class="w-48" />
      </div>

      <div class="mt-4">
        <EstadoCarregando v-if="carregando" :linhas="4" />
        <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
        <EstadoVazio v-else-if="!itens.length" :icone="Cake" :titulo="ta.vazio" :texto="ta.vazioTexto" />
        <ul v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" :aria-label="ta.lista">
          <li v-for="item in itens" :key="item.chave" class="superficie flex flex-col gap-3 p-4" :class="item.hoje ? 'border-destaque/60' : ''">
            <div class="flex items-start gap-3">
              <Avatar :nome="item.nome" tamanho="md" />
              <div class="min-w-0 flex-1">
                <RouterLink v-if="item.pessoaId" :to="`/perfil/${item.pessoaId}`" class="block truncate font-semibold text-texto hover:underline">{{ item.nome }}</RouterLink>
                <p v-else class="truncate font-semibold text-texto">{{ item.nome }}</p>
                <p v-if="item.detalhe" class="mt-0.5 text-sm text-texto-secundario">{{ item.detalhe }}</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="flex items-center gap-2 text-sm text-texto">
                <component :is="aba === 'tempo-de-casa' ? Briefcase : Cake" class="size-4 text-texto-apagado" aria-hidden="true" />
                <span class="numeros">{{ formatarDiaMes(item.dia, item.mes) }}</span>
                <span v-if="item.anos !== null" class="numeros text-texto-secundario">· {{ ta.anosCasa(item.anos) }}</span>
              </p>
              <EtiquetaStatus v-if="item.hoje" :texto="ta.hoje" tom="sucesso" :icone="PartyPopper" />
            </div>
            <BotaoBase
              v-if="podeParabenizar && item.pessoaId && item.pessoaId !== auth.usuario?.id"
              variante="secundario"
              tamanho="sm"
              :icone="PartyPopper"
              @click="homenageado = { id: item.pessoaId, nome: item.nome }"
            >
              {{ ta.darParabens }}
            </BotaoBase>
          </li>
        </ul>
      </div>
    </div>

    <ModalParabens :pessoa="homenageado" :tipo="tipoMensagem" @fechar="homenageado = null" @enviado="homenageado = null" />
  </LayoutModulo>
</template>
