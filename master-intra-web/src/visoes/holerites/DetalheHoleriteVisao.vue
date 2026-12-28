<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { AlertTriangle, CheckCircle2, Download, Eye, EyeOff, Lock } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useHolerites } from '@/composables/useHolerites';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import NaoEncontradoVisao from '@/visoes/NaoEncontradoVisao.vue';

const route = useRoute();
const t = useMensagens();
const toast = useToastStore();

const {
  holeriteAtual,
  carregando,
  erro,
  naoEncontrado,
  exigeReautenticacao,
  revelarValores,
  abrirHolerite,
  confirmarIdentidade,
  alternarVisibilidadeValores,
  baixarPdf,
  registrarCiencia,
  apontarDivergencia,
  limparDadosSensiveis,
} = useHolerites();

const holeriteId = computed(() => Number(route.params['id']));
const senhaReauth = ref('');
const modalDivergenciaAberto = ref(false);
const descricaoDivergencia = ref('');

function formatarMoedaOuMascara(valor: number): string {
  if (!revelarValores.value) return 'R$ ••••••';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
}

async function enviarReautenticacao(): Promise<void> {
  if (!senhaReauth.value) return;
  const ok = await confirmarIdentidade(senhaReauth.value, holeriteId.value);
  if (ok) senhaReauth.value = '';
}

async function fazerDownloadPdf(): Promise<void> {
  if (!holeriteAtual.value) return;
  try {
    const blob = await baixarPdf(holeriteAtual.value.id);
    baixarArquivo(blob, `holerite-${holeriteAtual.value.competencia}.pdf`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function confirmarCiencia(): Promise<void> {
  if (!holeriteAtual.value) return;
  try {
    await registrarCiencia(holeriteAtual.value.id);
    toast.sucesso(t.holerites.detalhe.cienciaRegistrada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function enviarDivergencia(): Promise<void> {
  if (!holeriteAtual.value || !descricaoDivergencia.value.trim()) return;
  try {
    await apontarDivergencia(holeriteAtual.value.id, { descricao: descricaoDivergencia.value.trim() });
    modalDivergenciaAberto.value = false;
    descricaoDivergencia.value = '';
    toast.sucesso('Divergência registrada para análise do RH.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  if (Number.isFinite(holeriteId.value) && holeriteId.value > 0) {
    void abrirHolerite(holeriteId.value);
  } else {
    naoEncontrado.value = true;
  }
});

onUnmounted(() => {
  limparDadosSensiveis();
});
</script>

<template>
  <NaoEncontradoVisao v-if="naoEncontrado" />

  <LayoutModulo
    v-else
    :titulo="holeriteAtual ? `${holeriteAtual.tipo_nome} · ${holeriteAtual.competencia}` : t.holerites.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.holerites.titulo, para: '/holerites' },
      { rotulo: holeriteAtual?.competencia ?? '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />

    <section v-else-if="exigeReautenticacao" class="mx-auto max-w-md rounded-2xl border border-borda bg-superficie p-6">
      <div class="flex items-center gap-2 text-primaria">
        <Lock class="h-5 w-5" aria-hidden="true" />
        <h2 class="text-lg font-bold text-texto">{{ t.holerites.reautenticacao.titulo }}</h2>
      </div>
      <p class="mt-2 text-sm text-texto-secundario">{{ t.holerites.reautenticacao.descricao }}</p>
      <p v-if="erro" class="mt-2 text-sm text-perigo" role="alert">{{ erro }}</p>
      <form class="mt-4 space-y-4" @submit.prevent="enviarReautenticacao">
        <CampoTexto v-model="senhaReauth" tipo="password" :rotulo="t.holerites.reautenticacao.senha" obrigatorio />
        <BotaoBase tipo="submit" class="w-full">{{ t.holerites.reautenticacao.confirmar }}</BotaoBase>
      </form>
    </section>

    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="abrirHolerite(holeriteId)" />

    <div v-else-if="holeriteAtual" class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4">
        <div>
          <p class="text-sm font-semibold text-texto">{{ holeriteAtual.dados.nome_titular }}</p>
          <p class="text-xs text-texto-secundario">
            Matrícula: {{ holeriteAtual.dados.matricula ?? 'Não informada' }} · {{ t.holerites.detalhe.versao(holeriteAtual.versao) }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <BotaoBase variante="secundario" :icone="revelarValores ? EyeOff : Eye" @click="alternarVisibilidadeValores">
            {{ revelarValores ? t.holerites.detalhe.ocultar : t.holerites.detalhe.revelar }}
          </BotaoBase>
          <BotaoBase variante="secundario" :icone="Download" @click="fazerDownloadPdf">
            {{ t.holerites.detalhe.baixarPdf }}
          </BotaoBase>
          <BotaoBase v-if="!holeriteAtual.ciente" :icone="CheckCircle2" @click="confirmarCiencia">
            {{ t.holerites.detalhe.registrarCiencia }}
          </BotaoBase>
          <EtiquetaStatus v-else :texto="t.holerites.detalhe.cienciaRegistrada" tom="sucesso" :icone="CheckCircle2" />
          <BotaoBase variante="fantasma" :icone="AlertTriangle" @click="modalDivergenciaAberto = true">
            {{ t.holerites.detalhe.apontarDivergencia }}
          </BotaoBase>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-4">
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.salarioBase }}</p>
          <p class="mt-1 text-lg font-bold tabular-nums text-texto">{{ formatarMoedaOuMascara(holeriteAtual.dados.salario_base) }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.totalProventos }}</p>
          <p class="mt-1 text-lg font-bold tabular-nums text-sucesso">{{ formatarMoedaOuMascara(holeriteAtual.dados.total_proventos) }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.totalDescontos }}</p>
          <p class="mt-1 text-lg font-bold tabular-nums text-perigo">{{ formatarMoedaOuMascara(holeriteAtual.dados.total_descontos) }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-4">
          <p class="text-xs text-texto-apagado">{{ t.holerites.detalhe.valorLiquido }}</p>
          <p class="mt-1 text-xl font-bold tabular-nums text-primaria">{{ formatarMoedaOuMascara(holeriteAtual.dados.valor_liquido) }}</p>
        </div>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <section class="rounded-xl border border-borda bg-superficie p-4">
          <h2 class="text-sm font-bold text-texto">{{ t.holerites.detalhe.proventos }}</h2>
          <table class="mt-3 w-full text-sm">
            <tbody>
              <tr v-for="p in holeriteAtual.dados.proventos" :key="p.codigo" class="border-b border-borda/60 last:border-0">
                <td class="py-2 text-texto-apagado">{{ p.codigo }}</td>
                <td class="py-2 text-texto">{{ p.descricao }}</td>
                <td class="py-2 text-right font-medium tabular-nums text-texto">{{ formatarMoedaOuMascara(p.valor) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="rounded-xl border border-borda bg-superficie p-4">
          <h2 class="text-sm font-bold text-texto">{{ t.holerites.detalhe.descontos }}</h2>
          <table class="mt-3 w-full text-sm">
            <tbody>
              <tr v-for="d in holeriteAtual.dados.descontos" :key="d.codigo" class="border-b border-borda/60 last:border-0">
                <td class="py-2 text-texto-apagado">{{ d.codigo }}</td>
                <td class="py-2 text-texto">{{ d.descricao }}</td>
                <td class="py-2 text-right font-medium tabular-nums text-texto">{{ formatarMoedaOuMascara(d.valor) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <section v-if="holeriteAtual.divergencias.length" class="rounded-xl border border-borda bg-superficie p-4">
        <h2 class="text-sm font-bold text-texto">{{ t.holerites.detalhe.divergenciasTitulo }}</h2>
        <ul class="mt-2 space-y-2 text-sm">
          <li v-for="div in holeriteAtual.divergencias" :key="div.id" class="rounded-lg bg-canvas p-3">
            <p class="font-medium text-texto">{{ div.descricao }}</p>
            <p v-if="div.resposta_rh" class="mt-1 text-xs text-texto-secundario">RH: {{ div.resposta_rh }}</p>
          </li>
        </ul>
      </section>
    </div>

    <ModalBase :aberto="modalDivergenciaAberto" :titulo="t.holerites.detalhe.apontarDivergencia" @fechar="modalDivergenciaAberto = false">
      <form class="space-y-4" @submit.prevent="enviarDivergencia">
        <CampoAreaTexto
          v-model="descricaoDivergencia"
          :rotulo="t.holerites.detalhe.descricaoDivergencia"
          obrigatorio
          :linhas="4"
        />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalDivergenciaAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.holerites.detalhe.enviarDivergencia }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
