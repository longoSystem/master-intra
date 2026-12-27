<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { CalendarDays, Camera, Check, MapPin, Pencil, Trash2, Users, Video, X } from 'lucide-vue-next';
import {
  RespostaEvento,
  SituacaoParticipacaoEvento,
  type EventoDetalheDto,
  type FotoDto,
  type ParticipanteEventoDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useImagemProtegida } from '@/composables/useImagemProtegida';
import { useMensagens } from '@/composables/useMensagens';
import { useUploadMultiplo } from '@/composables/useUploadMultiplo';
import {
  adicionarFotosEvento,
  baixarCapaEvento,
  baixarFotoEvento,
  buscarEvento,
  excluirEvento,
  excluirFotoEvento,
  listarFotosEvento,
  listarParticipantesEvento,
  reprocessarFotosEvento,
  responderEvento,
} from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import VisualizadorFotosModal from '@/visoes/galerias/VisualizadorFotosModal.vue';

const t = useMensagens();
const te = t.eventos;
const tg = t.galerias;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idEvento = computed(() => Number(rota.params['id']));
const evento = ref<EventoDetalheDto | null>(null);
const participantes = shallowRef<readonly ParticipanteEventoDto[]>([]);
const fotos = shallowRef<readonly FotoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const respondendo = ref(false);
const confirmarExclusao = ref(false);
const excluindo = ref(false);
const fotoAbertaIndice = ref<number | null>(null);

const capaId = computed(() => (evento.value?.possui_capa ? evento.value.id : null));
const { url: urlCapa } = useImagemProtegida(capaId, baixarCapaEvento);

const upload = useUploadMultiplo();

async function carregar(): Promise<void> {
  if (!Number.isInteger(idEvento.value) || idEvento.value <= 0) {
    await roteador.replace({ name: 'nao-encontrado' });
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    evento.value = await buscarEvento(idEvento.value);
    const [p, f] = await Promise.all([
      listarParticipantesEvento(idEvento.value, { situacao: SituacaoParticipacaoEvento.CONFIRMADO }),
      listarFotosEvento(idEvento.value),
    ]);
    participantes.value = p.itens;
    fotos.value = f.itens;
  } catch (e) {
    const detalhe = extrairErro(e);
    if (detalhe.status === 404) {
      await roteador.replace({ name: 'nao-encontrado' });
      return;
    }
    erro.value = detalhe.mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(idEvento, () => void carregar(), { immediate: true });

async function responder(resposta: RespostaEvento): Promise<void> {
  if (!evento.value) return;
  respondendo.value = true;
  try {
    evento.value = await responderEvento(evento.value.id, resposta);
    const p = await listarParticipantesEvento(evento.value.id, { situacao: SituacaoParticipacaoEvento.CONFIRMADO });
    participantes.value = p.itens;
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    respondendo.value = false;
  }
}

async function enviarFotos(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const arquivos = Array.from(input.files ?? []);
  input.value = '';
  if (!evento.value || arquivos.length === 0) return;
  const ids = await upload.adicionarArquivos(arquivos);
  if (ids.length > 0) {
    await adicionarFotosEvento(evento.value.id, ids);
    fotos.value = (await listarFotosEvento(evento.value.id)).itens;
    upload.limpar();
  }
}

async function reenviarFalhasUpload(): Promise<void> {
  if (!evento.value) return;
  const ids = await upload.reenviarFalhas();
  if (ids.length > 0) {
    await adicionarFotosEvento(evento.value.id, ids);
    fotos.value = (await listarFotosEvento(evento.value.id)).itens;
  }
}

async function confirmarRemoverEvento(): Promise<void> {
  if (!evento.value) return;
  excluindo.value = true;
  try {
    await excluirEvento(evento.value.id);
    toast.mostrar(te.excluido, 'sucesso');
    await roteador.push({ name: 'eventos' });
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    excluindo.value = false;
    confirmarExclusao.value = false;
  }
}

async function removerFoto(fotoId: number): Promise<void> {
  if (!evento.value) return;
  try {
    await excluirFotoEvento(evento.value.id, fotoId);
    fotos.value = fotos.value.filter((f) => f.id !== fotoId);
    fotoAbertaIndice.value = null;
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="evento?.titulo ?? te.titulo"
    :migalhas="[{ rotulo: te.titulo, para: '/eventos' }, { rotulo: evento?.titulo ?? t.comum.detalhes }]"
  >
    <template v-if="evento?.pode_gerenciar" #acoes>
      <BotaoBase variante="secundario" :icone="Pencil" @click="roteador.push({ name: 'evento-editar', params: { id: evento.id } })">
        {{ t.comum.editar }}
      </BotaoBase>
      <BotaoBase variante="perigo" :icone="Trash2" @click="confirmarExclusao = true">
        {{ t.comum.excluir }}
      </BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <div v-else-if="evento" class="space-y-6">
      <div class="superficie overflow-hidden">
        <img v-if="urlCapa" :src="urlCapa" :alt="evento.titulo" class="h-56 w-full object-cover" />
        <div class="space-y-4 p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-1">
              <p class="numeros flex items-center gap-2 text-sm text-texto-secundario">
                <CalendarDays class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
                {{ formatarDataHora(evento.inicio_em) }} – {{ formatarDataHora(evento.termino_em) }}
              </p>
              <p class="flex items-center gap-2 text-sm text-texto-secundario">
                <component :is="evento.online ? Video : MapPin" class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
                {{ evento.local }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <EtiquetaStatus
                v-if="evento.minha_situacao"
                :texto="evento.minha_situacao === 'LISTA_ESPERA' && evento.minha_posicao_espera ? te.suaPosicaoEspera(evento.minha_posicao_espera) : te.situacaoParticipacao[evento.minha_situacao]"
                :tom="evento.minha_situacao === 'CONFIRMADO' ? 'sucesso' : evento.minha_situacao === 'LISTA_ESPERA' ? 'alerta' : 'neutro'"
              />
              <template v-if="evento.pode_responder">
                <BotaoBase
                  v-if="evento.minha_situacao !== 'CONFIRMADO'"
                  :icone="Check"
                  :carregando="respondendo"
                  @click="responder(RespostaEvento.CONFIRMAR)"
                >
                  {{ te.confirmar }}
                </BotaoBase>
                <BotaoBase
                  v-if="evento.minha_situacao !== 'RECUSADO'"
                  variante="secundario"
                  :icone="X"
                  :carregando="respondendo"
                  @click="responder(RespostaEvento.RECUSAR)"
                >
                  {{ te.recusar }}
                </BotaoBase>
              </template>
            </div>
          </div>

          <p v-if="evento.minha_situacao === 'CONFIRMADO'" class="flex items-center justify-between rounded-lg bg-sucesso-suave px-3 py-2 text-xs text-sucesso">
            <span>{{ te.naAgenda }}</span>
            <RouterLink :to="{ name: 'agenda' }" class="font-semibold underline">{{ te.verNaAgenda }}</RouterLink>
          </p>

          <div v-if="evento.descricao_html" class="conteudo-rico border-t border-borda pt-4" v-html="evento.descricao_html" />
        </div>
      </div>

      <section class="superficie p-5">
        <h2 class="text-base font-semibold text-texto">
          {{ te.participantes }}
          <span class="numeros ml-1 text-sm font-normal text-texto-apagado">({{ te.vagas(evento.confirmados, evento.vagas) }})</span>
        </h2>
        <p v-if="participantes.length === 0" class="mt-2 text-sm text-texto-apagado">{{ te.semParticipantes }}</p>
        <ul v-else class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="p in participantes" :key="p.usuario.id" class="flex items-center justify-between rounded-lg bg-canvas px-3 py-2 text-sm">
            <span class="truncate font-medium text-texto">{{ p.usuario.nome }}</span>
            <span class="numeros text-xs text-texto-apagado">{{ formatarDataHora(p.respondido_em) }}</span>
          </li>
        </ul>
      </section>

      <section v-if="evento.permite_fotos || fotos.length > 0" class="superficie p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-semibold text-texto">{{ te.fotosTitulo }}</h2>
          <div class="flex flex-wrap items-center gap-2">
            <BotaoBase
              v-if="evento.pode_gerenciar && fotos.some((f) => f.status_processamento === 'FALHOU')"
              variante="secundario"
              @click="reprocessarFotosEvento(evento.id).then(() => carregar())"
            >
              {{ tg.reprocessar }}
            </BotaoBase>
            <label v-if="evento.pode_enviar_fotos" class="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-primaria px-4 text-sm font-semibold text-white hover:bg-primaria-forte">
              <Camera class="h-4 w-4" aria-hidden="true" />
              {{ te.adicionarFotos }}
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" class="sr-only" @change="enviarFotos" />
            </label>
          </div>
        </div>

        <div v-if="upload.total.value > 0" class="mt-3 rounded-lg border border-borda bg-canvas p-3">
          <div class="flex items-center justify-between text-xs font-medium text-texto-secundario">
            <span class="numeros">{{ tg.progressoEnvio(upload.concluidas.value, upload.total.value) }} ({{ upload.percentual.value }}%)</span>
            <BotaoBase v-if="upload.falhas.value > 0" variante="secundario" tamanho="sm" @click="reenviarFalhasUpload">
              {{ tg.reenviarFalhas }}
            </BotaoBase>
          </div>
          <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-borda">
            <div class="h-full bg-primaria transition-[width] duration-200" :style="{ width: `${upload.percentual.value}%` }" />
          </div>
        </div>

        <p v-if="fotos.length === 0" class="mt-3 text-sm text-texto-apagado">{{ te.semFotos }}</p>
        <div v-else class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          <button
            v-for="(foto, idx) in fotos"
            :key="foto.id"
            type="button"
            class="group relative aspect-square overflow-hidden rounded-lg border border-borda bg-canvas text-left"
            :aria-label="tg.abrirFoto(idx + 1)"
            @click="fotoAbertaIndice = idx"
          >
            <span class="flex h-full w-full items-center justify-center text-xs text-texto-apagado">
              {{ foto.legenda ?? tg.abrirFoto(idx + 1) }}
            </span>
          </button>
        </div>
      </section>
    </div>

    <VisualizadorFotosModal
      v-if="evento && fotoAbertaIndice !== null"
      :fotos="fotos"
      :indice-inicial="fotoAbertaIndice"
      :baixar="(fid) => baixarFotoEvento(evento!.id, fid, false)"
      alvo-remocao="FOTO_EVENTO"
      :pode-excluir="evento.pode_gerenciar"
      @fechar="fotoAbertaIndice = null"
      @excluir="removerFoto"
    />

    <ConfirmacaoExclusao :aberto="confirmarExclusao" :carregando="excluindo" @fechar="confirmarExclusao = false" @confirmar="confirmarRemoverEvento" />
  </LayoutModulo>
</template>
