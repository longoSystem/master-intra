<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Pencil, Plus, ShieldCheck, ShieldOff } from 'lucide-vue-next';
import type { CategoriaDto } from '@master-intra/contratos';
import MenuAcoes from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useRecurso } from '@/composables/useRecurso';
import { extrairErro } from '@/servicos/erros';
import { definirExigeAprovacao, listarCategorias, salvarCategoria } from '@/servicos/noticias';
import { useToastStore } from '@/stores/toast';

/** RF-NTC-10 e RN-NTC-01: categorias de notícias e regra de aprovação por categoria. */
const t = useMensagens();
const tn = t.noticias;
const tg = tn.configuracoes;
const toast = useToastStore();
const recurso = useRecurso(() => listarCategorias('NTC'), [] as CategoriaDto[]);

const aberto = ref(false);
const editandoId = ref<number | null>(null);
const nome = ref('');
const ordem = ref<number | null>(0);
const erroNome = ref<string | undefined>(undefined);
const salvando = ref(false);

function abrir(c: CategoriaDto | null): void {
  editandoId.value = c?.id ?? null;
  nome.value = c?.nome ?? '';
  ordem.value = c?.ordem ?? recurso.dados.value.length;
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
    await salvarCategoria(editandoId.value, { modulo: 'NTC', nome: nome.value.trim(), ordem: ordem.value ?? 0 });
    toast.sucesso(tg.salva);
    aberto.value = false;
    await recurso.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function alterarAprovacao(c: CategoriaDto, exige: boolean): Promise<void> {
  try {
    await definirExigeAprovacao(c.id, exige);
    toast.sucesso(tg.aprovacaoAtualizada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(recurso.carregar);
</script>

<template>
  <LayoutModulo :titulo="tg.titulo" :subtitulo="tg.ajuda" :migalhas="[{ rotulo: tn.titulo, para: '/noticias' }, { rotulo: t.comum.configuracoes }]">
    <TabelaDados
      :itens="recurso.dados.value"
      :colunas="[
        { chave: 'nome', rotulo: tg.nome },
        { chave: 'ordem', rotulo: tg.ordem, classe: 'tabular-nums' },
        { chave: 'acoes', rotulo: tg.colunaAcoes, classe: 'text-right' },
      ]"
      :legenda="tg.categorias"
      :carregando="recurso.carregando.value"
      :erro="recurso.erro.value ? t.erros.generico : null"
      :texto-vazio="tg.vazio"
      @tentar="recurso.carregar"
    >
      <template #ferramentas>
        <h2 class="text-base font-semibold text-texto">{{ tg.categorias }}</h2>
        <BotaoBase :icone="Plus" tamanho="sm" @click="abrir(null)">{{ tg.novaCategoria }}</BotaoBase>
      </template>
      <template #celula-acoes="{ item }">
        <div class="flex justify-end">
          <MenuAcoes
            :rotulo="tg.acoes(item.nome)"
            :acoes="[
              { rotulo: tg.editarCategoria, icone: Pencil, executar: () => abrir(item) },
              { rotulo: tg.exigirAprovacao, icone: ShieldCheck, executar: () => void alterarAprovacao(item, true) },
              { rotulo: tg.dispensarAprovacao, icone: ShieldOff, executar: () => void alterarAprovacao(item, false) },
            ]"
          />
        </div>
      </template>
    </TabelaDados>

    <ModalBase :aberto="aberto" :titulo="editandoId ? tg.editarCategoria : tg.novaCategoria" largura="sm" @fechar="aberto = false">
      <form class="flex flex-col gap-4" novalidate @submit.prevent="salvar">
        <CampoTexto v-model="nome" :rotulo="tg.nome" obrigatorio :maxlength="80" :erro="erroNome" />
        <CampoNumero v-model="ordem" :rotulo="tg.ordem" :minimo="0" :maximo="9999" />
      </form>
      <template #rodape>
        <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
