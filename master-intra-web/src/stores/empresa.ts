import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { LoginConfigResposta } from '@master-intra/contratos';
import { buscarConfiguracaoLogin } from '@/servicos/auth';
import { aplicarTema, TEMA_PADRAO } from '@/utils/tema';
import { empresaDoSubdominio, esquecerCodigo, lembrarCodigo, lerCodigoLembrado } from '@/utils/empresa';
import { configuracao } from '@/utils/configuracao';

/** Empresa (tenant) ativa no dispositivo + tema configurado pelo admin (LAC-03, RNF-USA-06). */
export const useEmpresaStore = defineStore('empresa', () => {
  const codigoSubdominio = empresaDoSubdominio(window.location.hostname);
  const codigo = ref<string | null>(codigoSubdominio ?? lerCodigoLembrado());
  const configuracaoLogin = ref<LoginConfigResposta | null>(null);
  const carregando = ref(false);

  const porSubdominio = computed(() => codigoSubdominio !== null);
  const nomeExibicao = computed(() => configuracaoLogin.value?.empresa.nome_exibicao ?? configuracao.nomeApp);
  const banners = computed(() => [...(configuracaoLogin.value?.banners ?? [])].sort((a, b) => a.ordem - b.ordem));

  /** Carrega identidade visual; lança erro 404 quando o código não existe. */
  async function carregar(novoCodigo: string): Promise<void> {
    carregando.value = true;
    try {
      const config = await buscarConfiguracaoLogin(novoCodigo);
      configuracaoLogin.value = config;
      codigo.value = novoCodigo;
      if (!porSubdominio.value) lembrarCodigo(novoCodigo);
      aplicarTema({ corPrimaria: config.empresa.cor_primaria, corDestaque: config.empresa.cor_destaque });
    } finally {
      carregando.value = false;
    }
  }

  function trocarEmpresa(): void {
    esquecerCodigo();
    codigo.value = null;
    configuracaoLogin.value = null;
    aplicarTema(TEMA_PADRAO);
  }

  return { codigo, configuracaoLogin, carregando, porSubdominio, nomeExibicao, banners, carregar, trocarEmpresa };
});
