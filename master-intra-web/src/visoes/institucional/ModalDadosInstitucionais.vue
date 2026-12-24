<script setup lang="ts">
import { ref, watch } from 'vue';
import type { AnexoDto, DadosInstitucionaisDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarDadosInstitucionais } from '@/servicos/institucional';
import { useToastStore } from '@/stores/toast';
import { aplicarMascara, somenteDigitos } from '@/utils/formatacao';

/** RF-INS-01: edição dos dados da empresa (CNPJ mascarado só na tela; API recebe dígitos). */
const props = defineProps<{ aberto: boolean; dados: DadosInstitucionaisDto | null }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const ti = t.institucional;
const tdd = ti.dados;
const toast = useToastStore();
const MASCARA_CNPJ = '##.###.###/####-##';

const razao = ref('');
const fantasia = ref('');
const cnpj = ref('');
const ramo = ref('');
const fundacao = ref('');
const endereco = ref('');
const site = ref('');
const capa = ref<AnexoDto[]>([]);
const logotipo = ref<AnexoDto[]>([]);
const erros = ref<{ razao?: string; cnpj?: string; site?: string }>({});
const salvando = ref(false);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    const d = props.dados;
    razao.value = d?.razao_social ?? '';
    fantasia.value = d?.nome_fantasia ?? '';
    cnpj.value = aplicarMascara(d?.cnpj ?? '', MASCARA_CNPJ);
    ramo.value = d?.ramo_atividade ?? '';
    fundacao.value = d?.data_fundacao ?? '';
    endereco.value = d?.endereco ?? '';
    site.value = d?.site_url ?? '';
    capa.value = [];
    logotipo.value = [];
    erros.value = {};
  },
  { immediate: true },
);

watch(cnpj, (v) => {
  const mascarado = aplicarMascara(v, MASCARA_CNPJ);
  if (mascarado !== v) cnpj.value = mascarado;
});

async function salvar(): Promise<void> {
  const digitos = somenteDigitos(cnpj.value);
  const e: { razao?: string; cnpj?: string; site?: string } = {};
  if (razao.value.trim().length < 2) e.razao = tdd.erros.razao;
  if (digitos && digitos.length !== 14) e.cnpj = tdd.erros.cnpj;
  if (site.value.trim() && !/^https?:\/\/\S+$/i.test(site.value.trim())) e.site = tdd.erros.site;
  erros.value = e;
  if (Object.keys(e).length) return;
  salvando.value = true;
  try {
    await salvarDadosInstitucionais({
      razao_social: razao.value.trim(),
      nome_fantasia: fantasia.value.trim() || null,
      cnpj: digitos || null,
      ramo_atividade: ramo.value.trim() || null,
      data_fundacao: fundacao.value || null,
      endereco: endereco.value.trim() || null,
      site_url: site.value.trim() || null,
      capa_anexo_id: capa.value[0]?.id,
      logotipo_anexo_id: logotipo.value[0]?.id,
    });
    toast.sucesso(tdd.salvo);
    emit('salvo');
  } catch (err) {
    toast.erro(extrairErro(err).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="tdd.titulo" largura="lg" @fechar="emit('fechar')">
    <form class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="salvar">
      <CampoTexto v-model="razao" class="sm:col-span-2" :rotulo="ti.razaoSocial" obrigatorio :maxlength="200" :erro="erros.razao" />
      <CampoTexto v-model="fantasia" :rotulo="ti.nomeFantasia" :maxlength="150" />
      <CampoTexto v-model="cnpj" :rotulo="ti.cnpj" inputmode="numeric" :maxlength="18" :erro="erros.cnpj" placeholder="00.000.000/0000-00" />
      <CampoTexto v-model="ramo" :rotulo="ti.ramo" :maxlength="150" />
      <label class="flex flex-col gap-1.5 text-sm font-medium text-texto">
        {{ ti.fundacao }}
        <input v-model="fundacao" type="date" class="min-h-11 rounded-lg border border-borda bg-superficie px-3 text-base text-texto focus-visible:outline-2 focus-visible:outline-primaria" />
      </label>
      <CampoAreaTexto v-model="endereco" class="sm:col-span-2" :rotulo="ti.endereco" :maxlength="300" :linhas="2" />
      <CampoTexto v-model="site" class="sm:col-span-2" :rotulo="tdd.site" tipo="url" :maxlength="500" :erro="erros.site" placeholder="https://" />
      <UploadAnexos v-model="capa" :rotulo="tdd.novaCapa" :maximo="1" aceitar="image/*" />
      <UploadAnexos v-model="logotipo" :rotulo="tdd.novoLogotipo" :maximo="1" aceitar="image/*" />
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
