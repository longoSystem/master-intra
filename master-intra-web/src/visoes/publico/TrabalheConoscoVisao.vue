<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Briefcase, CheckCircle2, Search } from 'lucide-vue-next';
import { useRoute } from 'vue-router';
import type { VagaDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { TEMPO_MINIMO_FORM_MS, validarAntiAutomacaoLocal } from '@/composables/useExtranet';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { candidatarVagaPublica, listarVagasPublicas } from '@/servicos/extranet';
import { useEmpresaStore } from '@/stores/empresa';

const t = useMensagens();
const rota = useRoute();
const empresa = useEmpresaStore();

const slug = ref(String(rota.params['slug'] ?? empresa.codigo ?? ''));
const busca = ref('');
const vagas = ref<VagaDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);

const vagaSelecionada = ref<VagaDto | null>(null);
const nome = ref('');
const email = ref('');
const telefone = ref('');
const resumo = ref('');
const aceitaPrivacidade = ref(false);
const honeypot = ref('');
const iniciadoEmMs = ref(Date.now());
const enviando = ref(false);
const erroForm = ref<string | null>(null);
const candidaturaEnviada = ref(false);

function textoPlano(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const vagasFiltradas = computed(() => {
  const termo = busca.value.trim().toLowerCase();
  if (!termo) return vagas.value;
  return vagas.value.filter(
    (v) => v.titulo.toLowerCase().includes(termo) || textoPlano(v.descricao_html).toLowerCase().includes(termo),
  );
});

async function carregarVagas(): Promise<void> {
  const s = slug.value.trim();
  if (!s) return;
  carregando.value = true;
  erro.value = null;
  try {
    vagas.value = await listarVagasPublicas(s);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function abrirCandidatura(vaga: VagaDto): void {
  vagaSelecionada.value = vaga;
  nome.value = '';
  email.value = '';
  telefone.value = '';
  resumo.value = '';
  aceitaPrivacidade.value = false;
  honeypot.value = '';
  iniciadoEmMs.value = Date.now();
  erroForm.value = null;
  candidaturaEnviada.value = false;
}

async function enviarCandidatura(): Promise<void> {
  if (!vagaSelecionada.value) return;
  erroForm.value = null;
  if (!nome.value.trim() || !email.value.trim()) {
    erroForm.value = t.comum.campoObrigatorio;
    return;
  }
  if (!aceitaPrivacidade.value) {
    erroForm.value = t.trabalheConosco.privacidadeObrigatoria;
    return;
  }
  if (!validarAntiAutomacaoLocal(honeypot.value, iniciadoEmMs.value)) {
    erroForm.value = t.trabalheConosco.tempoMinimoErro;
    return;
  }
  enviando.value = true;
  try {
    const telefoneLimpo = telefone.value.replace(/\D/g, '');
    await candidatarVagaPublica(slug.value.trim(), vagaSelecionada.value.id, {
      nome: nome.value.trim(),
      email: email.value.trim(),
      telefone: telefoneLimpo ? telefoneLimpo : null,
      curriculo_resumo: resumo.value.trim() ? resumo.value.trim() : null,
      honeypot: honeypot.value,
      iniciado_em_ms: Math.min(iniciadoEmMs.value, Date.now() - TEMPO_MINIMO_FORM_MS),
    });
    candidaturaEnviada.value = true;
  } catch (e) {
    erroForm.value = extrairErro(e).mensagem;
  } finally {
    enviando.value = false;
  }
}

onMounted(() => {
  if (slug.value.trim()) void carregarVagas();
});
</script>

<template>
  <div class="min-h-screen bg-canvas text-texto">
    <header class="border-b border-borda bg-superficie">
      <div class="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <span class="font-titulo text-lg font-bold tracking-tight text-texto">{{ t.app.nome }}</span>
        <nav class="flex items-center gap-4 text-sm font-medium">
          <RouterLink
            :to="slug ? `/denuncias/${slug}` : '/denuncias'"
            class="text-texto-secundario hover:text-texto"
          >
            {{ t.canalDenuncias.titulo }}
          </RouterLink>
          <RouterLink to="/login" class="text-primaria hover:underline">{{ t.extranet.convite.irLogin }}</RouterLink>
        </nav>
      </div>
    </header>

    <main class="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <section class="space-y-3">
        <h1 class="font-titulo text-3xl font-bold tracking-tight text-texto sm:text-5xl">{{ t.trabalheConosco.titulo }}</h1>
        <p class="max-w-[65ch] text-base text-texto-secundario">{{ t.trabalheConosco.subtitulo }}</p>
      </section>

      <div class="flex flex-col gap-3 rounded-xl border border-borda bg-superficie p-4 sm:flex-row sm:items-end">
        <div v-if="!rota.params['slug']" class="sm:w-56">
          <CampoTexto v-model="slug" :rotulo="t.trabalheConosco.empresa" />
        </div>
        <div class="relative flex-1">
          <CampoTexto
            v-model="busca"
            :rotulo="t.comum.buscar"
            :placeholder="t.trabalheConosco.buscarPlaceholder"
            :icone="Search"
          />
        </div>
        <BotaoBase v-if="!rota.params['slug']" @click="carregarVagas">
          {{ t.trabalheConosco.carregarVagas }}
        </BotaoBase>
      </div>

      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarVagas" />
      <EstadoVazio v-else-if="vagasFiltradas.length === 0" :icone="Briefcase" :titulo="t.trabalheConosco.semVagas" />

      <div v-else class="grid gap-4 md:grid-cols-2">
        <article
          v-for="vaga in vagasFiltradas"
          :key="vaga.id"
          class="flex flex-col justify-between rounded-xl border border-borda bg-superficie p-6 transition-colors hover:border-primaria/40"
        >
          <div class="space-y-2">
            <h2 class="font-titulo text-lg font-semibold text-texto">{{ vaga.titulo }}</h2>
            <p v-if="vaga.descricao_html" class="line-clamp-3 text-sm text-texto-secundario">
              {{ textoPlano(vaga.descricao_html) }}
            </p>
          </div>
          <div class="mt-5">
            <BotaoBase variante="secundario" tamanho="sm" @click="abrirCandidatura(vaga)">
              {{ t.trabalheConosco.candidatar }}
            </BotaoBase>
          </div>
        </article>
      </div>
    </main>

    <ModalBase
      :aberto="vagaSelecionada !== null"
      :titulo="vagaSelecionada ? t.trabalheConosco.modalTitulo(vagaSelecionada.titulo) : ''"
      @fechar="vagaSelecionada = null"
    >
      <div v-if="candidaturaEnviada" class="space-y-4 py-4 text-center">
        <CheckCircle2 class="mx-auto h-10 w-10 text-sucesso" aria-hidden="true" />
        <h3 class="font-titulo text-lg font-bold text-texto">{{ t.trabalheConosco.sucessoTitulo }}</h3>
        <p class="text-sm text-texto-secundario">{{ t.trabalheConosco.sucessoTexto }}</p>
        <BotaoBase @click="vagaSelecionada = null">{{ t.comum.fechar }}</BotaoBase>
      </div>

      <form v-else class="space-y-4" @submit.prevent="enviarCandidatura">
        <p v-if="erroForm" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
          {{ erroForm }}
        </p>

        <div class="sr-only" aria-hidden="true">
          <label for="hp-vaga">Não preencher</label>
          <input id="hp-vaga" v-model="honeypot" type="text" tabindex="-1" autocomplete="off" />
        </div>

        <CampoTexto v-model="nome" :rotulo="t.trabalheConosco.nome" obrigatorio />
        <CampoTexto v-model="email" tipo="email" :rotulo="t.trabalheConosco.email" obrigatorio />
        <CampoTexto v-model="telefone" :rotulo="t.trabalheConosco.telefone" />
        <CampoAreaTexto v-model="resumo" :rotulo="t.trabalheConosco.resumo" :linhas="4" />

        <label class="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border border-borda bg-canvas p-3 text-sm text-texto-secundario">
          <input
            v-model="aceitaPrivacidade"
            type="checkbox"
            class="mt-1 h-4 w-4 rounded border-borda text-primaria focus:ring-primaria"
          />
          <span>{{ t.trabalheConosco.privacidadeLabel }}</span>
        </label>

        <div class="flex justify-end gap-2 pt-2">
          <BotaoBase variante="fantasma" @click="vagaSelecionada = null">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="enviando">{{ t.trabalheConosco.enviarCandidatura }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </div>
</template>
