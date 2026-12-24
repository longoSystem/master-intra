import { computed, type Ref } from 'vue';
import { SENHA_TAMANHO_MINIMO } from '@master-intra/contratos';

export interface RegraSenha {
  readonly chave: 'tamanho' | 'letras' | 'numero' | 'simbolo';
  readonly atendida: boolean;
  /** Só o tamanho é obrigatório (RN-AUT-04); as demais aumentam a força. */
  readonly obrigatoria: boolean;
}

export interface AvaliacaoSenha {
  readonly regras: readonly RegraSenha[];
  /** 0 (muito fraca) a 4 (forte). */
  readonly nivel: 0 | 1 | 2 | 3 | 4;
  readonly valida: boolean;
}

/** Avaliação pura usada pelo medidor de política (≥ 12 caracteres). */
export function avaliarSenha(senha: string): AvaliacaoSenha {
  const regras: RegraSenha[] = [
    { chave: 'tamanho', atendida: senha.length >= SENHA_TAMANHO_MINIMO, obrigatoria: true },
    { chave: 'letras', atendida: /[a-z]/.test(senha) && /[A-Z]/.test(senha), obrigatoria: false },
    { chave: 'numero', atendida: /\d/.test(senha), obrigatoria: false },
    { chave: 'simbolo', atendida: /[^A-Za-z0-9]/.test(senha), obrigatoria: false },
  ];
  const valida = regras.every((r) => !r.obrigatoria || r.atendida) && senha.length <= 128;
  const pontos = regras.filter((r) => r.atendida).length + (senha.length >= 16 ? 1 : 0);
  const nivel = (senha.length === 0 ? 0 : valida ? Math.min(Math.max(pontos - 1, 1), 4) : Math.min(pontos, 1)) as AvaliacaoSenha['nivel'];
  return { regras, nivel, valida };
}

export function usePoliticaSenha(senha: Ref<string>) {
  const avaliacao = computed(() => avaliarSenha(senha.value));
  return { avaliacao, tamanhoMinimo: SENHA_TAMANHO_MINIMO };
}
