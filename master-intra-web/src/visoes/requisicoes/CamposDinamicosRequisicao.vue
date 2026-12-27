<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  EscopoContatos,
  TipoCampoFormulario,
  type AnexoDto,
  type CampoFormularioDto,
  type RespostasFormulario,
  type ValorResposta,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { camposVisiveisFormulario, converterMoedaParaNumero, formatarMoedaBrl } from '@/composables/useFormularioRequisicao';
import { useMensagens } from '@/composables/useMensagens';
import { listarColaboradores } from '@/servicos/contatos';

const props = withDefaults(
  defineProps<{
    campos: readonly CampoFormularioDto[];
    erros?: Readonly<Record<string, string>>;
    somenteLeitura?: boolean;
  }>(),
  { erros: () => ({}), somenteLeitura: false },
);

const modelo = defineModel<RespostasFormulario>({ required: true });
const t = useMensagens();

const visiveis = computed(() => camposVisiveisFormulario(props.campos, modelo.value));
const rascunhoMoeda = ref<Record<string, string>>({});
const pessoasSelecionadas = ref<Record<string, PessoaEncontrada | null>>({});
const anexosPorCampo = ref<Record<string, AnexoDto[]>>({});

function valorTexto(chave: string): string {
  const v = modelo.value[chave];
  return typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v);
}

function valorNumero(chave: string): number | null {
  const v = modelo.value[chave];
  return typeof v === 'number' ? v : null;
}

function valorListaString(chave: string): string[] {
  const v = modelo.value[chave];
  return Array.isArray(v) ? v.map(String) : [];
}

function atualizarCampo(chave: string, valor: ValorResposta | null): void {
  modelo.value = { ...modelo.value, [chave]: valor };
}

function textoMoeda(chave: string): string {
  if (rascunhoMoeda.value[chave] !== undefined) return rascunhoMoeda.value[chave];
  const n = valorNumero(chave);
  return n === null ? '' : n.toFixed(2).replace('.', ',');
}

function aoDigitarMoeda(chave: string, texto: string): void {
  rascunhoMoeda.value = { ...rascunhoMoeda.value, [chave]: texto };
  atualizarCampo(chave, converterMoedaParaNumero(texto));
}

function alternarMultipla(chave: string, opcaoValor: string): void {
  const atuais = valorListaString(chave);
  const proximos = atuais.includes(opcaoValor)
    ? atuais.filter((item) => item !== opcaoValor)
    : [...atuais, opcaoValor];
  atualizarCampo(chave, proximos);
}

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  const res = await listarColaboradores({ pagina: 1, escopo: EscopoContatos.TODOS, palavraChave: termo });
  return res.itens.map((u) => ({ id: u.id, nome: u.nome, detalhe: u.cargo?.nome ?? null }));
}

function aoSelecionarPessoa(chave: string, pessoa: PessoaEncontrada | null): void {
  pessoasSelecionadas.value = { ...pessoasSelecionadas.value, [chave]: pessoa };
  atualizarCampo(chave, pessoa ? pessoa.id : null);
}

function aoAtualizarAnexos(chave: string, lista: AnexoDto[]): void {
  anexosPorCampo.value = { ...anexosPorCampo.value, [chave]: lista };
  atualizarCampo(chave, lista.map((a) => a.id));
}
</script>

<template>
  <div class="space-y-4">
    <div v-for="campo in visiveis" :key="campo.chave" class="space-y-1">
      <CampoTexto
        v-if="campo.tipo === TipoCampoFormulario.TEXTO"
        :model-value="valorTexto(campo.chave)"
        :rotulo="campo.rotulo"
        :obrigatorio="campo.obrigatorio"
        :ajuda="campo.ajuda ?? undefined"
        :erro="erros[campo.chave]"
        :disabled="somenteLeitura"
        @update:model-value="atualizarCampo(campo.chave, $event)"
      />

      <CampoAreaTexto
        v-else-if="campo.tipo === TipoCampoFormulario.TEXTO_LONGO"
        :model-value="valorTexto(campo.chave)"
        :rotulo="campo.rotulo"
        :obrigatorio="campo.obrigatorio"
        :ajuda="campo.ajuda ?? undefined"
        :erro="erros[campo.chave]"
        :disabled="somenteLeitura"
        @update:model-value="atualizarCampo(campo.chave, $event)"
      />

      <CampoNumero
        v-else-if="campo.tipo === TipoCampoFormulario.NUMERO"
        :model-value="valorNumero(campo.chave)"
        :rotulo="campo.rotulo"
        :obrigatorio="campo.obrigatorio"
        :ajuda="campo.ajuda ?? undefined"
        :erro="erros[campo.chave]"
        @update:model-value="atualizarCampo(campo.chave, $event)"
      />

      <div v-else-if="campo.tipo === TipoCampoFormulario.MOEDA">
        <CampoTexto
          :model-value="textoMoeda(campo.chave)"
          :rotulo="`${campo.rotulo} (R$)`"
          :obrigatorio="campo.obrigatorio"
          :ajuda="campo.ajuda ?? (valorNumero(campo.chave) !== null ? formatarMoedaBrl(valorNumero(campo.chave)) : undefined)"
          :erro="erros[campo.chave]"
          :disabled="somenteLeitura"
          placeholder="0,00"
          @update:model-value="aoDigitarMoeda(campo.chave, $event)"
        />
      </div>

      <CampoDataCivil
        v-else-if="campo.tipo === TipoCampoFormulario.DATA"
        :model-value="valorTexto(campo.chave) || null"
        :rotulo="campo.rotulo"
        :obrigatorio="campo.obrigatorio"
        :ajuda="campo.ajuda ?? undefined"
        :erro="erros[campo.chave]"
        @update:model-value="atualizarCampo(campo.chave, $event)"
      />

      <CampoSelecao
        v-else-if="campo.tipo === TipoCampoFormulario.LISTA"
        :model-value="valorTexto(campo.chave)"
        :rotulo="campo.rotulo"
        :obrigatorio="campo.obrigatorio"
        :ajuda="campo.ajuda ?? undefined"
        :erro="erros[campo.chave]"
        :placeholder="t.comum.selecione"
        :opcoes="(campo.opcoes ?? []).map((o) => ({ valor: o.valor, rotulo: o.rotulo }))"
        @update:model-value="atualizarCampo(campo.chave, $event || null)"
      />

      <fieldset v-else-if="campo.tipo === TipoCampoFormulario.MULTIPLA_ESCOLHA" class="space-y-2">
        <legend class="rotulo-campo">
          {{ campo.rotulo }}
          <span v-if="campo.obrigatorio" class="text-perigo" aria-hidden="true">*</span>
        </legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label
            v-for="opcao in campo.opcoes ?? []"
            :key="opcao.valor"
            class="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-texto hover:bg-canvas"
          >
            <input
              type="checkbox"
              class="h-4 w-4 accent-primaria"
              :checked="valorListaString(campo.chave).includes(opcao.valor)"
              :disabled="somenteLeitura"
              @change="alternarMultipla(campo.chave, opcao.valor)"
            />
            <span>{{ opcao.rotulo }}</span>
          </label>
        </div>
        <p v-if="campo.ajuda" class="text-xs text-texto-apagado">{{ campo.ajuda }}</p>
        <p v-if="erros[campo.chave]" class="text-sm text-perigo" role="alert">{{ erros[campo.chave] }}</p>
      </fieldset>

      <BuscaPessoa
        v-else-if="campo.tipo === TipoCampoFormulario.USUARIO"
        :model-value="pessoasSelecionadas[campo.chave] ?? null"
        :rotulo="campo.rotulo"
        :buscar="buscarPessoas"
        :obrigatorio="campo.obrigatorio"
        :ajuda="campo.ajuda ?? undefined"
        :erro="erros[campo.chave]"
        @update:model-value="aoSelecionarPessoa(campo.chave, $event)"
      />

      <div v-else-if="campo.tipo === TipoCampoFormulario.ARQUIVO" class="space-y-1">
        <UploadAnexos
          :model-value="anexosPorCampo[campo.chave] ?? []"
          :rotulo="campo.obrigatorio ? `${campo.rotulo} *` : campo.rotulo"
          @update:model-value="aoAtualizarAnexos(campo.chave, $event)"
        />
        <p v-if="campo.ajuda" class="text-xs text-texto-apagado">{{ campo.ajuda }}</p>
        <p v-if="erros[campo.chave]" class="text-sm text-perigo" role="alert">{{ erros[campo.chave] }}</p>
      </div>
    </div>
  </div>
</template>
