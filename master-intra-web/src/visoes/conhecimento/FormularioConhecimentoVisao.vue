<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Plus, Trash2 } from 'lucide-vue-next';
import {
  TipoItemConhecimento,
  Visibilidade,
  type AnexoDto,
  type AreaConhecimentoDto,
  type AssuntoConhecimentoDto,
  type RegraVisibilidade,
  type SalvarItemConhecimentoEntrada,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  criarConhecimento,
  detalharConhecimento,
  editarConhecimento,
  listarAreasConhecimento,
  listarAssuntosConhecimento,
} from '@/servicos/conhecimento';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

interface TopicoForm {
  titulo: string;
  corpo_html: string;
  arquivos: AnexoDto[];
}

const t = useMensagens();
const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const idEdicao = computed(() => (route.params['id'] ? Number(route.params['id']) : null));
const tipoRota = computed<TipoItemConhecimento>(() => {
  const param = String(route.params['tipo'] ?? '').toUpperCase();
  if (param === 'MANUAL') return TipoItemConhecimento.MANUAL;
  if (param === 'VIDEO') return TipoItemConhecimento.VIDEO;
  if (param === 'FLUXO') return TipoItemConhecimento.FLUXO;
  return TipoItemConhecimento.ARTIGO;
});

const tipoAtual = ref<TipoItemConhecimento>(tipoRota.value);
const carregando = ref(true);
const salvando = ref(false);
const erro = ref<string | null>(null);

const assuntos = ref<AssuntoConhecimentoDto[]>([]);
const areas = ref<AreaConhecimentoDto[]>([]);

const titulo = ref('');
const assuntoId = ref<number | null>(null);
const areaId = ref<number | null>(null);
const corpoHtml = ref('');
const url = ref('');
const venceEm = ref<string | null>(null);
const enviarParaAprovacao = ref(true);
const resumoAlteracao = ref('');
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });

const anexosArtigo = ref<AnexoDto[]>([]);
const anexoUnico = ref<AnexoDto[]>([]);
const capaFluxo = ref<AnexoDto[]>([]);
const topicos = ref<TopicoForm[]>([]);

function adicionarTopico(): void {
  topicos.value = [...topicos.value, { titulo: '', corpo_html: '', arquivos: [] }];
}

function removerTopico(indice: number): void {
  topicos.value = topicos.value.filter((_, i) => i !== indice);
}

onMounted(async () => {
  try {
    const [listaAssuntos, listaAreas] = await Promise.all([listarAssuntosConhecimento(), listarAreasConhecimento()]);
    assuntos.value = listaAssuntos;
    areas.value = listaAreas;

    if (idEdicao.value) {
      const item = await detalharConhecimento(idEdicao.value);
      tipoAtual.value = item.tipo;
      titulo.value = item.titulo;
      assuntoId.value = item.assunto?.id ?? null;
      areaId.value = item.area?.id ?? null;
      corpoHtml.value = item.corpo_html ?? '';
      url.value = item.url ?? '';
      venceEm.value = item.vence_em;
      regra.value = item.regra ?? { visibilidade: Visibilidade.PUBLICO, criterios: [] };
      const anexosFake = item.anexos.map((a) => ({
        id: a.id,
        recurso_tipo: null,
        recurso_id: null,
        nome_original: a.nome,
        mime_real: a.tipo_mime,
        tamanho_bytes: a.tamanho_bytes,
        sha256: '',
        status_antivirus: 'LIMPO' as const,
        criado_em: item.criado_em,
      }));
      if (item.tipo === TipoItemConhecimento.ARTIGO) {
        anexosArtigo.value = anexosFake;
      } else {
        anexoUnico.value = anexosFake.slice(0, 1);
      }
      topicos.value = item.topicos.map((tp) => ({
        titulo: tp.titulo,
        corpo_html: tp.corpo_html ?? '',
        arquivos: tp.arquivos.map((a) => ({
          id: a.id,
          recurso_tipo: null,
          recurso_id: null,
          nome_original: a.nome,
          mime_real: a.tipo_mime,
          tamanho_bytes: a.tamanho_bytes,
          sha256: '',
          status_antivirus: 'LIMPO' as const,
          criado_em: item.criado_em,
        })),
      }));
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
});

async function salvar(): Promise<void> {
  erro.value = null;
  if (!titulo.value.trim() || !assuntoId.value || !areaId.value) {
    erro.value = 'Preencha os campos obrigatórios.';
    return;
  }

  let entrada: SalvarItemConhecimentoEntrada;
  const comuns = {
    titulo: titulo.value.trim(),
    assunto_id: assuntoId.value,
    area_id: areaId.value,
    vence_em: venceEm.value || null,
    regra: regra.value,
    compartilhado_com_ids: [],
  };

  if (tipoAtual.value === TipoItemConhecimento.ARTIGO) {
    if (!corpoHtml.value.trim()) {
      erro.value = 'Informe o conteúdo do artigo.';
      return;
    }
    entrada = {
      ...comuns,
      tipo: TipoItemConhecimento.ARTIGO,
      corpo_html: corpoHtml.value,
      anexos_ids: anexosArtigo.value.map((a) => a.id),
      resumo_alteracao: resumoAlteracao.value.trim() || null,
    };
  } else if (tipoAtual.value === TipoItemConhecimento.MANUAL) {
    const primeiro = anexoUnico.value[0];
    if (!primeiro) {
      erro.value = 'Anexe o arquivo principal do manual.';
      return;
    }
    entrada = {
      ...comuns,
      tipo: TipoItemConhecimento.MANUAL,
      descricao_html: corpoHtml.value.trim() || null,
      anexo_id: primeiro.id,
      topicos: topicos.value
        .filter((tp) => tp.titulo.trim().length >= 2)
        .map((tp) => ({
          titulo: tp.titulo.trim(),
          corpo_html: tp.corpo_html.trim() || null,
          arquivos_ids: tp.arquivos.map((a) => a.id),
        })),
      enviar_para_aprovacao: enviarParaAprovacao.value,
      resumo_alteracao: resumoAlteracao.value.trim() || null,
    };
  } else if (tipoAtual.value === TipoItemConhecimento.VIDEO) {
    entrada = {
      ...comuns,
      tipo: TipoItemConhecimento.VIDEO,
      descricao_html: corpoHtml.value.trim() || null,
      url: url.value.trim(),
      resumo_alteracao: resumoAlteracao.value.trim() || null,
    };
  } else {
    const anexoId = anexoUnico.value[0]?.id ?? null;
    const link = url.value.trim() || null;
    if (Boolean(anexoId) === Boolean(link)) {
      erro.value = 'Informe um anexo ou um link externo para o fluxo.';
      return;
    }
    entrada = {
      ...comuns,
      tipo: TipoItemConhecimento.FLUXO,
      descricao_html: corpoHtml.value.trim() || null,
      capa_anexo_id: capaFluxo.value[0]?.id,
      anexo_id: anexoId,
      url: link,
      enviar_para_aprovacao: enviarParaAprovacao.value,
      resumo_alteracao: resumoAlteracao.value.trim() || null,
    };
  }

  salvando.value = true;
  try {
    const salvo = idEdicao.value
      ? await editarConhecimento(idEdicao.value, entrada)
      : await criarConhecimento(entrada);
    toast.sucesso('Conteúdo salvo com sucesso.');
    void router.push({ name: 'conhecimento-detalhe', params: { id: salvo.id } });
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="idEdicao ? `Editar ${t.conhecimento.tipos[tipoAtual]}` : `Novo ${t.conhecimento.tipos[tipoAtual]}`"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.conhecimento.titulo, para: '/base-conhecimento' },
      { rotulo: t.conhecimento.tipos[tipoAtual] },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <form v-else class="space-y-5 rounded-xl border border-borda bg-superficie p-6" @submit.prevent="salvar">
      <div v-if="erro" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erro }}
      </div>

      <CampoTexto v-model="titulo" :rotulo="t.conhecimento.campos.titulo" obrigatorio :maxlength="200" />

      <div class="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          v-model="assuntoId"
          :rotulo="t.conhecimento.campos.assunto"
          :opcoes="assuntos.map((a) => ({ valor: a.id, rotulo: a.nome }))"
          obrigatorio
        />
        <CampoSelecao
          v-model="areaId"
          :rotulo="t.conhecimento.campos.area"
          :opcoes="areas.map((a) => ({ valor: a.id, rotulo: a.nome }))"
          obrigatorio
        />
      </div>

      <CampoTexto
        v-if="tipoAtual === TipoItemConhecimento.VIDEO"
        v-model="url"
        :rotulo="t.conhecimento.campos.urlVideo"
        tipo="url"
        obrigatorio
        placeholder="https://www.youtube.com/watch?v=..."
      />

      <EditorRico
        v-model="corpoHtml"
        :rotulo="tipoAtual === TipoItemConhecimento.ARTIGO ? t.conhecimento.campos.corpo : t.conhecimento.campos.descricao"
      />

      <UploadAnexos
        v-if="tipoAtual === TipoItemConhecimento.ARTIGO"
        v-model="anexosArtigo"
        :maximo="20"
        :rotulo="t.conhecimento.campos.anexosArtigo"
      />

      <template v-if="tipoAtual === TipoItemConhecimento.MANUAL">
        <UploadAnexos v-model="anexoUnico" :maximo="1" :rotulo="t.conhecimento.campos.anexoManual" />

        <div class="space-y-3 rounded-xl border border-borda bg-canvas p-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-texto">{{ t.conhecimento.campos.topicosManual }}</h2>
            <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="adicionarTopico">
              {{ t.conhecimento.campos.adicionarTopico }}
            </BotaoBase>
          </div>
          <div v-for="(topico, idx) in topicos" :key="idx" class="space-y-3 rounded-lg border border-borda bg-superficie p-4">
            <div class="flex items-start justify-between gap-2">
              <div class="flex-1">
                <CampoTexto v-model="topico.titulo" rotulo="Título do tópico" obrigatorio />
              </div>
              <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" aria-label="Remover tópico" @click="removerTopico(idx)" />
            </div>
            <EditorRico v-model="topico.corpo_html" rotulo="Conteúdo do tópico" />
            <UploadAnexos v-model="topico.arquivos" :maximo="10" rotulo="Arquivos do tópico" />
          </div>
        </div>
      </template>

      <template v-if="tipoAtual === TipoItemConhecimento.FLUXO">
        <UploadAnexos v-model="capaFluxo" :maximo="1" aceitar="image/jpeg,image/png" :rotulo="t.conhecimento.campos.capaFluxo" />
        <div class="grid gap-4 sm:grid-cols-2">
          <UploadAnexos v-model="anexoUnico" :maximo="1" :rotulo="t.conhecimento.campos.anexoFluxo" />
          <CampoTexto v-model="url" :rotulo="t.conhecimento.campos.urlFluxo" tipo="url" placeholder="https://..." />
        </div>
      </template>

      <div class="grid gap-4 sm:grid-cols-2">
        <CampoDataCivil v-model="venceEm" :rotulo="t.conhecimento.campos.venceEm" />
        <CampoTexto v-if="idEdicao" v-model="resumoAlteracao" :rotulo="t.conhecimento.campos.resumoAlteracao" :maxlength="500" />
      </div>

      <CaixaSelecao
        v-if="tipoAtual === TipoItemConhecimento.MANUAL || tipoAtual === TipoItemConhecimento.FLUXO"
        v-model="enviarParaAprovacao"
        :rotulo="t.conhecimento.campos.enviarAprovacao"
      />

      <SeletorVisibilidade v-model="regra" />

      <div class="flex justify-end gap-2 border-t border-borda pt-4">
        <BotaoBase variante="fantasma" @click="router.push('/base-conhecimento')">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </LayoutModulo>
</template>
