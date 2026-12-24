<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { Plus } from 'lucide-vue-next';
import {
  GravidadeIncidente,
  StatusIncidenteLgpd,
  criarIncidenteLgpdEntradaSchema,
  type AtualizarIncidenteLgpdEntrada,
  type IncidenteLgpdDto,
  type PaginacaoMeta,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { TOM_GRAVIDADE, VISUAL_INCIDENTE } from '@/visoes/lgpd/statusLgpd';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarIncidente, criarIncidente, listarIncidentes } from '@/servicos/lgpd';
import { useToastStore } from '@/stores/toast';
import { formatarData, formatarDataHora } from '@/utils/formatacao';

type Gravidade = (typeof GravidadeIncidente)[keyof typeof GravidadeIncidente];
type StatusInc = (typeof StatusIncidenteLgpd)[keyof typeof StatusIncidenteLgpd];

/** RF-LGP-08: registro e acompanhamento de incidentes com comunicação à ANPD. */
const props = defineProps<{ podeGerenciar: boolean }>();
const emit = defineEmits<{ alterado: [] }>();
const t = useMensagens();
const toast = useToastStore();
const ti = t.lgpd.incidentes;

const filtroStatus = ref<StatusInc | null>(null);
const pagina = ref(1);
const itens = ref<IncidenteLgpdDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref<string | null>(null);

const aberto = ref(false);
const editando = ref<IncidenteLgpdDto | null>(null);
const titulo = ref('');
const descricao = ref('');
const gravidade = ref<Gravidade | null>(null);
const status = ref<StatusInc | null>(null);
const detectadoEm = ref<string | null>(null);
const comunicadoEm = ref<string | null>(null);
const erros = ref<Record<string, string>>({});
const salvando = ref(false);

const opcoesGravidade = Object.values(GravidadeIncidente).map((v) => ({ valor: v, rotulo: ti.gravidades[v] }));
const opcoesStatus = Object.values(StatusIncidenteLgpd).map((v) => ({ valor: v, rotulo: ti.status[v] }));
const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'titulo', rotulo: ti.colunas.titulo },
  { chave: 'gravidade', rotulo: ti.colunas.gravidade },
  { chave: 'status', rotulo: ti.colunas.status },
  { chave: 'detectado', rotulo: ti.colunas.detectado },
  { chave: 'anpd', rotulo: ti.colunas.anpd },
  ...(props.podeGerenciar ? [{ chave: 'acoes', rotulo: ti.colunas.acoes, classe: 'text-right' }] : []),
]);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarIncidentes(pagina.value, filtroStatus.value ?? undefined);
    itens.value = r.itens;
    paginacao.value = r.paginacao;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function irPara(p: number): void {
  pagina.value = p;
  void carregar();
}

function abrir(inc: IncidenteLgpdDto | null): void {
  editando.value = inc;
  titulo.value = inc?.titulo ?? '';
  descricao.value = inc?.descricao ?? '';
  gravidade.value = inc?.gravidade ?? null;
  status.value = inc?.status ?? null;
  detectadoEm.value = inc?.detectado_em ?? null;
  comunicadoEm.value = inc?.comunicado_anpd_em ?? null;
  erros.value = {};
  aberto.value = true;
}

async function salvar(): Promise<void> {
  erros.value = {};
  const inc = editando.value;
  salvando.value = true;
  try {
    if (inc) {
      const entrada: AtualizarIncidenteLgpdEntrada = {
        ...(status.value && status.value !== inc.status ? { status: status.value } : {}),
        ...(gravidade.value && gravidade.value !== inc.gravidade ? { gravidade: gravidade.value } : {}),
        ...(descricao.value.trim() !== inc.descricao ? { descricao: descricao.value.trim() } : {}),
        ...(comunicadoEm.value !== inc.comunicado_anpd_em ? { comunicado_anpd_em: comunicadoEm.value } : {}),
      };
      if (entrada.descricao !== undefined && entrada.descricao.length < 3) {
        erros.value = { descricao: t.comum.campoObrigatorio };
        return;
      }
      if (Object.keys(entrada).length > 0) await atualizarIncidente(inc.id, entrada);
    } else {
      const r = criarIncidenteLgpdEntradaSchema.safeParse({
        titulo: titulo.value,
        descricao: descricao.value,
        gravidade: gravidade.value,
        detectado_em: detectadoEm.value,
      });
      if (!r.success) {
        erros.value = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), t.comum.campoObrigatorio]));
        return;
      }
      await criarIncidente(r.data);
    }
    toast.sucesso(ti.salvo);
    aberto.value = false;
    emit('alterado');
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

watch(filtroStatus, () => irPara(1));
onMounted(carregar);
</script>

<template>
  <TabelaDados :itens="itens" :colunas="colunas" :legenda="t.lgpd.abas.incidentes" :paginacao="paginacao" :carregando="carregando" :erro="erro" :texto-vazio="ti.vazio" @pagina="irPara" @tentar="carregar">
    <template #ferramentas>
      <div class="flex w-full flex-wrap items-end justify-between gap-3">
        <div class="w-full sm:w-52"><CampoSelecao v-model="filtroStatus" :opcoes="opcoesStatus" :rotulo="t.lgpd.filtros.status" :placeholder="t.lgpd.filtros.todos" /></div>
        <BotaoBase v-if="podeGerenciar" tamanho="sm" :icone="Plus" @click="abrir(null)">{{ ti.novo }}</BotaoBase>
      </div>
    </template>
    <template #celula-titulo="{ item }"><span class="font-medium text-texto">{{ item.titulo }}</span></template>
    <template #celula-gravidade="{ item }"><EtiquetaStatus :texto="ti.gravidades[item.gravidade]" :tom="TOM_GRAVIDADE[item.gravidade]" /></template>
    <template #celula-status="{ item }">
      <EtiquetaStatus :texto="ti.status[item.status]" :tom="VISUAL_INCIDENTE[item.status].tom" :icone="VISUAL_INCIDENTE[item.status].icone" />
    </template>
    <template #celula-detectado="{ item }"><span class="numeros">{{ formatarDataHora(item.detectado_em) }}</span></template>
    <template #celula-anpd="{ item }">
      <span v-if="item.comunicado_anpd_em" class="numeros">{{ formatarData(item.comunicado_anpd_em) }}</span>
      <span v-else class="text-texto-apagado">{{ ti.naoComunicado }}</span>
    </template>
    <template #celula-acoes="{ item }"><BotaoBase variante="secundario" tamanho="sm" @click="abrir(item)">{{ ti.editar }}</BotaoBase></template>
  </TabelaDados>

  <ModalBase :aberto="aberto" :titulo="editando ? ti.editar : ti.novo" largura="lg" :fechar-ao-clicar-fora="false" @fechar="aberto = false">
    <div class="grid gap-4 sm:grid-cols-2">
      <CampoTexto v-if="!editando" v-model="titulo" class="sm:col-span-2" :rotulo="ti.campos.titulo" obrigatorio :maxlength="200" :erro="erros['titulo']" />
      <p v-else class="text-sm font-medium text-texto sm:col-span-2">{{ editando.titulo }}</p>
      <CampoSelecao v-model="gravidade" :opcoes="opcoesGravidade" :rotulo="ti.campos.gravidade" obrigatorio :erro="erros['gravidade']" />
      <CampoData v-if="!editando" v-model="detectadoEm" :rotulo="ti.campos.detectado_em" com-hora obrigatorio :erro="erros['detectado_em']" />
      <CampoSelecao v-else v-model="status" :opcoes="opcoesStatus" :rotulo="ti.campos.status" obrigatorio />
      <CampoAreaTexto v-model="descricao" class="sm:col-span-2" :rotulo="ti.campos.descricao" obrigatorio :maxlength="10000" :linhas="5" :erro="erros['descricao']" />
      <CampoData v-if="editando" v-model="comunicadoEm" :rotulo="ti.campos.comunicado_anpd_em" com-hora />
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
