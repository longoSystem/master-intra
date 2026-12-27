<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import {
  CONFIGURACAO_CONHECIMENTO_PADRAO,
  type AreaConhecimentoDto,
  type AssuntoConhecimentoDto,
  type ConfiguracaoConhecimentoDto,
} from '@master-intra/contratos';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  buscarConfiguracaoConhecimento,
  excluirAreaConhecimento,
  excluirAssuntoConhecimento,
  listarAreasConhecimento,
  listarAssuntosConhecimento,
  salvarAreaConhecimento,
  salvarAssuntoConhecimento,
  salvarConfiguracaoConhecimento,
} from '@/servicos/conhecimento';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

type AbaConfig = 'assuntos' | 'areas' | 'pontuacao';

const t = useMensagens();
const toast = useToastStore();
const aba = ref<AbaConfig>('assuntos');
const carregando = ref(true);

const assuntos = ref<AssuntoConhecimentoDto[]>([]);
const areas = ref<AreaConhecimentoDto[]>([]);
const config = ref<ConfiguracaoConhecimentoDto>({ ...CONFIGURACAO_CONHECIMENTO_PADRAO });

const novoAssunto = ref('');
const novaArea = ref('');
const hostsTexto = ref('');

async function carregar(): Promise<void> {
  carregando.value = true;
  try {
    const [listaAssuntos, listaAreas, cfg] = await Promise.all([
      listarAssuntosConhecimento(),
      listarAreasConhecimento(),
      buscarConfiguracaoConhecimento(),
    ]);
    assuntos.value = listaAssuntos;
    areas.value = listaAreas;
    config.value = cfg;
    hostsTexto.value = cfg.hosts_video.join(', ');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregando.value = false;
  }
}

async function adicionarAssunto(): Promise<void> {
  if (novoAssunto.value.trim().length < 2) return;
  try {
    const criado = await salvarAssuntoConhecimento(null, {
      nome: novoAssunto.value.trim(),
      icone: 'book-open',
      ordem: assuntos.value.length,
      especialistas_ids: [],
    });
    assuntos.value = [...assuntos.value, criado];
    novoAssunto.value = '';
    toast.sucesso('Assunto salvo.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerAssunto(id: number): Promise<void> {
  try {
    await excluirAssuntoConhecimento(id);
    assuntos.value = assuntos.value.filter((a) => a.id !== id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function adicionarArea(): Promise<void> {
  if (novaArea.value.trim().length < 2) return;
  try {
    const criada = await salvarAreaConhecimento(null, {
      nome: novaArea.value.trim(),
      icone: 'folder',
      ordem: areas.value.length,
    });
    areas.value = [...areas.value, criada];
    novaArea.value = '';
    toast.sucesso('Área salva.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerArea(id: number): Promise<void> {
  try {
    await excluirAreaConhecimento(id);
    areas.value = areas.value.filter((a) => a.id !== id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarConfig(): Promise<void> {
  try {
    const hosts = hostsTexto.value
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    config.value = await salvarConfiguracaoConhecimento({ ...config.value, hosts_video: hosts });
    toast.sucesso('Configurações salvas.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.conhecimento.configuracoes.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.conhecimento.titulo, para: '/base-conhecimento' },
      { rotulo: t.conhecimento.configuracoes.titulo },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <div v-else class="space-y-5">
      <AbasSublinhadas
        v-model="aba"
        rotulo="Seções de configuração"
        :abas="[
          { valor: 'assuntos', rotulo: t.conhecimento.configuracoes.assuntos },
          { valor: 'areas', rotulo: t.conhecimento.configuracoes.areas },
          { valor: 'pontuacao', rotulo: t.conhecimento.configuracoes.pontuacao },
        ]"
      />

      <section v-if="aba === 'assuntos'" class="space-y-4 rounded-xl border border-borda bg-superficie p-5">
        <form class="flex items-end gap-2" @submit.prevent="adicionarAssunto">
          <div class="flex-1"><CampoTexto v-model="novoAssunto" rotulo="Novo assunto" obrigatorio /></div>
          <BotaoBase type="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase>
        </form>
        <ul class="divide-y divide-borda">
          <li v-for="a in assuntos" :key="a.id" class="flex items-center justify-between py-2.5 text-sm">
            <span class="font-medium text-texto">{{ a.nome }}</span>
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" aria-label="Excluir assunto" @click="removerAssunto(a.id)" />
          </li>
        </ul>
      </section>

      <section v-else-if="aba === 'areas'" class="space-y-4 rounded-xl border border-borda bg-superficie p-5">
        <form class="flex items-end gap-2" @submit.prevent="adicionarArea">
          <div class="flex-1"><CampoTexto v-model="novaArea" rotulo="Nova área" obrigatorio /></div>
          <BotaoBase type="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase>
        </form>
        <ul class="divide-y divide-borda">
          <li v-for="a in areas" :key="a.id" class="flex items-center justify-between py-2.5 text-sm">
            <span class="font-medium text-texto">{{ a.nome }}</span>
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" aria-label="Excluir área" @click="removerArea(a.id)" />
          </li>
        </ul>
      </section>

      <form v-else class="space-y-4 rounded-xl border border-borda bg-superficie p-5" @submit.prevent="salvarConfig">
        <div class="grid gap-4 sm:grid-cols-3">
          <CampoNumero v-model="config.pontos.PERGUNTA" rotulo="Pontos por pergunta" :minimo="0" :maximo="1000" />
          <CampoNumero v-model="config.pontos.RESPOSTA" rotulo="Pontos por resposta" :minimo="0" :maximo="1000" />
          <CampoNumero v-model="config.pontos.MELHOR_RESPOSTA" rotulo="Pontos melhor resposta" :minimo="0" :maximo="1000" />
          <CampoNumero v-model="config.pontos.ARTIGO" rotulo="Pontos por artigo" :minimo="0" :maximo="1000" />
          <CampoNumero v-model="config.pontos.MANUAL" rotulo="Pontos por manual" :minimo="0" :maximo="1000" />
          <CampoNumero v-model="config.limite_upload_mb" :rotulo="t.conhecimento.configuracoes.limiteUpload" :minimo="1" :maximo="525" />
        </div>
        <CampoTexto v-model="hostsTexto" :rotulo="t.conhecimento.configuracoes.hostsVideo" />
        <div class="flex justify-end">
          <BotaoBase type="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </div>
  </LayoutModulo>
</template>
