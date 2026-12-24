<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { AlertTriangle, Check } from 'lucide-vue-next';
import type { ContatoExternoDto, TipoContatoExterno } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoMascara from '@/componentes/base/CampoMascara.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarContatoExterno, listarContatosExternos, salvarContatoExterno } from '@/servicos/contatos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import {
  type DuplicadoEncontrado,
  type ErrosContato,
  type FormularioContato,
  detectarDuplicados,
  formularioDe,
  formularioVazio,
  paraEntrada,
  validarEtapa,
  validarTudo,
} from '@/visoes/contatos/regrasContato';

/** RF-CTT-06/07 / RN-CTT-02: cadastro em etapas com alerta de duplicidade antes de salvar. */
const t = useMensagens();
const tc = t.contatos;
const tf = tc.formulario;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idEdicao = computed(() => (rota.params['id'] ? Number(rota.params['id']) : null));
const tituloTela = computed(() => (idEdicao.value ? tf.tituloEditar : tf.tituloNovo));
const form = ref<FormularioContato>(formularioVazio());
const etapa = ref(0);
const erros = ref<ErrosContato>({});
const carregando = ref(false);
const falhou = ref(false);
const salvando = ref(false);
const duplicados = ref<DuplicadoEncontrado[]>([]);
const tituloEtapa = ref<HTMLElement | null>(null);

const total = tf.etapas.length;
const ultima = computed(() => etapa.value === total - 1);
const opcoesTipo = (['CLIENTE', 'FORNECEDOR', 'OUTROS'] as const).map((valor) => ({ valor: valor as TipoContatoExterno, rotulo: tc.agenda.tipos[valor] }));
const opcoesMes = t.aniversariantes.meses.map((m, i) => ({ valor: i + 1, rotulo: m.charAt(0).toUpperCase() + m.slice(1) }));

async function carregar(): Promise<void> {
  if (!idEdicao.value) return;
  carregando.value = true;
  falhou.value = false;
  try {
    form.value = formularioDe(await buscarContatoExterno(idEdicao.value));
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

async function irParaEtapa(i: number): Promise<void> {
  etapa.value = i;
  await nextTick();
  tituloEtapa.value?.focus();
}

function avancar(): void {
  erros.value = validarEtapa(form.value, etapa.value);
  if (Object.keys(erros.value).length === 0) void irParaEtapa(etapa.value + 1);
}

/** Teto da varredura por telefone (100 por página); além dele vale o alerta que a API devolve ao salvar. */
const MAX_PAGINAS_TELEFONE = 20;

/** E-mail usa a busca da API; ela não cobre telefone, então telefones são comparados percorrendo a agenda. */
async function procurarDuplicados(): Promise<DuplicadoEncontrado[]> {
  const entrada = paraEntrada(form.value);
  const candidatos = new Map<number, ContatoExternoDto>();
  if (entrada.email) for (const c of (await listarContatosExternos({ pagina: 1, busca: entrada.email, porPagina: 100 })).itens) candidatos.set(c.id, c);
  if (entrada.telefone || entrada.celular) {
    for (let pagina = 1; pagina <= MAX_PAGINAS_TELEFONE; pagina++) {
      const r = await listarContatosExternos({ pagina, porPagina: 100 });
      for (const c of r.itens) candidatos.set(c.id, c);
      if (!r.itens.length || pagina * 100 >= r.paginacao.total) break;
    }
  }
  return detectarDuplicados(entrada, [...candidatos.values()], idEdicao.value);
}

async function enviar(): Promise<void> {
  salvando.value = true;
  try {
    const r = await salvarContatoExterno(idEdicao.value, paraEntrada(form.value));
    duplicados.value = [];
    if (r.duplicados.length) toast.mostrar(tf.salvoComDuplicados(r.duplicados.length), 'info');
    else toast.sucesso(tf.salvo);
    await roteador.replace({ name: 'contatos-agenda' });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function salvar(): Promise<void> {
  erros.value = validarTudo(form.value);
  if (Object.keys(erros.value).length > 0) {
    const primeira = [0, 1, 2, 3].find((i) => Object.keys(validarEtapa(form.value, i)).length > 0) ?? 0;
    void irParaEtapa(primeira);
    return;
  }
  salvando.value = true;
  let encontrados: DuplicadoEncontrado[];
  try {
    encontrados = await procurarDuplicados();
  } catch (e) {
    // Sem a conferência não dá para alertar antes de salvar (RN-CTT-02): a pessoa tenta de novo.
    toast.erro(extrairErro(e).mensagem);
    return;
  } finally {
    salvando.value = false;
  }
  if (encontrados.length) {
    duplicados.value = encontrados;
    return;
  }
  await enviar();
}

function revisar(): void {
  duplicados.value = [];
  void irParaEtapa(1);
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo
    :titulo="tituloTela"
    :migalhas="[{ rotulo: tc.titulo, para: '/contatos' }, { rotulo: tc.agenda.titulo, para: '/contatos/agenda' }, { rotulo: tituloTela }]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <form v-else class="mx-auto flex max-w-3xl flex-col gap-5" novalidate @submit.prevent="ultima ? salvar() : avancar()">
      <ol class="grid grid-cols-2 gap-2 sm:grid-cols-4" :aria-label="tituloTela">
        <li v-for="(nome, i) in tf.etapas" :key="nome">
          <button
            type="button"
            class="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria disabled:cursor-not-allowed"
            :class="i === etapa ? 'border-primaria bg-primaria-suave font-semibold text-primaria' : i < etapa ? 'border-borda text-texto' : 'border-borda text-texto-apagado'"
            :aria-current="i === etapa ? 'step' : undefined"
            :disabled="i > etapa"
            @click="irParaEtapa(i)"
          >
            <span class="numeros flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">
              <Check v-if="i < etapa" class="size-3.5" aria-hidden="true" /><template v-else>{{ i + 1 }}</template>
            </span>
            <span class="truncate">{{ nome }}</span>
          </button>
        </li>
      </ol>

      <section class="superficie flex flex-col gap-4 p-5 sm:p-6">
        <h2 ref="tituloEtapa" tabindex="-1" class="text-base font-semibold text-texto focus:outline-none">
          {{ tf.etapa(etapa + 1, total, tf.etapas[etapa] ?? '') }}
        </h2>

        <template v-if="etapa === 0">
          <CampoSelecao v-model="form.tipo" :rotulo="tf.tipo" :opcoes="opcoesTipo" obrigatorio :erro="erros.tipo" :placeholder="t.comum.selecione" />
          <CampoTexto v-model="form.nome" :rotulo="tf.nome" obrigatorio :maxlength="150" :erro="erros.nome" autocomplete="off" />
          <div class="grid gap-4 sm:grid-cols-2">
            <CampoTexto v-model="form.organizacao" :rotulo="tf.organizacao" :maxlength="150" />
            <CampoTexto v-model="form.cargo" :rotulo="tf.cargo" :maxlength="100" />
          </div>
        </template>

        <template v-else-if="etapa === 1">
          <p class="text-sm text-texto-secundario">{{ tf.ajudaMeio }}</p>
          <p v-if="erros.meio" class="text-sm text-perigo" role="alert">{{ erros.meio }}</p>
          <CampoTexto v-model="form.email" :rotulo="tf.email" tipo="email" :maxlength="254" :erro="erros.email" autocomplete="off" />
          <div class="grid gap-4 sm:grid-cols-3">
            <CampoMascara v-model="form.telefone" :rotulo="tf.telefone" mascara="TELEFONE" :erro="erros.telefone" />
            <CampoMascara v-model="form.celular" :rotulo="tf.celular" mascara="TELEFONE" :erro="erros.celular" />
            <CampoTexto v-model="form.ramal" :rotulo="tf.ramal" inputmode="numeric" :maxlength="10" />
          </div>
        </template>

        <template v-else-if="etapa === 2">
          <CampoTexto v-model="form.endereco" :rotulo="tf.endereco" :maxlength="300" />
          <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <CampoTexto v-model="form.cidade" :rotulo="tf.cidade" :maxlength="120" />
            <CampoTexto v-model="form.estado" :rotulo="tf.estado" :maxlength="2" :erro="erros.estado" />
          </div>
          <CampoTexto v-model="form.etiquetas" :rotulo="tf.etiquetas" :ajuda="tf.ajudaEtiquetas" :maxlength="600" />
          <CampoAreaTexto v-model="form.observacoes" :rotulo="tf.observacoes" :maxlength="2000" :linhas="3" />
        </template>

        <template v-else>
          <div class="grid gap-4 sm:grid-cols-2">
            <CampoTexto v-model="form.aniversarioDia" :rotulo="tf.aniversarioDia" inputmode="numeric" :maxlength="2" :erro="erros.dia" />
            <CampoSelecao v-model="form.aniversarioMes" :rotulo="tf.aniversarioMes" :opcoes="opcoesMes" :placeholder="t.comum.selecione" />
          </div>
          <div class="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <CampoTexto v-model="form.redeSocial" :rotulo="tf.redeSocial" :maxlength="40" />
            <CampoTexto v-model="form.redeEndereco" :rotulo="tf.redeEndereco" :maxlength="300" />
          </div>
          <CampoAreaTexto v-model="form.notas" :rotulo="tf.notas" :maxlength="1000" :linhas="3" />
          <CampoTexto v-model="form.finalidade" :rotulo="tf.finalidade" :ajuda="tf.ajudaFinalidade" :maxlength="300" :erro="erros.finalidade" />
        </template>
      </section>

      <div class="flex flex-wrap justify-between gap-2">
        <BotaoBase v-if="etapa > 0" variante="secundario" @click="irParaEtapa(etapa - 1)">{{ tf.anterior }}</BotaoBase>
        <BotaoBase v-else variante="secundario" @click="roteador.back()">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ ultima ? t.comum.salvar : tf.proxima }}</BotaoBase>
      </div>
    </form>

    <ModalBase :aberto="duplicados.length > 0" :titulo="tf.duplicadoTitulo" largura="md" @fechar="duplicados = []">
      <div class="flex flex-col gap-3 text-sm" data-teste="alerta-duplicado">
        <p class="flex items-start gap-2 text-texto">
          <AlertTriangle class="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden="true" />{{ tf.duplicadoTexto }}
        </p>
        <ul class="flex flex-col gap-1 pl-6 text-texto-secundario">
          <li v-for="d in duplicados" :key="`${d.contatoId}-${d.motivo}`">
            <span class="font-medium text-texto">{{ d.nome }}</span> ({{ tf.duplicadoMotivo[d.motivo] }})
          </li>
        </ul>
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="revisar">{{ tf.revisar }}</BotaoBase>
        <BotaoBase :carregando="salvando" @click="enviar">{{ tf.salvarMesmoAssim }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
