<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Globe, Lock, LogIn, LogOut, Plus, UserPlus } from 'lucide-vue-next';
import {
  PapelComunidade,
  StatusMembroComunidade,
  TipoComunidade,
  type ComunidadeDto,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import {
  convidarMembroComunidade,
  criarComunidade,
  ingressarComunidade,
  listarComunidades,
  responderConviteComunidade,
  sairComunidade,
} from '@/servicos/engajamento';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

/** RF-ENG-05: Comunidades temáticas abertas ou por convite. */
const t = useMensagens();
const tco = t.engajamento.comunidades;
const auth = useAuthStore();
const toast = useToastStore();

const podeCriar = computed(() => auth.pode('ENG', 'CRIAR'));
const lista = useListaPaginada<ComunidadeDto>((p) => listarComunidades(p));

const modalNova = ref(false);
const nome = ref('');
const slug = ref('');
const descricao = ref('');
const tipo = ref<TipoComunidade>(TipoComunidade.ABERTA);
const salvando = ref(false);

const modalConvidar = ref(false);
const comunidadeAlvo = ref<ComunidadeDto | null>(null);
const convidado = ref<PessoaEncontrada | null>(null);

async function buscarColegas(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo ?? n.departamento }));
}

async function salvarComunidade(): Promise<void> {
  if (!nome.value.trim() || !slug.value.trim()) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  salvando.value = true;
  try {
    await criarComunidade({
      nome: nome.value.trim(),
      slug: slug.value.trim().toLowerCase(),
      descricao: descricao.value.trim() || null,
      tipo: tipo.value,
    });
    modalNova.value = false;
    nome.value = '';
    slug.value = '';
    descricao.value = '';
    toast.sucesso(t.comum.salvo);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function ingressar(c: ComunidadeDto): Promise<void> {
  try {
    await ingressarComunidade(c.id);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function sair(c: ComunidadeDto): Promise<void> {
  try {
    await sairComunidade(c.id);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function responderConvite(c: ComunidadeDto, aceitar: boolean): Promise<void> {
  try {
    await responderConviteComunidade(c.id, { aceitar });
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function enviarConvite(): Promise<void> {
  if (!comunidadeAlvo.value || !convidado.value) return;
  try {
    await convidarMembroComunidade(comunidadeAlvo.value.id, {
      usuario_id: convidado.value.id,
      papel: PapelComunidade.MEMBRO,
    });
    modalConvidar.value = false;
    convidado.value = null;
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(lista.carregar);
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-texto">{{ t.engajamento.abas.comunidades }}</h2>
      <BotaoBase v-if="podeCriar" :icone="Plus" @click="modalNova = true">{{ tco.nova }}</BotaoBase>
    </div>

    <EstadoCarregando v-if="lista.carregando.value" :linhas="4" />
    <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="tco.vazio" />

    <div v-else class="grid gap-4 md:grid-cols-2">
      <article v-for="c in lista.itens.value" :key="c.id" class="superficie flex flex-col justify-between gap-3 p-5">
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <h3 class="text-base font-bold text-texto">{{ c.nome }}</h3>
            <EtiquetaStatus
              :texto="c.tipo === TipoComunidade.ABERTA ? tco.aberta : tco.convite"
              :tom="c.tipo === TipoComunidade.ABERTA ? 'sucesso' : 'alerta'"
              :icone="c.tipo === TipoComunidade.ABERTA ? Globe : Lock"
            />
          </div>
          <p v-if="c.descricao" class="text-sm text-texto-secundario">{{ c.descricao }}</p>
          <p class="text-xs tabular-nums text-texto-apagado">{{ tco.membros(c.total_membros_ativos) }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2 border-t border-borda pt-3">
          <template v-if="c.meu_status === StatusMembroComunidade.PENDENTE">
            <BotaoBase tamanho="sm" @click="responderConvite(c, true)">{{ tco.aceitarConvite }}</BotaoBase>
            <BotaoBase variante="fantasma" tamanho="sm" @click="responderConvite(c, false)">{{ tco.recusarConvite }}</BotaoBase>
          </template>
          <template v-else-if="c.meu_status === StatusMembroComunidade.ATIVO">
            <BotaoBase
              v-if="c.meu_papel === PapelComunidade.ADMIN || c.meu_papel === PapelComunidade.MODERADOR"
              variante="secundario"
              tamanho="sm"
              :icone="UserPlus"
              @click="comunidadeAlvo = c; modalConvidar = true"
            >
              {{ tco.convidar }}
            </BotaoBase>
            <BotaoBase variante="fantasma" tamanho="sm" :icone="LogOut" @click="sair(c)">
              {{ tco.sair }}
            </BotaoBase>
          </template>
          <BotaoBase
            v-else-if="c.tipo === TipoComunidade.ABERTA"
            tamanho="sm"
            :icone="LogIn"
            @click="ingressar(c)"
          >
            {{ tco.ingressar }}
          </BotaoBase>
        </div>
      </article>
    </div>

    <ModalBase :aberto="modalNova" :titulo="tco.nova" @fechar="modalNova = false">
      <form class="space-y-4" @submit.prevent="salvarComunidade">
        <CampoTexto v-model="nome" :rotulo="tco.nome" obrigatorio />
        <CampoTexto v-model="slug" :rotulo="tco.slug" obrigatorio placeholder="ex: clube-leitura" />
        <CampoTexto v-model="descricao" :rotulo="tco.descricao" />
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">{{ tco.tipo }}</label>
          <select v-model="tipo" class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm">
            <option :value="TipoComunidade.ABERTA">{{ tco.aberta }}</option>
            <option :value="TipoComunidade.CONVITE">{{ tco.convite }}</option>
          </select>
        </div>
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalNova = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalConvidar" :titulo="tco.convidar" @fechar="modalConvidar = false">
      <form class="space-y-4" @submit.prevent="enviarConvite">
        <BuscaPessoa v-model="convidado" :rotulo="tco.convidar" :buscar="buscarColegas" obrigatorio />
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalConvidar = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ tco.convidar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
