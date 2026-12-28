import { ref } from 'vue';
import {
  StatusDenuncia,
  type CompartilhamentoExternoDto,
  type FormularioPublicoDto,
  type NoticiaResumoDto,
} from '@master-intra/contratos';
import type { TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import {
  baixarCompartilhamento,
  listarCompartilhamentos,
  listarNoticiasExternas,
} from '@/servicos/extranet';
import { extrairErro } from '@/servicos/erros';

export const TEMPO_MINIMO_FORM_MS = 1500;

export const TOM_STATUS_DENUNCIA: Readonly<Record<StatusDenuncia, TomStatus>> = {
  [StatusDenuncia.RECEBIDA]: 'info',
  [StatusDenuncia.EM_APURACAO]: 'alerta',
  [StatusDenuncia.CONCLUIDA]: 'sucesso',
  [StatusDenuncia.ARQUIVADA]: 'neutro',
};

/** Dispara download de um Blob no navegador sem expor URL permanente. */
export function dispararDownloadBlob(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Validação local anti-automação (honeypot + tempo mínimo de preenchimento — RF-EXT-07). */
export function validarAntiAutomacaoLocal(honeypot: string, iniciadoEmMs: number, agoraMs = Date.now()): boolean {
  if (honeypot.trim().length > 0) return false;
  return agoraMs - iniciadoEmMs >= TEMPO_MINIMO_FORM_MS;
}

/** Estado e ações do portal do usuário externo (RN-EXT-01). */
export function usePortalExtranet() {
  const noticias = ref<NoticiaResumoDto[]>([]);
  const compartilhamentos = ref<CompartilhamentoExternoDto[]>([]);
  const formularios = ref<FormularioPublicoDto[]>([]);
  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const baixandoId = ref<number | null>(null);

  async function carregar(): Promise<void> {
    carregando.value = true;
    erro.value = null;
    try {
      const [listaNoticias, listaArquivos] = await Promise.all([
        listarNoticiasExternas(),
        listarCompartilhamentos(),
      ]);
      noticias.value = listaNoticias;
      compartilhamentos.value = listaArquivos;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }

  async function baixarArquivo(item: CompartilhamentoExternoDto): Promise<void> {
    baixandoId.value = item.id;
    try {
      const blob = await baixarCompartilhamento(item.id);
      dispararDownloadBlob(blob, `${item.titulo}.bin`);
      item.downloads += 1;
    } finally {
      baixandoId.value = null;
    }
  }

  return {
    noticias,
    compartilhamentos,
    formularios,
    carregando,
    erro,
    baixandoId,
    carregar,
    baixarArquivo,
  };
}
