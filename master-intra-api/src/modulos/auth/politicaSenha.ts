import { SENHA_TAMANHO_MINIMO } from '@master-intra/contratos';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import { senhaComum } from './senhasComuns.js';

/** Política de senha: mínimo de 12 caracteres (a empresa só pode aumentar), fora da lista de senhas comuns e sem o e-mail. */
export function validarPoliticaSenha(senha: string, contexto: { email: string }, minimoEmpresa = SENHA_TAMANHO_MINIMO, campo = 'nova_senha'): void {
  const minimo = Math.max(SENHA_TAMANHO_MINIMO, minimoEmpresa);
  const problemas: string[] = [];
  if (senha.length < minimo) problemas.push(`A senha deve ter pelo menos ${minimo} caracteres.`);
  if (senhaComum(senha)) problemas.push('Esta senha é muito comum. Escolha outra.');
  const usuarioEmail = contexto.email.split('@')[0]?.toLowerCase() ?? '';
  if (usuarioEmail.length >= 4 && senha.toLowerCase().includes(usuarioEmail)) {
    problemas.push('A senha não pode conter o seu e-mail.');
  }
  if (/^(.)\1+$/.test(senha)) problemas.push('A senha não pode repetir um único caractere.');
  if (problemas.length > 0) throw new ErroValidacao('A senha não atende à política de segurança.', { [campo]: problemas });
}
