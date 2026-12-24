<script setup lang="ts">
import { computed, ref } from 'vue';
import { AlertTriangle, CircleCheck, Copy, FileUp, Hourglass, UserMinus, UserPen, UserPlus, XCircle } from 'lucide-vue-next';
import { ChaveImportacao } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useImportacaoCsv, type PassoImportacao } from '@/composables/useImportacaoCsv';
import { useMensagens } from '@/composables/useMensagens';
import { useToastStore } from '@/stores/toast';

/** RF-ADM-02/03 + RN-ADM-03: assistente de importação com simulação obrigatória e segunda aprovação. */
const t = useMensagens();
const ti = t.admin.importacao;
const toast = useToastStore();
const imp = useImportacaoCsv();
const temCodigo = ref(false);
const entradaArquivo = ref<HTMLInputElement | null>(null);

const PASSOS: readonly PassoImportacao[] = ['arquivo', 'simulacao', 'resultado'];
const indicePasso = computed(() => PASSOS.indexOf(imp.passo.value));
const migalhas = [
  { rotulo: t.admin.titulo, para: '/admin/usuarios' },
  { rotulo: t.admin.secoes.usuarios, para: '/admin/usuarios' },
  { rotulo: ti.titulo },
];
const opcoesChave = Object.values(ChaveImportacao).map((v) => ({ valor: v, rotulo: ti.chaves[v] }));

const grupos = computed(() => {
  const s = imp.simulacao.value;
  if (!s) return [];
  return [
    { chave: 'inclusoes', titulo: ti.inclusoes, icone: UserPlus, tom: 'text-sucesso', itens: s.inclusoes.map((l) => ({ id: `i${l.linha}`, principal: l.nome, detalhe: `${ti.linha(l.linha)} · ${l.email}` })) },
    {
      chave: 'alteracoes',
      titulo: ti.alteracoes,
      icone: UserPen,
      tom: 'text-primaria',
      itens: s.alteracoes.map((l) => ({ id: `a${l.linha}`, principal: l.nome, detalhe: `${ti.linha(l.linha)} · ${ti.camposAlterados(l.campos_alterados.join(', '))}` })),
    },
    { chave: 'inativacoes', titulo: ti.inativacoes, icone: UserMinus, tom: 'text-alerta', itens: s.inativacoes.map((u) => ({ id: `n${u.id}`, principal: u.nome, detalhe: u.email })) },
    { chave: 'erros', titulo: ti.erros, icone: XCircle, tom: 'text-perigo', itens: s.erros.map((e) => ({ id: `e${e.linha}`, principal: ti.linha(e.linha), detalhe: e.mensagens.join(' ') })) },
  ];
});

async function aoEscolher(evento: Event): Promise<void> {
  const arquivo = (evento.target as HTMLInputElement).files?.[0];
  if (arquivo) await imp.carregarArquivo(arquivo, ti.arquivoGrande);
}

async function copiar(codigo: string): Promise<void> {
  await navigator.clipboard.writeText(codigo);
  toast.sucesso(ti.codigoCopiado);
}

function novaImportacao(): void {
  imp.reiniciar();
  temCodigo.value = false;
  if (entradaArquivo.value) entradaArquivo.value.value = '';
}
</script>

<template>
  <LayoutModulo :titulo="ti.titulo" :subtitulo="ti.subtitulo" :migalhas="migalhas">
    <div class="max-w-4xl">
      <ol class="flex flex-wrap items-center gap-2 text-sm" :aria-label="ti.passoAtual(indicePasso + 1, PASSOS.length)">
        <li v-for="(p, i) in PASSOS" :key="p" class="flex items-center gap-2" :aria-current="i === indicePasso ? 'step' : undefined">
          <span
            class="numeros flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold"
            :class="i < indicePasso ? 'bg-sucesso-suave text-sucesso' : i === indicePasso ? 'bg-primaria text-white' : 'bg-canvas text-texto-apagado'"
          >
            <CircleCheck v-if="i < indicePasso" class="h-4 w-4" aria-hidden="true" />
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span :class="i === indicePasso ? 'font-semibold text-texto' : 'text-texto-secundario'">{{ ti.passos[p] }}</span>
          <span v-if="i < PASSOS.length - 1" class="mx-1 h-px w-6 bg-borda" aria-hidden="true" />
        </li>
      </ol>

      <p v-if="imp.erro.value" role="alert" class="mt-4 rounded-xl border border-perigo/30 bg-perigo-suave px-4 py-3 text-sm text-perigo">{{ imp.erro.value }}</p>

      <!-- Passo 1: arquivo -->
      <form v-if="imp.passo.value === 'arquivo'" class="superficie mt-4 grid gap-4 p-5" @submit.prevent="imp.simular(ti.arquivoObrigatorio)">
        <div>
          <p class="rotulo-campo">{{ ti.arquivo }} <span class="text-perigo" aria-hidden="true">*</span></p>
          <label
            class="mt-1 flex min-h-[6rem] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-borda px-4 py-5 text-center transition-colors duration-150 hover:border-primaria focus-within:border-primaria"
          >
            <FileUp class="h-6 w-6 text-texto-apagado" aria-hidden="true" />
            <span class="text-sm font-medium text-primaria">{{ imp.nomeArquivo.value ? ti.arquivoSelecionado(imp.nomeArquivo.value) : ti.selecionarArquivo }}</span>
            <span class="text-xs text-texto-apagado">{{ ti.arquivoAjuda }}</span>
            <input ref="entradaArquivo" type="file" accept=".csv,text/csv" class="sr-only" required @change="aoEscolher" />
          </label>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoSelecao v-model="imp.chave.value" :opcoes="opcoesChave" :rotulo="ti.chave" obrigatorio />
        </div>
        <CaixaSelecao v-model="imp.inativarAusentes.value" :rotulo="ti.inativarAusentes" :descricao="ti.inativarAusentesDescricao" />
        <CaixaSelecao v-model="temCodigo" :rotulo="ti.jaTenhoCodigo" />
        <CampoTexto
          v-if="temCodigo"
          v-model="imp.codigoAprovacao.value"
          :rotulo="ti.codigoAprovacao"
          :ajuda="ti.codigoAjuda"
          autocomplete="off"
          :erro="imp.codigoValido.value ? undefined : ti.codigoInvalido"
        />
        <div class="flex justify-end">
          <BotaoBase tipo="submit" :carregando="imp.processando.value">{{ ti.simular }}</BotaoBase>
        </div>
      </form>

      <!-- Passo 2: simulação -->
      <div v-else-if="imp.passo.value === 'simulacao' && imp.simulacao.value" class="mt-4 grid gap-4">
        <p class="text-sm text-texto-secundario">{{ ti.ativosHoje(imp.simulacao.value.total_usuarios_ativos) }}</p>
        <p v-if="imp.simulacao.value.exige_segunda_aprovacao" class="flex items-start gap-2 rounded-xl border border-alerta/30 bg-alerta-suave px-4 py-3 text-sm text-texto">
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-alerta" aria-hidden="true" />{{ ti.segundaAprovacao }}
        </p>
        <div class="grid gap-4 md:grid-cols-2">
          <section v-for="g in grupos" :key="g.chave" class="superficie p-4" :aria-labelledby="`grupo-${g.chave}`">
            <h2 :id="`grupo-${g.chave}`" class="flex items-center gap-2 text-sm font-semibold text-texto">
              <component :is="g.icone" class="h-4 w-4" :class="g.tom" aria-hidden="true" />
              {{ g.titulo }}
              <span class="numeros ml-auto rounded-full bg-canvas px-2 py-0.5 text-xs text-texto-secundario">{{ g.itens.length }}</span>
            </h2>
            <p v-if="g.itens.length === 0" class="mt-2 text-sm text-texto-apagado">{{ ti.nenhuma }}</p>
            <ul v-else class="mt-2 max-h-64 divide-y divide-borda overflow-y-auto">
              <li v-for="item in g.itens" :key="item.id" class="py-2">
                <p class="text-sm text-texto">{{ item.principal }}</p>
                <p class="text-xs text-texto-apagado">{{ item.detalhe }}</p>
              </li>
            </ul>
          </section>
        </div>
        <p v-if="!imp.podeAplicar.value" class="text-sm text-perigo">{{ ti.corrigirErros }}</p>
        <div class="flex flex-wrap justify-end gap-2">
          <BotaoBase variante="secundario" @click="imp.voltarArquivo">{{ ti.voltarArquivo }}</BotaoBase>
          <BotaoBase :desabilitado="!imp.podeAplicar.value || imp.totalMudancas.value === 0" :carregando="imp.processando.value" @click="imp.aplicar">{{ ti.aplicar }}</BotaoBase>
        </div>
      </div>

      <!-- Passo 3: resultado -->
      <div v-else-if="imp.passo.value === 'resultado' && imp.resultado.value" class="superficie mt-4 p-5">
        <template v-if="imp.resultado.value.status === 'APLICADA'">
          <p class="flex items-center gap-2 text-base font-semibold text-texto">
            <CircleCheck class="h-5 w-5 text-sucesso" aria-hidden="true" />
            {{ ti.aplicada(imp.resultado.value.incluidos, imp.resultado.value.alterados, imp.resultado.value.inativados) }}
          </p>
        </template>
        <template v-else>
          <p class="flex items-center gap-2 text-base font-semibold text-texto"><Hourglass class="h-5 w-5 text-alerta" aria-hidden="true" />{{ ti.aguardando }}</p>
          <p class="mt-2 text-sm text-texto-secundario">{{ imp.resultado.value.mensagem }}</p>
          <p class="mt-4 rotulo-campo">{{ ti.codigoAprovacao }}</p>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <code class="numeros rounded-lg bg-canvas px-3 py-2 text-sm text-texto">{{ imp.resultado.value.aprovacao_id }}</code>
            <BotaoBase variante="secundario" tamanho="sm" :icone="Copy" @click="copiar(imp.resultado.value.aprovacao_id)">{{ ti.copiarCodigo }}</BotaoBase>
          </div>
          <p class="mt-2 text-xs text-texto-apagado">{{ ti.codigoAjuda }}</p>
        </template>
        <div class="mt-5 flex justify-end">
          <BotaoBase variante="secundario" @click="novaImportacao">{{ ti.novaImportacao }}</BotaoBase>
        </div>
      </div>
    </div>
  </LayoutModulo>
</template>
