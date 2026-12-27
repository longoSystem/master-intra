<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  EscopoContatos,
  OperadorCondicao,
  TipoCampoFormulario,
  TipoResponsavelEtapa,
  type CampoFluxoEntrada,
  type CampoFormularioDto,
  type EtapaFluxoEntrada,
  type FluxoGestaoDto,
  type RespostasFormulario,
  type SimulacaoFluxoDto,
  type VersaoFluxoResumoDto,
} from '@master-intra/contratos';
import { ArrowDown, ArrowUp, CheckCircle2, GripVertical, Play, Plus, Save, Trash2, Upload } from 'lucide-vue-next';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import {
  criarCampoRascunho,
  criarCondicaoPadrao,
  criarEtapaRascunho,
  reordenarLista,
  validarDefinicaoConstrutor,
} from '@/composables/useConstrutorFluxo';
import { useMensagens } from '@/composables/useMensagens';
import { useOpcoesEstrutura } from '@/composables/useOpcoesEstrutura';
import { listarColaboradores } from '@/servicos/contatos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import {
  detalharFluxoGestao,
  detalharVersaoFluxo,
  listarVersoesFluxo,
  publicarVersaoFluxo,
  salvarRascunhoFluxo,
  simularFluxo,
} from '@/servicos/requisicoes';
import { listarEstrutura } from '@/servicos/estrutura';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import CamposDinamicosRequisicao from './CamposDinamicosRequisicao.vue';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const fluxoId = computed(() => Number(route.params['id']));
const aba = ref<'formulario' | 'etapas' | 'simulacao' | 'versoes'>('formulario');
const fluxo = ref<FluxoGestaoDto | null>(null);
const versoes = ref<VersaoFluxoResumoDto[]>([]);
const campos = ref<CampoFluxoEntrada[]>([]);
const etapas = ref<EtapaFluxoEntrada[]>([]);
const segmentos = ref<{ valor: number; rotulo: string }[]>([]);
const { cargos, carregar: carregarEstrutura } = useOpcoesEstrutura();

const carregando = ref(true);
const erro = ref<string | null>(null);
const salvando = ref(false);
const publicando = ref(false);
const arrastandoIndice = ref<number | null>(null);

const respostasSimulacao = ref<RespostasFormulario>({});
const resultadoSimulacao = ref<SimulacaoFluxoDto | null>(null);
const simulando = ref(false);

const camposParaPreview = computed<CampoFormularioDto[]>(() =>
  campos.value.map((c, indice) => ({ ...c, id: indice + 1, ordem: indice })),
);

const opcoesTipoCampo = Object.values(TipoCampoFormulario).map((v) => ({ valor: v, rotulo: v }));
const opcoesOperador = Object.values(OperadorCondicao).map((v) => ({ valor: v, rotulo: v }));

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [f, vs, segs] = await Promise.all([
      detalharFluxoGestao(fluxoId.value),
      listarVersoesFluxo(fluxoId.value),
      listarEstrutura('segmentos', { pagina: 1, porPagina: 100 }),
      carregarEstrutura(),
    ]);
    fluxo.value = f;
    versoes.value = vs;
    segmentos.value = segs.itens.map((s) => ({ valor: s.id, rotulo: s.nome }));

    const versaoAlvo = f.rascunho?.id ?? f.versao_publicada?.id;
    if (versaoAlvo) {
      const det = await detalharVersaoFluxo(fluxoId.value, versaoAlvo);
      campos.value = det.campos.map((c) => ({
        chave: c.chave,
        rotulo: c.rotulo,
        tipo: c.tipo,
        obrigatorio: c.obrigatorio,
        ajuda: c.ajuda,
        opcoes: c.opcoes,
        condicao_exibicao: c.condicao_exibicao,
      }));
      etapas.value = det.etapas.map((e) => ({
        chave: e.chave,
        nome: e.nome,
        descricao: e.descricao,
        tipo_responsavel: e.tipo_responsavel,
        responsavel_id: e.responsavel?.id ?? null,
        prazo_horas_uteis: e.prazo_horas_uteis,
        regras_desvio: e.regras_desvio,
      }));
    }
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await router.replace({ name: 'sem-acesso' });
      return;
    }
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function salvarRascunho(): Promise<boolean> {
  salvando.value = true;
  try {
    await salvarRascunhoFluxo(fluxoId.value, { etapas: etapas.value, campos: campos.value });
    versoes.value = await listarVersoesFluxo(fluxoId.value);
    toast.mostrar('Rascunho salvo.', 'sucesso');
    return true;
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
    return false;
  } finally {
    salvando.value = false;
  }
}

async function publicar(): Promise<void> {
  const erroValidacao = validarDefinicaoConstrutor(etapas.value, campos.value);
  if (erroValidacao) {
    toast.mostrar(erroValidacao, 'info');
    return;
  }
  const ok = await salvarRascunho();
  if (!ok) return;
  publicando.value = true;
  try {
    await publicarVersaoFluxo(fluxoId.value);
    versoes.value = await listarVersoesFluxo(fluxoId.value);
    toast.mostrar('Versão publicada com sucesso.', 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    publicando.value = false;
  }
}

async function executarSimulacao(): Promise<void> {
  const ok = await salvarRascunho();
  if (!ok) return;
  simulando.value = true;
  try {
    resultadoSimulacao.value = await simularFluxo(fluxoId.value, { respostas: respostasSimulacao.value });
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    simulando.value = false;
  }
}

function adicionarCampo(): void {
  campos.value = [...campos.value, criarCampoRascunho(campos.value)];
}

function moverCampo(origem: number, destino: number): void {
  campos.value = reordenarLista(campos.value, origem, destino);
}

function removerCampo(indice: number): void {
  campos.value = campos.value.filter((_, i) => i !== indice);
}

function textoOpcoes(campo: CampoFluxoEntrada): string {
  return (campo.opcoes ?? []).map((o) => `${o.valor}:${o.rotulo}`).join('\n');
}

function atualizarOpcoes(indice: number, texto: string): void {
  const linhas = texto
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [valor, ...resto] = l.split(':');
      const v = (valor ?? '').trim();
      const r = resto.join(':').trim() || v;
      return { valor: v, rotulo: r };
    });
  const atual = campos.value[indice];
  if (!atual) return;
  campos.value = campos.value.map((c, i) => (i === indice ? { ...c, opcoes: linhas.length ? linhas : null } : c));
}

function alternarCondicaoCampo(indice: number, ativo: boolean): void {
  const primeiroAnterior = campos.value[0]?.chave ?? '';
  campos.value = campos.value.map((c, i) =>
    i === indice ? { ...c, condicao_exibicao: ativo && primeiroAnterior ? criarCondicaoPadrao(primeiroAnterior) : null } : c,
  );
}

function adicionarEtapa(): void {
  etapas.value = [...etapas.value, criarEtapaRascunho(etapas.value)];
}

function moverEtapa(origem: number, destino: number): void {
  etapas.value = reordenarLista(etapas.value, origem, destino);
}

function aoSoltarEtapa(destino: number): void {
  if (arrastandoIndice.value !== null) {
    moverEtapa(arrastandoIndice.value, destino);
    arrastandoIndice.value = null;
  }
}

function removerEtapa(indice: number): void {
  etapas.value = etapas.value.filter((_, i) => i !== indice);
}

function adicionarDesvio(etapaIndice: number): void {
  const primeiraChave = campos.value[0]?.chave ?? '';
  if (!primeiraChave) {
    toast.mostrar('Adicione ao menos um campo no formulário para criar desvios.', 'info');
    return;
  }
  etapas.value = etapas.value.map((e, i) =>
    i === etapaIndice
      ? {
          ...e,
          regras_desvio: [
            ...e.regras_desvio,
            { condicoes: [criarCondicaoPadrao(primeiraChave)], etapa_destino: null },
          ],
        }
      : e,
  );
}

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  const res = await listarColaboradores({ pagina: 1, escopo: EscopoContatos.TODOS, palavraChave: termo });
  return res.itens.map((u) => ({ id: u.id, nome: u.nome, detalhe: u.cargo?.nome ?? null }));
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="fluxo ? `${tr.construtor.titulo} — ${fluxo.nome}` : tr.construtor.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/requisicoes' },
      { rotulo: tr.configuracoes, para: '/requisicoes/configuracoes' },
      { rotulo: fluxo?.nome ?? tr.construtor.titulo },
    ]"
  >
    <template #acoes>
      <BotaoBase variante="secundario" :icone="Save" :carregando="salvando" @click="salvarRascunho">
        {{ tr.construtor.salvarRascunho }}
      </BotaoBase>
      <BotaoBase :icone="Upload" :carregando="publicando" @click="publicar">
        {{ tr.construtor.publicarVersao }}
      </BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="8" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <div v-else class="space-y-5">
      <AbasSublinhadas
        v-model="aba"
        :rotulo="tr.construtor.titulo"
        :abas="[
          { valor: 'formulario', rotulo: tr.construtor.abas.formulario },
          { valor: 'etapas', rotulo: tr.construtor.abas.etapas },
          { valor: 'simulacao', rotulo: tr.construtor.abas.simulacao },
          { valor: 'versoes', rotulo: tr.construtor.abas.versoes },
        ]"
      />

      <section v-if="aba === 'formulario'" class="space-y-4">
        <div class="flex justify-end">
          <BotaoBase :icone="Plus" @click="adicionarCampo">{{ tr.construtor.adicionarCampo }}</BotaoBase>
        </div>

        <div v-for="(campo, idx) in campos" :key="campo.chave" class="rounded-xl border border-borda bg-superficie p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-borda pb-2">
            <span class="text-xs font-semibold text-texto-secundario">Campo #{{ idx + 1 }} · chave: {{ campo.chave }}</span>
            <div class="flex items-center gap-1">
              <BotaoBase variante="secundario" :icone="ArrowUp" :desabilitado="idx === 0" :aria-label="tr.construtor.moverCima" @click="moverCampo(idx, idx - 1)" />
              <BotaoBase variante="secundario" :icone="ArrowDown" :desabilitado="idx === campos.length - 1" :aria-label="tr.construtor.moverBaixo" @click="moverCampo(idx, idx + 1)" />
              <BotaoBase variante="perigo" :icone="Trash2" :aria-label="t.comum.excluir" @click="removerCampo(idx)" />
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-3">
            <CampoTexto v-model="campo.rotulo" rotulo="Rótulo" obrigatorio />
            <CampoTexto v-model="campo.chave" rotulo="Chave (snake_case)" obrigatorio />
            <CampoSelecao v-model="campo.tipo" rotulo="Tipo" :opcoes="opcoesTipoCampo" />
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <CampoTexto :model-value="campo.ajuda ?? ''" rotulo="Texto de ajuda" @update:model-value="campo.ajuda = $event || null" />
            <div class="flex items-end pb-2">
              <CaixaSelecao v-model="campo.obrigatorio" rotulo="Campo obrigatório" />
            </div>
          </div>

          <CampoAreaTexto
            v-if="campo.tipo === TipoCampoFormulario.LISTA || campo.tipo === TipoCampoFormulario.MULTIPLA_ESCOLHA"
            :model-value="textoOpcoes(campo)"
            rotulo="Opções (uma por linha, formato valor:rótulo)"
            @update:model-value="atualizarOpcoes(idx, $event)"
          />

          <div class="border-t border-borda pt-3 space-y-2">
            <CaixaSelecao
              :model-value="campo.condicao_exibicao !== null"
              rotulo="Exibir somente mediante condição"
              @update:model-value="alternarCondicaoCampo(idx, $event)"
            />
            <div v-if="campo.condicao_exibicao" class="grid gap-2 sm:grid-cols-3">
              <CampoSelecao
                v-model="campo.condicao_exibicao.campo"
                rotulo="Campo de referência"
                :opcoes="campos.filter((_, i) => i !== idx).map((c) => ({ valor: c.chave, rotulo: c.rotulo }))"
              />
              <CampoSelecao v-model="campo.condicao_exibicao.operador" rotulo="Operador" :opcoes="opcoesOperador" />
              <CampoTexto
                :model-value="String(campo.condicao_exibicao.valor)"
                rotulo="Valor esperado"
                @update:model-value="campo.condicao_exibicao!.valor = $event"
              />
            </div>
          </div>
        </div>
      </section>

      <section v-else-if="aba === 'etapas'" class="space-y-4">
        <div class="flex justify-end">
          <BotaoBase :icone="Plus" @click="adicionarEtapa">{{ tr.construtor.adicionarEtapa }}</BotaoBase>
        </div>

        <div
          v-for="(etapa, idx) in etapas"
          :key="etapa.chave"
          draggable="true"
          class="rounded-xl border border-borda bg-superficie p-4 space-y-3"
          @dragstart="arrastandoIndice = idx"
          @dragover.prevent
          @drop="aoSoltarEtapa(idx)"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-borda pb-2">
            <span class="flex items-center gap-2 text-xs font-semibold text-texto-secundario">
              <GripVertical class="h-4 w-4 cursor-grab" aria-hidden="true" />
              Etapa {{ idx + 1 }} · {{ etapa.chave }}
            </span>
            <div class="flex items-center gap-1">
              <BotaoBase variante="secundario" :icone="ArrowUp" :desabilitado="idx === 0" :aria-label="tr.construtor.moverCima" @click="moverEtapa(idx, idx - 1)" />
              <BotaoBase variante="secundario" :icone="ArrowDown" :desabilitado="idx === etapas.length - 1" :aria-label="tr.construtor.moverBaixo" @click="moverEtapa(idx, idx + 1)" />
              <BotaoBase variante="perigo" :icone="Trash2" :aria-label="t.comum.excluir" @click="removerEtapa(idx)" />
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-3">
            <CampoTexto v-model="etapa.nome" rotulo="Nome da etapa" obrigatorio />
            <CampoTexto v-model="etapa.chave" rotulo="Chave" obrigatorio />
            <CampoNumero v-model="etapa.prazo_horas_uteis" rotulo="Prazo (horas úteis)" />
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <CampoSelecao
              v-model="etapa.tipo_responsavel"
              rotulo="Tipo de responsável"
              :opcoes="[
                { valor: TipoResponsavelEtapa.SUPERIOR, rotulo: 'Superior imediato do solicitante' },
                { valor: TipoResponsavelEtapa.PESSOA, rotulo: 'Pessoa específica' },
                { valor: TipoResponsavelEtapa.GRUPO, rotulo: 'Segmento' },
                { valor: TipoResponsavelEtapa.CARGO, rotulo: 'Cargo' },
              ]"
              @update:model-value="etapa.responsavel_id = null"
            />
            <div v-if="etapa.tipo_responsavel === TipoResponsavelEtapa.PESSOA">
              <BuscaPessoa
                :model-value="null"
                rotulo="Responsável (pessoa)"
                :buscar="buscarPessoas"
                :ajuda="etapa.responsavel_id ? `ID selecionado: ${etapa.responsavel_id}` : undefined"
                @update:model-value="etapa.responsavel_id = $event?.id ?? null"
              />
            </div>
            <CampoSelecao
              v-else-if="etapa.tipo_responsavel === TipoResponsavelEtapa.GRUPO"
              :model-value="etapa.responsavel_id ? String(etapa.responsavel_id) : ''"
              rotulo="Segmento responsável"
              :opcoes="segmentos.map((s) => ({ valor: String(s.valor), rotulo: s.rotulo }))"
              @update:model-value="etapa.responsavel_id = $event ? Number($event) : null"
            />
            <CampoSelecao
              v-else-if="etapa.tipo_responsavel === TipoResponsavelEtapa.CARGO"
              :model-value="etapa.responsavel_id ? String(etapa.responsavel_id) : ''"
              rotulo="Cargo responsável"
              :opcoes="cargos.map((c) => ({ valor: String(c.valor), rotulo: c.rotulo }))"
              @update:model-value="etapa.responsavel_id = $event ? Number($event) : null"
            />
          </div>

          <div class="border-t border-borda pt-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-texto-secundario">Regras de desvio condicional</span>
              <BotaoBase variante="secundario" :icone="Plus" @click="adicionarDesvio(idx)">Adicionar desvio</BotaoBase>
            </div>
            <div v-for="(desvio, dIdx) in etapa.regras_desvio" :key="dIdx" class="grid gap-2 rounded-lg border border-borda bg-canvas p-3 sm:grid-cols-4">
              <CampoSelecao
                v-if="desvio.condicoes[0]"
                v-model="desvio.condicoes[0].campo"
                rotulo="Campo"
                :opcoes="campos.map((c) => ({ valor: c.chave, rotulo: c.rotulo }))"
              />
              <CampoSelecao
                v-if="desvio.condicoes[0]"
                v-model="desvio.condicoes[0].operador"
                rotulo="Operador"
                :opcoes="opcoesOperador"
              />
              <CampoTexto
                v-if="desvio.condicoes[0]"
                :model-value="String(desvio.condicoes[0].valor)"
                rotulo="Valor"
                @update:model-value="desvio.condicoes[0]!.valor = $event"
              />
              <CampoSelecao
                :model-value="desvio.etapa_destino ?? ''"
                rotulo="Ir para etapa"
                placeholder="Concluir fluxo"
                :opcoes="etapas.map((e) => ({ valor: e.chave, rotulo: e.nome }))"
                @update:model-value="desvio.etapa_destino = $event || null"
              />
            </div>
          </div>
        </div>
      </section>

      <section v-else-if="aba === 'simulacao'" class="grid gap-6 lg:grid-cols-12">
        <div class="rounded-xl border border-borda bg-superficie p-5 space-y-4 lg:col-span-7">
          <h2 class="text-base font-semibold text-texto">Pré-visualização do formulário</h2>
          <CamposDinamicosRequisicao v-model="respostasSimulacao" :campos="camposParaPreview" />
          <div class="flex justify-end">
            <BotaoBase :icone="Play" :carregando="simulando" @click="executarSimulacao">{{ tr.construtor.simular }}</BotaoBase>
          </div>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-5 space-y-3 lg:col-span-5">
          <h2 class="text-base font-semibold text-texto">Caminho simulado</h2>
          <p v-if="!resultadoSimulacao" class="text-sm text-texto-secundario">Preencha os campos de teste e clique em Simular caminho.</p>
          <ol v-else class="space-y-2">
            <li v-for="passo in resultadoSimulacao.caminho" :key="passo.chave" class="flex items-center gap-2 rounded-lg border border-borda bg-canvas p-3 text-sm">
              <CheckCircle2 class="h-4 w-4 text-sucesso" aria-hidden="true" />
              <div>
                <p class="font-medium text-texto">{{ passo.nome }}</p>
                <p class="text-xs text-texto-secundario">
                  {{ passo.responsavel?.nome ?? 'Superior imediato' }}
                  <span v-if="passo.prazo_horas_uteis"> · {{ passo.prazo_horas_uteis }}h úteis</span>
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section v-else class="rounded-xl border border-borda bg-superficie p-5">
        <h2 class="text-base font-semibold text-texto">Histórico de versões</h2>
        <ul class="mt-4 divide-y divide-borda">
          <li v-for="v in versoes" :key="v.id" class="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div>
              <span class="numeros font-semibold text-texto">Versão {{ v.numero }}</span>
              <span class="ml-2 text-xs text-texto-secundario">{{ v.status }}</span>
            </div>
            <span class="numeros text-xs text-texto-apagado">
              {{ v.publicada_em ? `Publicada em ${formatarDataHora(v.publicada_em)}` : `Criada em ${formatarDataHora(v.criado_em)}` }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </LayoutModulo>
</template>
