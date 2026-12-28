import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  ModuloCodigo,
  PerfilAcessoCodigo,
  type AcaoPermissao,
  type EuResposta,
  type LoginEntrada,
  type TokenAcesso,
} from '@master-intra/contratos';
import * as api from '@/servicos/auth';
import { renovarToken } from '@/servicos/clienteHttp';
import { definirToken, limparToken } from '@/servicos/sessaoToken';

export type ResultadoLogin = 'AUTENTICADO' | 'MFA_REQUERIDO';

/** Sessão do usuário: access token só em memória; refresh via cookie HttpOnly (RNF-SEG-06). */
export const useAuthStore = defineStore('auth', () => {
  const autenticado = ref(false);
  const expiraEm = ref<string | null>(null);
  const exigeTrocaSenha = ref(false);
  const termosPendentes = ref(false);
  const eu = ref<EuResposta | null>(null);
  const desafioMfa = ref<string | null>(null);
  const restaurado = ref(false);
  /** RN-INI-01: a janela de pendentes abre uma vez por entrada. */
  const janelaPendentesExibida = ref(false);

  const usuario = computed(() => eu.value?.usuario ?? null);
  const permissoes = computed(() => eu.value?.permissoes ?? []);
  /** RN-EXT-01: usuário com perfil EXTERNO acessa somente o portal da extranet. */
  const ehExterno = computed(() => (eu.value?.perfis ?? []).some((p) => p.codigo === PerfilAcessoCodigo.EXTERNO));
  /** RNF-SEG-06: administradores expiram com 30 min sem uso. */
  const ehAdministrador = computed(
    () =>
      (eu.value?.perfis ?? []).some((p) => p.modulo === ModuloCodigo.ADM) ||
      permissoes.value.some((p) => p.modulo === ModuloCodigo.ADM),
  );

  function aplicarToken(token: TokenAcesso): void {
    definirToken(token.access_token, token.expira_em);
    autenticado.value = true;
    expiraEm.value = token.expira_em;
    exigeTrocaSenha.value = token.exige_troca_senha;
    termosPendentes.value = token.termos_pendentes;
  }

  async function carregarEu(): Promise<void> {
    eu.value = await api.buscarEu();
    if (eu.value.usuario.exige_troca_senha) exigeTrocaSenha.value = true;
  }

  async function entrar(entrada: LoginEntrada): Promise<ResultadoLogin> {
    const resposta = await api.entrar(entrada);
    if (resposta.etapa === 'MFA_REQUERIDO') {
      desafioMfa.value = resposta.desafio_mfa;
      return 'MFA_REQUERIDO';
    }
    aplicarToken(resposta);
    janelaPendentesExibida.value = false;
    await carregarEu();
    return 'AUTENTICADO';
  }

  async function confirmarMfa(codigo: string): Promise<void> {
    if (!desafioMfa.value) throw new Error('Desafio MFA ausente');
    const token = await api.confirmarMfa({ desafio_mfa: desafioMfa.value, codigo });
    desafioMfa.value = null;
    aplicarToken(token);
    janelaPendentesExibida.value = false;
    await carregarEu();
  }

  function cancelarMfa(): void {
    desafioMfa.value = null;
  }

  /** Recupera a sessão após recarregar a página usando o cookie de refresh. */
  async function restaurar(): Promise<void> {
    if (restaurado.value) return;
    try {
      aplicarToken(await renovarToken());
      await carregarEu();
    } catch {
      limparSessao();
    } finally {
      restaurado.value = true;
    }
  }

  function limparSessao(): void {
    limparToken();
    autenticado.value = false;
    expiraEm.value = null;
    eu.value = null;
    exigeTrocaSenha.value = false;
    termosPendentes.value = false;
    desafioMfa.value = null;
  }

  async function sair(): Promise<void> {
    try {
      await api.sair();
    } catch {
      // Mesmo sem resposta da API a sessão local é encerrada.
    } finally {
      limparSessao();
    }
  }

  function marcarSenhaTrocada(): void {
    exigeTrocaSenha.value = false;
    if (eu.value) eu.value = { ...eu.value, usuario: { ...eu.value.usuario, exige_troca_senha: false } };
  }

  function marcarTermosAceitos(): void {
    termosPendentes.value = false;
  }

  /** Botões e menus aparecem conforme as permissões de GET /auth/eu; GERENCIAR e ADMIN_MODULO cobrem o módulo todo, como na API. */
  function pode(modulo: ModuloCodigo, acao?: AcaoPermissao): boolean {
    if (ehExterno.value && modulo !== ModuloCodigo.EXT) return false;
    const administraModulo = (eu.value?.perfis ?? []).some((p) => p.codigo === 'ADMIN_MODULO' && p.modulo === modulo);
    return administraModulo || permissoes.value.some((p) => p.modulo === modulo && (acao === undefined || p.acao === acao || p.acao === 'GERENCIAR'));
  }

  return {
    autenticado,
    expiraEm,
    exigeTrocaSenha,
    termosPendentes,
    eu,
    usuario,
    permissoes,
    ehExterno,
    ehAdministrador,
    desafioMfa,
    restaurado,
    janelaPendentesExibida,
    aplicarToken,
    carregarEu,
    entrar,
    confirmarMfa,
    cancelarMfa,
    restaurar,
    limparSessao,
    sair,
    marcarSenhaTrocada,
    marcarTermosAceitos,
    pode,
  };
});
