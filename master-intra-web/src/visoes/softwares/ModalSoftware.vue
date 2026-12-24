<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { CategoriaSoftwareDto, RegraVisibilidade, SoftwareDto, TipoSoftware } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarSoftware } from '@/servicos/softwares';
import { useToastStore } from '@/stores/toast';

/** RF-SOF-06/07: cadastro de software ou link com categoria e público. */
const props = defineProps<{ aberto: boolean; software: SoftwareDto | null; categorias: readonly CategoriaSoftwareDto[] }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const tg = t.softwares.gestao;
const toast = useToastStore();

const tipo = ref<TipoSoftware>('SOFTWARE');
const nome = ref('');
const url = ref('');
const descricao = ref('');
const categoriaId = ref<number | null>(null);
const regra = ref<RegraVisibilidade>({ visibilidade: 'PUBLICO', criterios: [] });
const erros = ref<{ nome?: string; url?: string }>({});
const salvando = ref(false);

const opcoesTipo = (['SOFTWARE', 'LINK'] as const).map((valor) => ({ valor, rotulo: tg.tipos[valor] }));
const opcoesCategoria = computed(() => props.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })));

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    const s = props.software;
    tipo.value = s?.tipo ?? 'SOFTWARE';
    nome.value = s?.nome ?? '';
    url.value = s?.url ?? '';
    descricao.value = s?.descricao ?? '';
    categoriaId.value = s?.categoria?.id ?? null;
    regra.value = s?.regra ?? { visibilidade: 'PUBLICO', criterios: [] };
    erros.value = {};
  },
);

function validar(): boolean {
  const e: { nome?: string; url?: string } = {};
  if (nome.value.trim().length < 2) e.nome = tg.erros.nome;
  const u = url.value.trim();
  if (u.length < 8 || !/^https?:\/\/\S+$/i.test(u)) e.url = tg.erros.url;
  erros.value = e;
  return Object.keys(e).length === 0;
}

async function salvar(): Promise<void> {
  if (!validar()) return;
  salvando.value = true;
  try {
    await salvarSoftware(props.software?.id ?? null, {
      tipo: tipo.value,
      nome: nome.value.trim(),
      url: url.value.trim(),
      descricao: descricao.value.trim() || null,
      icone: props.software?.icone ?? null,
      categoria_id: categoriaId.value,
      regra: regra.value,
    });
    toast.sucesso(tg.salvo);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="software ? tg.editar(software.nome) : tg.novoSoftware" largura="lg" @fechar="emit('fechar')">
    <form id="form-software" class="flex flex-col gap-4" novalidate @submit.prevent="salvar">
      <div class="flex flex-col gap-1.5">
        <span class="rotulo-campo">{{ tg.tipo }}</span>
        <ControleSegmentado v-model="tipo" :opcoes="opcoesTipo" :rotulo="tg.tipo" />
      </div>
      <CampoTexto v-model="nome" :rotulo="tg.nome" obrigatorio :maxlength="120" :erro="erros.nome" />
      <CampoTexto v-model="url" :rotulo="tg.url" tipo="url" obrigatorio :maxlength="500" :ajuda="tg.ajudaUrl" :erro="erros.url" placeholder="https://" />
      <CampoSelecao v-model="categoriaId" :rotulo="tg.categoria" :opcoes="opcoesCategoria" :placeholder="t.softwares.semCategoria" />
      <CampoAreaTexto v-model="descricao" :rotulo="tg.descricao" :maxlength="500" :linhas="2" />
      <div class="flex flex-col gap-2">
        <span class="rotulo-campo">{{ tg.publico }}</span>
        <SeletorVisibilidade v-model="regra" />
      </div>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-software" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
