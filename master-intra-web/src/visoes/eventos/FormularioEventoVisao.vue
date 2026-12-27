<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Visibilidade, type AnexoDto, type CategoriaDto, type RegraVisibilidade } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarEvento, salvarEvento } from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';
import { listarCategorias } from '@/servicos/noticias';
import { useToastStore } from '@/stores/toast';

const t = useMensagens();
const te = t.eventos;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idEdicao = computed(() => (rota.params['id'] ? Number(rota.params['id']) : null));
const carregando = ref(false);
const salvando = ref(false);
const erro = ref<string | null>(null);
const categorias = shallowRef<readonly CategoriaDto[]>([]);

const titulo = ref('');
const descricaoHtml = ref('');
const local = ref('');
const online = ref(false);
const inicioEm = ref<string | null>(new Date(Date.now() + 86_400_000).toISOString());
const terminoEm = ref<string | null>(new Date(Date.now() + 90_000_000).toISOString());
const vagas = ref<number | null>(null);
const permiteFotos = ref(true);
const categoriaId = ref<number | null>(null);
const capaAnexos = ref<AnexoDto[]>([]);
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });

const opcoesCategoria = computed(() => categorias.value.map((c) => ({ valor: c.id, rotulo: c.nome })));

onMounted(async () => {
  categorias.value = await listarCategorias('EVE').catch(() => []);
  if (idEdicao.value) {
    carregando.value = true;
    try {
      const ev = await buscarEvento(idEdicao.value);
      titulo.value = ev.titulo;
      descricaoHtml.value = ev.descricao_html ?? '';
      local.value = ev.local;
      online.value = ev.online;
      inicioEm.value = ev.inicio_em;
      terminoEm.value = ev.termino_em;
      vagas.value = ev.vagas;
      permiteFotos.value = ev.permite_fotos;
      categoriaId.value = ev.categoria?.id ?? null;
      regra.value = ev.regra;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }
});

async function enviar(): Promise<void> {
  erro.value = null;
  if (!inicioEm.value || !terminoEm.value || new Date(terminoEm.value).getTime() <= new Date(inicioEm.value).getTime()) {
    erro.value = te.erros.terminoMenor;
    return;
  }
  salvando.value = true;
  try {
    const salvo = await salvarEvento(idEdicao.value, {
      titulo: titulo.value.trim(),
      descricao_html: descricaoHtml.value.trim() || null,
      local: local.value.trim(),
      online: online.value,
      inicio_em: inicioEm.value,
      termino_em: terminoEm.value,
      vagas: vagas.value,
      permite_fotos: permiteFotos.value,
      categoria_id: categoriaId.value,
      capa_anexo_id: capaAnexos.value[0]?.id,
      regra: regra.value,
    });
    toast.mostrar(te.salvo, 'sucesso');
    await roteador.push({ name: 'evento-detalhe', params: { id: salvo.id } });
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="idEdicao ? te.editarEvento : te.adicionarEvento"
    :migalhas="[{ rotulo: te.titulo, para: '/eventos' }, { rotulo: idEdicao ? te.editarEvento : te.adicionarEvento }]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <form v-else class="superficie max-w-3xl space-y-4 p-6" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="te.campos.titulo" obrigatorio />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoData v-model="inicioEm" :rotulo="te.campos.inicio" com-hora obrigatorio />
        <CampoData v-model="terminoEm" :rotulo="te.campos.termino" com-hora obrigatorio />
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoTexto v-model="local" :rotulo="te.campos.local" obrigatorio />
        <CampoSelecao v-model="categoriaId" :rotulo="te.campos.categoria" :opcoes="opcoesCategoria" :vazio="t.comum.nenhum" />
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoNumero v-model="vagas" :rotulo="te.campos.vagas" :minimo="1" />
        <div class="flex flex-col justify-end gap-2">
          <CaixaSelecao v-model="online" :rotulo="te.campos.online" />
          <CaixaSelecao v-model="permiteFotos" :rotulo="te.campos.permiteFotos" />
        </div>
      </div>
      <EditorRico v-model="descricaoHtml" :rotulo="te.campos.descricao" />
      <UploadAnexos v-model="capaAnexos" :maximo="1" aceitar="image/jpeg,image/png,image/webp" :rotulo="te.campos.capa" />
      <SeletorVisibilidade v-model="regra" />

      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variante="secundario" @click="roteador.back()">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </LayoutModulo>
</template>
