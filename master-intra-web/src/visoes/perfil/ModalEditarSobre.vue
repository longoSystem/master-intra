<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  FINALIDADE_CAMPOS_SENSIVEIS,
  atualizarPerfilColaboradorEntradaSchema,
  type CampoSensivelPerfil,
  type PerfilProprioDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoMascara from '@/componentes/base/CampoMascara.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarMeuPerfil } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';

export type ModoEdicaoSobre = 'pessoal' | 'contato';

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const;
const CAMISETAS = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG'] as const;

/** RF-PER-02/03: o colaborador edita só dados pessoais e de contato (RN-PER-01). */
const props = defineProps<{ aberto: boolean; modo: ModoEdicaoSobre; perfil: PerfilProprioDto }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const toast = useToastStore();

const textos = ref({ apelido: '', sobre: '', linkedin_url: '', cidade: '', naturalidade: '', genero: '', etnia: '', estado_civil: '', email_pessoal: '' });
const uf = ref<string | null>(null);
const camiseta = ref<string | null>(null);
const filhos = ref<number | null>(null);
const telefonePessoal = ref('');
const celularCorporativo = ref('');
const erros = ref<Record<string, string>>({});
const salvando = ref(false);

const opcoesUf = UFS.map((v) => ({ valor: v, rotulo: v }));
const opcoesCamiseta = CAMISETAS.map((v) => ({ valor: v, rotulo: v }));

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    const d = props.perfil.dados_pessoais;
    const c = props.perfil.contato;
    textos.value = {
      apelido: d.apelido ?? '',
      sobre: d.sobre ?? '',
      linkedin_url: d.linkedin_url ?? '',
      cidade: d.cidade ?? '',
      naturalidade: d.naturalidade ?? '',
      genero: d.genero ?? '',
      etnia: d.etnia ?? '',
      estado_civil: d.estado_civil ?? '',
      email_pessoal: c.email_pessoal ?? '',
    };
    uf.value = d.uf ?? null;
    camiseta.value = d.tamanho_camiseta ?? null;
    filhos.value = d.filhos ?? null;
    telefonePessoal.value = c.telefone_pessoal ?? '';
    celularCorporativo.value = c.celular_corporativo ?? '';
    erros.value = {};
  },
  { immediate: true },
);

/** RN-PER-03: finalidade exibida junto a cada campo sensível opcional. */
function finalidade(campo: CampoSensivelPerfil): string {
  const texto = props.perfil.campos_sensiveis.find((c) => c.campo === campo)?.finalidade ?? FINALIDADE_CAMPOS_SENSIVEIS[campo];
  return t.perfil.finalidade(texto);
}

const nulo = (valor: string): string | null => (valor.trim() === '' ? null : valor.trim());

async function salvar(): Promise<void> {
  const v = textos.value;
  const bruto =
    props.modo === 'pessoal'
      ? {
          dados_pessoais: {
            apelido: nulo(v.apelido),
            sobre: nulo(v.sobre),
            linkedin_url: nulo(v.linkedin_url),
            cidade: nulo(v.cidade),
            uf: uf.value,
            naturalidade: nulo(v.naturalidade),
            genero: nulo(v.genero),
            etnia: nulo(v.etnia),
            estado_civil: nulo(v.estado_civil),
            filhos: filhos.value,
            tamanho_camiseta: camiseta.value,
          },
        }
      : { contato: { telefone_pessoal: nulo(telefonePessoal.value), celular_corporativo: nulo(celularCorporativo.value), email_pessoal: nulo(v.email_pessoal) } };
  const resultado = atualizarPerfilColaboradorEntradaSchema.safeParse(bruto);
  if (!resultado.success) {
    const novos: Record<string, string> = {};
    for (const issue of resultado.error.issues) {
      const campo = String(issue.path[1] ?? issue.path[0] ?? 'geral');
      novos[campo] ??= issue.message;
    }
    erros.value = novos;
    return;
  }
  erros.value = {};
  salvando.value = true;
  try {
    await atualizarMeuPerfil(resultado.data);
    toast.sucesso(t.perfil.salvo);
    emit('salvo');
  } catch (e) {
    const falha = extrairErro(e);
    toast.erro(falha.mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase
    :aberto="aberto"
    :titulo="modo === 'pessoal' ? t.perfil.editarDados : t.perfil.editarContato"
    :largura="modo === 'pessoal' ? 'lg' : 'md'"
    :fechar-ao-clicar-fora="false"
    @fechar="emit('fechar')"
  >
    <form id="form-editar-sobre" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="salvar">
      <template v-if="modo === 'pessoal'">
        <CampoTexto v-model="textos.apelido" :rotulo="t.perfil.campos.apelido" :maxlength="60" :erro="erros['apelido']" />
        <CampoTexto v-model="textos.linkedin_url" tipo="url" :rotulo="t.perfil.campos.linkedin_url" :ajuda="t.perfil.linkedinAjuda" :maxlength="255" :erro="erros['linkedin_url']" />
        <div class="sm:col-span-2">
          <CampoAreaTexto v-model="textos.sobre" :rotulo="t.perfil.campos.sobre" :maxlength="2000" :linhas="4" :erro="erros['sobre']" />
        </div>
        <CampoTexto v-model="textos.cidade" :rotulo="t.perfil.campos.cidade" :maxlength="100" :erro="erros['cidade']" />
        <CampoSelecao v-model="uf" :opcoes="opcoesUf" :rotulo="t.perfil.campos.uf" :erro="erros['uf']" :placeholder="t.comum.selecione" />
        <CampoTexto v-model="textos.naturalidade" :rotulo="t.perfil.campos.naturalidade" :maxlength="100" :erro="erros['naturalidade']" />
        <CampoSelecao v-model="camiseta" :opcoes="opcoesCamiseta" :rotulo="t.perfil.campos.tamanho_camiseta" :placeholder="t.comum.selecione" />
        <CampoTexto v-model="textos.genero" :rotulo="t.perfil.campos.genero" :ajuda="finalidade('genero')" :maxlength="40" :erro="erros['genero']" />
        <CampoTexto v-model="textos.etnia" :rotulo="t.perfil.campos.etnia" :ajuda="finalidade('etnia')" :maxlength="40" :erro="erros['etnia']" />
        <CampoTexto v-model="textos.estado_civil" :rotulo="t.perfil.campos.estado_civil" :ajuda="finalidade('estado_civil')" :maxlength="40" :erro="erros['estado_civil']" />
        <CampoNumero v-model="filhos" :rotulo="t.perfil.campos.filhos" :ajuda="finalidade('filhos')" :minimo="0" :maximo="30" :erro="erros['filhos']" />
      </template>
      <template v-else>
        <CampoMascara v-model="telefonePessoal" mascara="TELEFONE" :rotulo="t.perfil.campos.telefone_pessoal" autocomplete="tel" :erro="erros['telefone_pessoal']" />
        <CampoMascara v-model="celularCorporativo" mascara="TELEFONE" :rotulo="t.perfil.campos.celular_corporativo" :erro="erros['celular_corporativo']" />
        <div class="sm:col-span-2">
          <CampoTexto v-model="textos.email_pessoal" tipo="email" :rotulo="t.perfil.campos.email_pessoal" autocomplete="email" :maxlength="254" :erro="erros['email_pessoal']" />
        </div>
      </template>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
