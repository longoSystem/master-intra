<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Pencil, Plus } from 'lucide-vue-next';
import type { FinalidadeComunicadoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useRecurso } from '@/composables/useRecurso';
import { listarFinalidades, salvarFinalidade } from '@/servicos/comunicados';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

/** RF-COM-18: cadastro de finalidades (formulário curto em modal). */
const t = useMensagens();
const tc = t.comunicados;
const tg = tc.configuracoes;
const toast = useToastStore();
const recurso = useRecurso(() => listarFinalidades(true), [] as FinalidadeComunicadoDto[]);

const aberto = ref(false);
const editandoId = ref<number | null>(null);
const nome = ref('');
const ativo = ref(true);
const erroNome = ref<string | undefined>(undefined);
const salvando = ref(false);

function abrir(f: FinalidadeComunicadoDto | null): void {
  editandoId.value = f?.id ?? null;
  nome.value = f?.nome ?? '';
  ativo.value = f?.ativo ?? true;
  erroNome.value = undefined;
  aberto.value = true;
}

async function salvar(): Promise<void> {
  if (nome.value.trim().length < 2) {
    erroNome.value = tg.nomeCurto;
    return;
  }
  salvando.value = true;
  try {
    await salvarFinalidade(editandoId.value, { nome: nome.value.trim(), ativo: ativo.value });
    toast.sucesso(tg.salva);
    aberto.value = false;
    await recurso.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(recurso.carregar);
</script>

<template>
  <LayoutModulo :titulo="tg.titulo" :migalhas="[{ rotulo: tc.titulo, para: '/comunicados' }, { rotulo: t.comum.configuracoes }]">
    <TabelaDados
      :itens="recurso.dados.value"
      :colunas="[
        { chave: 'nome', rotulo: tg.nome },
        { chave: 'ativo', rotulo: tg.situacao },
        { chave: 'acoes', rotulo: tc.colunas.acoes, classe: 'text-right' },
      ]"
      :legenda="tg.finalidades"
      :carregando="recurso.carregando.value"
      :erro="recurso.erro.value ? t.erros.generico : null"
      :texto-vazio="tg.vazio"
      @tentar="recurso.carregar"
    >
      <template #ferramentas>
        <h2 class="text-base font-semibold text-texto">{{ tg.finalidades }}</h2>
        <BotaoBase :icone="Plus" tamanho="sm" @click="abrir(null)">{{ tg.novaFinalidade }}</BotaoBase>
      </template>
      <template #celula-ativo="{ item }">
        <EtiquetaStatus :texto="item.ativo ? tg.ativa : tg.inativa" :tom="item.ativo ? 'sucesso' : 'neutro'" />
      </template>
      <template #celula-acoes="{ item }">
        <div class="flex justify-end">
          <BotaoBase variante="fantasma" tamanho="sm" :icone="Pencil" @click="abrir(item)">{{ tg.editarFinalidade }}</BotaoBase>
        </div>
      </template>
    </TabelaDados>

    <ModalBase :aberto="aberto" :titulo="editandoId ? tg.editarFinalidade : tg.novaFinalidade" largura="sm" @fechar="aberto = false">
      <form class="flex flex-col gap-4" novalidate @submit.prevent="salvar">
        <CampoTexto v-model="nome" :rotulo="tg.nome" obrigatorio :maxlength="100" :erro="erroNome" />
        <CaixaSelecao v-model="ativo" :rotulo="tg.ativa" />
      </form>
      <template #rodape>
        <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
