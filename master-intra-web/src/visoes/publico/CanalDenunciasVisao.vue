<script setup lang="ts">
import { computed, ref } from 'vue';
import { CheckCircle2, Copy, Search, ShieldAlert } from 'lucide-vue-next';
import { useRoute } from 'vue-router';
import type { DenunciaPublicaDto } from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import { TEMPO_MINIMO_FORM_MS, TOM_STATUS_DENUNCIA, validarAntiAutomacaoLocal } from '@/composables/useExtranet';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { consultarDenunciaPublica, registrarDenunciaPublica } from '@/servicos/extranet';
import { useEmpresaStore } from '@/stores/empresa';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

type AbaCanal = 'registrar' | 'acompanhar';

const t = useMensagens();
const rota = useRoute();
const empresa = useEmpresaStore();
const toast = useToastStore();

const aba = ref<AbaCanal>('registrar');
const abas = computed<readonly Aba<AbaCanal>[]>(() => [
  { valor: 'registrar', rotulo: t.canalDenuncias.abas.registrar, icone: ShieldAlert },
  { valor: 'acompanhar', rotulo: t.canalDenuncias.abas.acompanhar, icone: Search },
]);

const slug = ref(String(rota.params['slug'] ?? empresa.codigo ?? ''));
const categoria = ref<string>(t.canalDenuncias.categorias[0]);
const descricao = ref('');
const honeypot = ref('');
const iniciadoEmMs = ref(Date.now());
const enviando = ref(false);
const erroRegistro = ref<string | null>(null);
const denunciaRegistrada = ref<DenunciaPublicaDto | null>(null);

const protocoloConsulta = ref('');
const consultando = ref(false);
const erroConsulta = ref<string | null>(null);
const denunciaConsultada = ref<DenunciaPublicaDto | null>(null);

const opcoesCategoria = computed(() =>
  t.canalDenuncias.categorias.map((c) => ({ valor: c, rotulo: c })),
);

async function registrar(): Promise<void> {
  erroRegistro.value = null;
  if (!slug.value.trim() || !categoria.value.trim() || descricao.value.trim().length < 10) {
    erroRegistro.value = t.comum.campoObrigatorio;
    return;
  }
  if (!validarAntiAutomacaoLocal(honeypot.value, iniciadoEmMs.value)) {
    erroRegistro.value = t.trabalheConosco.tempoMinimoErro;
    return;
  }
  enviando.value = true;
  try {
    denunciaRegistrada.value = await registrarDenunciaPublica(slug.value.trim(), {
      categoria: categoria.value,
      descricao: descricao.value.trim(),
      honeypot: honeypot.value,
      iniciado_em_ms: Math.min(iniciadoEmMs.value, Date.now() - TEMPO_MINIMO_FORM_MS),
    });
    descricao.value = '';
  } catch (e) {
    erroRegistro.value = extrairErro(e).mensagem;
  } finally {
    enviando.value = false;
  }
}

async function consultar(): Promise<void> {
  erroConsulta.value = null;
  denunciaConsultada.value = null;
  if (!slug.value.trim() || !protocoloConsulta.value.trim()) {
    erroConsulta.value = t.comum.campoObrigatorio;
    return;
  }
  consultando.value = true;
  try {
    denunciaConsultada.value = await consultarDenunciaPublica(slug.value.trim(), protocoloConsulta.value.trim());
  } catch (e) {
    const info = extrairErro(e);
    erroConsulta.value = info.status === 404 ? t.canalDenuncias.naoEncontrado : info.mensagem;
  } finally {
    consultando.value = false;
  }
}

async function copiarProtocolo(valor: string): Promise<void> {
  await navigator.clipboard?.writeText(valor);
  toast.sucesso(t.canalDenuncias.protocoloCopiado);
}
</script>

<template>
  <div class="min-h-screen bg-canvas text-texto">
    <header class="border-b border-borda bg-superficie">
      <div class="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
        <span class="font-titulo text-lg font-bold tracking-tight text-texto">{{ t.canalDenuncias.titulo }}</span>
        <RouterLink to="/login" class="text-sm font-medium text-primaria hover:underline">
          {{ t.extranet.convite.irLogin }}
        </RouterLink>
      </div>
    </header>

    <main class="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <section class="space-y-2">
        <h1 class="font-titulo text-3xl font-bold tracking-tight text-texto sm:text-4xl">{{ t.canalDenuncias.titulo }}</h1>
        <p class="max-w-[65ch] text-base text-texto-secundario">{{ t.canalDenuncias.subtitulo }}</p>
      </section>

      <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.canalDenuncias.titulo" />

      <section v-if="aba === 'registrar'" class="rounded-2xl border border-borda bg-superficie p-6 sm:p-8">
        <div v-if="denunciaRegistrada" class="space-y-4">
          <div class="flex items-center gap-3 text-sucesso">
            <CheckCircle2 class="h-7 w-7 shrink-0" aria-hidden="true" />
            <h2 class="font-titulo text-xl font-bold text-texto">{{ t.canalDenuncias.protocoloGeradoTitulo }}</h2>
          </div>
          <p class="text-sm text-texto-secundario">{{ t.canalDenuncias.protocoloGeradoTexto }}</p>
          <div class="flex flex-wrap items-center gap-3 rounded-xl border border-borda bg-canvas p-4">
            <span class="numeros font-mono text-lg font-bold text-texto">{{ denunciaRegistrada.protocolo }}</span>
            <BotaoBase variante="secundario" tamanho="sm" :icone="Copy" @click="copiarProtocolo(denunciaRegistrada.protocolo)">
              {{ t.canalDenuncias.copiarProtocolo }}
            </BotaoBase>
          </div>
          <BotaoBase variante="fantasma" @click="denunciaRegistrada = null">{{ t.canalDenuncias.abas.registrar }}</BotaoBase>
        </div>

        <form v-else class="space-y-4" @submit.prevent="registrar">
          <p v-if="erroRegistro" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
            {{ erroRegistro }}
          </p>

          <div class="sr-only" aria-hidden="true">
            <label for="hp-denuncia">Não preencher</label>
            <input id="hp-denuncia" v-model="honeypot" type="text" tabindex="-1" autocomplete="off" />
          </div>

          <CampoTexto v-if="!rota.params['slug']" v-model="slug" :rotulo="t.canalDenuncias.empresa" obrigatorio />
          <CampoSelecao v-model="categoria" :rotulo="t.canalDenuncias.categoria" :opcoes="opcoesCategoria" obrigatorio />
          <CampoAreaTexto
            v-model="descricao"
            :rotulo="t.canalDenuncias.descricao"
            :ajuda="t.canalDenuncias.descricaoAjuda"
            :linhas="6"
            obrigatorio
          />

          <div class="pt-2">
            <BotaoBase tipo="submit" :carregando="enviando">{{ t.canalDenuncias.enviar }}</BotaoBase>
          </div>
        </form>
      </section>

      <section v-else class="space-y-4 rounded-2xl border border-borda bg-superficie p-6 sm:p-8">
        <form class="flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="consultar">
          <div v-if="!rota.params['slug']" class="sm:w-48">
            <CampoTexto v-model="slug" :rotulo="t.canalDenuncias.empresa" obrigatorio />
          </div>
          <div class="flex-1">
            <CampoTexto v-model="protocoloConsulta" :rotulo="t.canalDenuncias.protocolo" obrigatorio />
          </div>
          <BotaoBase tipo="submit" :carregando="consultando">{{ t.canalDenuncias.consultar }}</BotaoBase>
        </form>

        <p v-if="erroConsulta" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
          {{ erroConsulta }}
        </p>

        <div v-if="denunciaConsultada" class="space-y-3 rounded-xl border border-borda bg-canvas p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="numeros text-sm font-semibold text-texto">{{ denunciaConsultada.protocolo }}</span>
            <EtiquetaStatus
              :texto="t.canalDenuncias.status[denunciaConsultada.status]"
              :tom="TOM_STATUS_DENUNCIA[denunciaConsultada.status]"
            />
          </div>
          <p class="text-sm text-texto-secundario">{{ denunciaConsultada.categoria }}</p>
          <p class="numeros text-xs text-texto-apagado">{{ formatarData(denunciaConsultada.atualizado_em) }}</p>
          <div v-if="denunciaConsultada.resposta_publica" class="rounded-lg border border-borda bg-superficie p-4">
            <p class="text-xs font-semibold text-texto-secundario">{{ t.canalDenuncias.respostaEquipe }}</p>
            <p class="mt-1 whitespace-pre-line text-sm text-texto">{{ denunciaConsultada.resposta_publica }}</p>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>
