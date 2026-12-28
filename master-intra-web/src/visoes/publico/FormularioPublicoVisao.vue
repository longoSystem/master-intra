<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { CheckCircle2, ClipboardList } from 'lucide-vue-next';
import { useRoute } from 'vue-router';
import type { FormularioPublicoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import { TEMPO_MINIMO_FORM_MS, validarAntiAutomacaoLocal } from '@/composables/useExtranet';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { obterFormularioPublico, responderFormularioPublico } from '@/servicos/extranet';

const t = useMensagens();
const rota = useRoute();

const slug = String(rota.params['slug'] ?? '');
const formSlug = String(rota.params['formSlug'] ?? '');

const formulario = ref<FormularioPublicoDto | null>(null);
const carregando = ref(true);
const erro = ref<string | null>(null);
const enviando = ref(false);
const erroEnvio = ref<string | null>(null);
const concluido = ref(false);
const honeypot = ref('');
const iniciadoEmMs = ref(Date.now());

const respostasTexto = reactive<Record<string, string>>({});
const respostasNumero = reactive<Record<string, number | null>>({});
const respostasBooleano = reactive<Record<string, boolean>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const dados = await obterFormularioPublico(slug, formSlug);
    formulario.value = dados;
    for (const campo of dados.campos) {
      if (campo.tipo === 'NUMERO') respostasNumero[campo.chave] = null;
      else if (campo.tipo === 'BOOLEANO') respostasBooleano[campo.chave] = false;
      else respostasTexto[campo.chave] = '';
    }
    iniciadoEmMs.value = Date.now();
  } catch (e) {
    const info = extrairErro(e);
    erro.value = info.status === 404 ? t.formulariosPublicos.naoEncontrado : info.mensagem;
  } finally {
    carregando.value = false;
  }
}

async function enviar(): Promise<void> {
  if (!formulario.value) return;
  erroEnvio.value = null;
  if (!validarAntiAutomacaoLocal(honeypot.value, iniciadoEmMs.value)) {
    erroEnvio.value = t.trabalheConosco.tempoMinimoErro;
    return;
  }

  const mapa: Record<string, string | number | boolean | null> = {};
  for (const campo of formulario.value.campos) {
    if (campo.tipo === 'NUMERO') {
      const val = respostasNumero[campo.chave] ?? null;
      if (campo.obrigatorio && val === null) {
        erroEnvio.value = t.comum.campoObrigatorio;
        return;
      }
      mapa[campo.chave] = val;
    } else if (campo.tipo === 'BOOLEANO') {
      mapa[campo.chave] = Boolean(respostasBooleano[campo.chave]);
    } else {
      const val = (respostasTexto[campo.chave] ?? '').trim();
      if (campo.obrigatorio && !val) {
        erroEnvio.value = t.comum.campoObrigatorio;
        return;
      }
      mapa[campo.chave] = val || null;
    }
  }

  enviando.value = true;
  try {
    await responderFormularioPublico(slug, formSlug, {
      respostas: mapa,
      honeypot: honeypot.value,
      iniciado_em_ms: Math.min(iniciadoEmMs.value, Date.now() - TEMPO_MINIMO_FORM_MS),
    });
    concluido.value = true;
  } catch (e) {
    erroEnvio.value = extrairErro(e).mensagem;
  } finally {
    enviando.value = false;
  }
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <div class="min-h-screen bg-canvas px-4 py-10 text-texto sm:px-6">
    <main class="mx-auto max-w-2xl rounded-2xl border border-borda bg-superficie p-6 sm:p-8">
      <EstadoCarregando v-if="carregando" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

      <div v-else-if="concluido" class="space-y-4 py-6 text-center">
        <CheckCircle2 class="mx-auto h-10 w-10 text-sucesso" aria-hidden="true" />
        <h1 class="font-titulo text-2xl font-bold text-texto">{{ t.formulariosPublicos.sucessoTitulo }}</h1>
        <p class="text-sm text-texto-secundario">{{ t.formulariosPublicos.sucessoTexto }}</p>
      </div>

      <form v-else-if="formulario" class="space-y-5" @submit.prevent="enviar">
        <div class="flex items-start gap-3">
          <ClipboardList class="mt-1 h-6 w-6 shrink-0 text-primaria" aria-hidden="true" />
          <div>
            <h1 class="font-titulo text-2xl font-bold text-texto">{{ formulario.titulo }}</h1>
            <p v-if="formulario.descricao" class="mt-1 text-sm text-texto-secundario">{{ formulario.descricao }}</p>
          </div>
        </div>

        <p v-if="erroEnvio" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
          {{ erroEnvio }}
        </p>

        <div class="sr-only" aria-hidden="true">
          <label for="hp-form-pub">Não preencher</label>
          <input id="hp-form-pub" v-model="honeypot" type="text" tabindex="-1" autocomplete="off" />
        </div>

        <div v-for="campo in formulario.campos" :key="campo.chave" class="space-y-1">
          <CampoTexto
            v-if="campo.tipo === 'TEXTO' || campo.tipo === 'EMAIL'"
            :model-value="respostasTexto[campo.chave] ?? ''"
            :tipo="campo.tipo === 'EMAIL' ? 'email' : 'text'"
            :rotulo="campo.rotulo"
            :obrigatorio="campo.obrigatorio"
            @update:model-value="respostasTexto[campo.chave] = $event"
          />
          <CampoAreaTexto
            v-else-if="campo.tipo === 'TEXTO_LONGO'"
            :model-value="respostasTexto[campo.chave] ?? ''"
            :rotulo="campo.rotulo"
            :obrigatorio="campo.obrigatorio"
            @update:model-value="respostasTexto[campo.chave] = $event"
          />
          <CampoNumero
            v-else-if="campo.tipo === 'NUMERO'"
            :model-value="respostasNumero[campo.chave] ?? null"
            :rotulo="campo.rotulo"
            :obrigatorio="campo.obrigatorio"
            @update:model-value="respostasNumero[campo.chave] = $event"
          />
          <CampoSelecao
            v-else-if="campo.tipo === 'ESCOLHA'"
            :model-value="respostasTexto[campo.chave] ?? ''"
            :rotulo="campo.rotulo"
            :obrigatorio="campo.obrigatorio"
            :opcoes="(campo.opcoes ?? []).map((op) => ({ valor: op, rotulo: op }))"
            @update:model-value="respostasTexto[campo.chave] = $event ?? ''"
          />
          <label
            v-else-if="campo.tipo === 'BOOLEANO'"
            class="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-borda bg-canvas px-3 py-2 text-sm text-texto"
          >
            <input
              v-model="respostasBooleano[campo.chave]"
              type="checkbox"
              class="h-4 w-4 rounded border-borda text-primaria focus:ring-primaria"
            />
            <span>{{ campo.rotulo }}</span>
          </label>
        </div>

        <div class="pt-2">
          <BotaoBase tipo="submit" :carregando="enviando">{{ t.formulariosPublicos.enviar }}</BotaoBase>
        </div>
      </form>
    </main>
  </div>
</template>
