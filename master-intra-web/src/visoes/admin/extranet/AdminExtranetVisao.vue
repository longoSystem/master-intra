<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  ClipboardList,
  Copy,
  FileText,
  MailPlus,
  Plus,
  ShieldAlert,
  Users,
} from 'lucide-vue-next';
import {
  StatusDenuncia,
  type CampoFormularioPublicoDto,
  type CompartilhamentoExternoDto,
  type DenunciaGestaoDto,
  type FormularioPublicoDto,
  type PerfilAcessoDto,
  type UsuarioDto,
} from '@master-intra/contratos';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { TOM_STATUS_DENUNCIA } from '@/composables/useExtranet';
import { useMensagens } from '@/composables/useMensagens';
import { listarPerfisAcesso } from '@/servicos/acessos';
import { enviarAnexo } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';
import {
  atualizarDenunciaGestao,
  convidarUsuarioExterno,
  criarCompartilhamento,
  criarFormularioExtranet,
  listarCompartilhamentos,
  listarDenunciasGestao,
  listarFormulariosExtranet,
} from '@/servicos/extranet';
import { inativarUsuario, listarUsuarios, reativarUsuario } from '@/servicos/usuarios';
import { useEmpresaStore } from '@/stores/empresa';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

type AbaAdminExt = 'usuarios' | 'compartilhamentos' | 'formularios' | 'denuncias';

const t = useMensagens();
const toast = useToastStore();
const empresa = useEmpresaStore();

const aba = ref<AbaAdminExt>('usuarios');
const abas = computed<readonly Aba<AbaAdminExt>[]>(() => [
  { valor: 'usuarios', rotulo: t.adminExtranet.abas.usuarios, icone: Users },
  { valor: 'compartilhamentos', rotulo: t.adminExtranet.abas.compartilhamentos, icone: FileText },
  { valor: 'formularios', rotulo: t.adminExtranet.abas.formularios, icone: ClipboardList },
  { valor: 'denuncias', rotulo: t.adminExtranet.abas.denuncias, icone: ShieldAlert },
]);

const carregando = ref(true);
const erro = ref<string | null>(null);
const usuariosExternos = ref<UsuarioDto[]>([]);
const perfis = ref<PerfilAcessoDto[]>([]);
const compartilhamentos = ref<CompartilhamentoExternoDto[]>([]);
const formularios = ref<FormularioPublicoDto[]>([]);
const denuncias = ref<DenunciaGestaoDto[]>([]);
const filtroStatusDenuncia = ref<StatusDenuncia | ''>('');

// Modal convite
const modalConvite = ref(false);
const conviteNome = ref('');
const conviteEmail = ref('');
const convitePerfilId = ref<string>('');
const conviteValidadeDias = ref<number | null>(7);
const salvandoConvite = ref(false);

// Modal compartilhamento
const modalCompartilhamento = ref(false);
const compTitulo = ref('');
const compPerfilId = ref<string>('');
const compMaxDownloads = ref<number | null>(null);
const compArquivo = ref<File | null>(null);
const salvandoComp = ref(false);

// Modal formulário
const modalFormulario = ref(false);
const formTitulo = ref('');
const formSlug = ref('');
const formDescricao = ref('');
const formCampos = ref<CampoFormularioPublicoDto[]>([
  { chave: 'nome', rotulo: 'Nome', tipo: 'TEXTO', obrigatorio: true },
]);
const salvandoForm = ref(false);

// Modal triagem denúncia
const denunciaEmTriagem = ref<DenunciaGestaoDto | null>(null);
const triagemStatus = ref<StatusDenuncia>(StatusDenuncia.EM_APURACAO);
const triagemResposta = ref('');
const salvandoTriagem = ref(false);

const migalhas = computed(() => [
  { rotulo: t.admin.titulo, para: '/admin' },
  { rotulo: t.adminExtranet.titulo },
]);

const opcoesPerfil = computed(() =>
  perfis.value.map((p) => ({ valor: String(p.id), rotulo: p.nome })),
);

const opcoesStatusDenuncia = computed(() => [
  { valor: '', rotulo: t.comum.todos },
  ...Object.values(StatusDenuncia).map((s) => ({ valor: s, rotulo: t.canalDenuncias.status[s] })),
]);

async function carregarTudo(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [resUsuarios, resPerfis, resComp, resForms, resDenuncias] = await Promise.all([
      listarUsuarios({ pagina: 1, por_pagina: 100 }),
      listarPerfisAcesso(),
      listarCompartilhamentos(),
      listarFormulariosExtranet(),
      listarDenunciasGestao({
        pagina: 1,
        por_pagina: 50,
        ...(filtroStatusDenuncia.value ? { status: filtroStatusDenuncia.value } : {}),
      }),
    ]);
    usuariosExternos.value = resUsuarios.itens.filter((u) => u.externo);
    perfis.value = resPerfis;
    if (!convitePerfilId.value && resPerfis[0]) {
      const ext = resPerfis.find((p) => p.codigo === 'EXTERNO') ?? resPerfis[0];
      convitePerfilId.value = String(ext.id);
    }
    compartilhamentos.value = resComp;
    formularios.value = resForms;
    denuncias.value = resDenuncias.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function enviarConvite(): Promise<void> {
  if (!conviteNome.value.trim() || !conviteEmail.value.trim() || !convitePerfilId.value) return;
  salvandoConvite.value = true;
  try {
    await convidarUsuarioExterno({
      nome: conviteNome.value.trim(),
      email: conviteEmail.value.trim(),
      perfil_id: Number(convitePerfilId.value),
      validade_dias: conviteValidadeDias.value ?? 7,
    });
    modalConvite.value = false;
    conviteNome.value = '';
    conviteEmail.value = '';
    toast.sucesso(t.adminExtranet.conviteModal.enviado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvandoConvite.value = false;
  }
}

async function alternarSituacaoUsuario(u: UsuarioDto): Promise<void> {
  try {
    if (u.situacao === 'ATIVO') await inativarUsuario(u.id);
    else await reativarUsuario(u.id);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function aoSelecionarArquivo(evento: Event): void {
  const input = evento.target as HTMLInputElement;
  compArquivo.value = input.files?.[0] ?? null;
}

async function salvarCompartilhamento(): Promise<void> {
  if (!compTitulo.value.trim() || !compArquivo.value) return;
  salvandoComp.value = true;
  try {
    const anexo = await enviarAnexo(compArquivo.value);
    await criarCompartilhamento({
      anexo_id: anexo.id,
      titulo: compTitulo.value.trim(),
      perfil_id: compPerfilId.value ? Number(compPerfilId.value) : null,
      max_downloads: compMaxDownloads.value ?? null,
    });
    modalCompartilhamento.value = false;
    compTitulo.value = '';
    compArquivo.value = null;
    compMaxDownloads.value = null;
    toast.sucesso(t.adminExtranet.compartilhamentoModal.criado);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvandoComp.value = false;
  }
}

function adicionarCampoFormulario(): void {
  formCampos.value.push({
    chave: `campo_${formCampos.value.length + 1}`,
    rotulo: `Campo ${formCampos.value.length + 1}`,
    tipo: 'TEXTO',
    obrigatorio: false,
  });
}

async function salvarFormulario(): Promise<void> {
  if (!formTitulo.value.trim() || !formSlug.value.trim()) return;
  salvandoForm.value = true;
  try {
    await criarFormularioExtranet({
      titulo: formTitulo.value.trim(),
      slug: formSlug.value.trim(),
      descricao: formDescricao.value.trim() || null,
      campos: formCampos.value,
      ativo: true,
    });
    modalFormulario.value = false;
    formTitulo.value = '';
    formSlug.value = '';
    formDescricao.value = '';
    toast.sucesso(t.adminExtranet.formularioModal.criado);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvandoForm.value = false;
  }
}

function abrirTriagem(d: DenunciaGestaoDto): void {
  denunciaEmTriagem.value = d;
  triagemStatus.value = d.status;
  triagemResposta.value = d.resposta_publica ?? '';
}

async function salvarTriagem(): Promise<void> {
  if (!denunciaEmTriagem.value) return;
  salvandoTriagem.value = true;
  try {
    await atualizarDenunciaGestao(denunciaEmTriagem.value.id, {
      status: triagemStatus.value,
      resposta_publica: triagemResposta.value.trim() || null,
    });
    denunciaEmTriagem.value = null;
    toast.sucesso(t.adminExtranet.denunciaModal.atualizada);
    await carregarTudo();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvandoTriagem.value = false;
  }
}

async function copiarLinkFormulario(formSlugValor: string): Promise<void> {
  const s = empresa.codigo ?? 'empresa';
  const url = `${window.location.origin}/formularios-publicos/${s}/${formSlugValor}`;
  await navigator.clipboard?.writeText(url);
  toast.sucesso(t.adminExtranet.linkCopiado);
}

onMounted(() => {
  void carregarTudo();
});
</script>

<template>
  <LayoutModulo :titulo="t.adminExtranet.titulo" :subtitulo="t.adminExtranet.subtitulo" :migalhas="migalhas">
    <template #menu>
      <div class="space-y-2">
        <BotaoBase class="w-full" :icone="MailPlus" @click="modalConvite = true">
          {{ t.adminExtranet.convidarUsuario }}
        </BotaoBase>
        <BotaoBase class="w-full" variante="secundario" :icone="Plus" @click="modalCompartilhamento = true">
          {{ t.adminExtranet.novoCompartilhamento }}
        </BotaoBase>
        <BotaoBase class="w-full" variante="fantasma" :icone="ClipboardList" @click="modalFormulario = true">
          {{ t.adminExtranet.novoFormulario }}
        </BotaoBase>
      </div>
    </template>

    <div class="space-y-5">
      <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.adminExtranet.titulo" />

      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarTudo" />

      <section v-else-if="aba === 'usuarios'" class="space-y-3">
        <EstadoVazio v-if="usuariosExternos.length === 0" :icone="Users" :titulo="t.adminExtranet.semUsuarios" />
        <div v-else class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          <div v-for="u in usuariosExternos" :key="u.id" class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div class="min-w-0">
              <p class="font-medium text-texto">{{ u.nome }}</p>
              <p class="text-xs text-texto-secundario">{{ u.email }}</p>
            </div>
            <div class="flex items-center gap-3">
              <EtiquetaStatus
                :texto="u.situacao"
                :tom="u.situacao === 'ATIVO' ? 'sucesso' : 'neutro'"
              />
              <BotaoBase variante="fantasma" tamanho="sm" @click="alternarSituacaoUsuario(u)">
                {{ u.situacao === 'ATIVO' ? t.admin.usuarios.inativar : t.admin.usuarios.reativar }}
              </BotaoBase>
            </div>
          </div>
        </div>
      </section>

      <section v-else-if="aba === 'compartilhamentos'" class="space-y-3">
        <EstadoVazio
          v-if="compartilhamentos.length === 0"
          :icone="FileText"
          :titulo="t.adminExtranet.semCompartilhamentos"
        />
        <div v-else class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          <div v-for="c in compartilhamentos" :key="c.id" class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p class="font-medium text-texto">{{ c.titulo }}</p>
              <p class="numeros text-xs text-texto-secundario">
                {{ t.extranet.downloadsContagem(c.downloads, c.max_downloads) }}
                <span v-if="c.expira_em"> · {{ t.extranet.expiraEm(formatarData(c.expira_em)) }}</span>
              </p>
            </div>
            <EtiquetaStatus
              :texto="c.ativo ? t.extranet.disponivel : t.extranet.limiteAtingido"
              :tom="c.ativo ? 'sucesso' : 'perigo'"
            />
          </div>
        </div>
      </section>

      <section v-else-if="aba === 'formularios'" class="space-y-3">
        <EstadoVazio
          v-if="formularios.length === 0"
          :icone="ClipboardList"
          :titulo="t.adminExtranet.semFormularios"
        />
        <div v-else class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          <div v-for="f in formularios" :key="f.id" class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p class="font-medium text-texto">{{ f.titulo }}</p>
              <p class="text-xs text-texto-secundario">/{{ f.slug }}</p>
            </div>
            <BotaoBase variante="secundario" tamanho="sm" :icone="Copy" @click="copiarLinkFormulario(f.slug)">
              {{ t.adminExtranet.copiarLink }}
            </BotaoBase>
          </div>
        </div>
      </section>

      <section v-else class="space-y-4">
        <div class="max-w-xs">
          <CampoSelecao
            v-model="filtroStatusDenuncia"
            :rotulo="t.comum.status"
            :opcoes="opcoesStatusDenuncia"
            @update:model-value="carregarTudo"
          />
        </div>
        <EstadoVazio v-if="denuncias.length === 0" :icone="ShieldAlert" :titulo="t.adminExtranet.semDenuncias" />
        <div v-else class="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          <div v-for="d in denuncias" :key="d.id" class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="numeros text-sm font-semibold text-texto">{{ d.protocolo }}</span>
                <EtiquetaStatus :texto="t.canalDenuncias.status[d.status]" :tom="TOM_STATUS_DENUNCIA[d.status]" />
              </div>
              <p class="text-xs text-texto-secundario">{{ d.categoria }} · {{ formatarData(d.criado_em) }}</p>
              <p class="line-clamp-2 text-sm text-texto">{{ d.descricao }}</p>
            </div>
            <BotaoBase variante="secundario" tamanho="sm" @click="abrirTriagem(d)">
              {{ t.comum.detalhes }}
            </BotaoBase>
          </div>
        </div>
      </section>
    </div>

    <ModalBase :aberto="modalConvite" :titulo="t.adminExtranet.conviteModal.titulo" @fechar="modalConvite = false">
      <form class="space-y-4" @submit.prevent="enviarConvite">
        <CampoTexto v-model="conviteNome" :rotulo="t.adminExtranet.conviteModal.nome" obrigatorio />
        <CampoTexto v-model="conviteEmail" tipo="email" :rotulo="t.adminExtranet.conviteModal.email" obrigatorio />
        <CampoSelecao v-model="convitePerfilId" :rotulo="t.adminExtranet.conviteModal.perfil" :opcoes="opcoesPerfil" obrigatorio />
        <CampoNumero v-model="conviteValidadeDias" :rotulo="t.adminExtranet.conviteModal.validadeDias" :min="1" :max="90" />
        <div class="flex justify-end gap-2 pt-2">
          <BotaoBase variante="fantasma" @click="modalConvite = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvandoConvite">{{ t.comum.enviar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalCompartilhamento" :titulo="t.adminExtranet.compartilhamentoModal.titulo" @fechar="modalCompartilhamento = false">
      <form class="space-y-4" @submit.prevent="salvarCompartilhamento">
        <CampoTexto v-model="compTitulo" :rotulo="t.adminExtranet.compartilhamentoModal.tituloCampo" obrigatorio />
        <div class="space-y-1">
          <label class="block text-sm font-medium text-texto">{{ t.adminExtranet.compartilhamentoModal.arquivo }}</label>
          <input type="file" class="block w-full text-sm text-texto-secundario" @change="aoSelecionarArquivo" />
        </div>
        <CampoSelecao
          v-model="compPerfilId"
          :rotulo="t.adminExtranet.compartilhamentoModal.perfil"
          :opcoes="[{ valor: '', rotulo: t.adminExtranet.compartilhamentoModal.todosPerfis }, ...opcoesPerfil]"
        />
        <CampoNumero v-model="compMaxDownloads" :rotulo="t.adminExtranet.compartilhamentoModal.maxDownloads" :min="1" />
        <div class="flex justify-end gap-2 pt-2">
          <BotaoBase variante="fantasma" @click="modalCompartilhamento = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvandoComp">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalFormulario" :titulo="t.adminExtranet.formularioModal.titulo" @fechar="modalFormulario = false">
      <form class="space-y-4" @submit.prevent="salvarFormulario">
        <CampoTexto v-model="formTitulo" :rotulo="t.adminExtranet.formularioModal.tituloCampo" obrigatorio />
        <CampoTexto v-model="formSlug" :rotulo="t.adminExtranet.formularioModal.slug" obrigatorio />
        <CampoAreaTexto v-model="formDescricao" :rotulo="t.adminExtranet.formularioModal.descricao" :linhas="2" />
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium text-texto">{{ t.adminExtranet.formularioModal.campos }}</span>
            <BotaoBase variante="fantasma" tamanho="sm" @click="adicionarCampoFormulario">
              {{ t.adminExtranet.formularioModal.adicionarCampo }}
            </BotaoBase>
          </div>
          <div v-for="(campo, i) in formCampos" :key="i" class="grid gap-2 rounded-lg border border-borda bg-canvas p-3 sm:grid-cols-2">
            <CampoTexto v-model="campo.rotulo" :rotulo="t.adminExtranet.formularioModal.rotuloCampo" obrigatorio />
            <CampoTexto v-model="campo.chave" :rotulo="t.adminExtranet.formularioModal.chaveCampo" obrigatorio />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <BotaoBase variante="fantasma" @click="modalFormulario = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvandoForm">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase
      :aberto="denunciaEmTriagem !== null"
      :titulo="t.adminExtranet.denunciaModal.titulo"
      @fechar="denunciaEmTriagem = null"
    >
      <form v-if="denunciaEmTriagem" class="space-y-4" @submit.prevent="salvarTriagem">
        <p class="numeros text-sm font-semibold text-texto">{{ denunciaEmTriagem.protocolo }}</p>
        <p class="rounded-lg border border-borda bg-canvas p-3 text-sm text-texto">{{ denunciaEmTriagem.descricao }}</p>
        <CampoSelecao
          v-model="triagemStatus"
          :rotulo="t.adminExtranet.denunciaModal.status"
          :opcoes="Object.values(StatusDenuncia).map((s) => ({ valor: s, rotulo: t.canalDenuncias.status[s] }))"
          obrigatorio
        />
        <CampoAreaTexto
          v-model="triagemResposta"
          :rotulo="t.adminExtranet.denunciaModal.respostaPublica"
          :linhas="4"
        />
        <div class="flex justify-end gap-2 pt-2">
          <BotaoBase variante="fantasma" @click="denunciaEmTriagem = null">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvandoTriagem">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
