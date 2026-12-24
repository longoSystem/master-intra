import type { PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import { listarUsuarios } from '@/servicos/usuarios';

/** Busca de usuários ativos para seletores (superior, destino da transferência). */
export async function buscarUsuariosAtivos(termo: string): Promise<PessoaEncontrada[]> {
  const r = await listarUsuarios({ pagina: 1, busca: termo, situacao: 'ATIVO', por_pagina: 10 });
  return r.itens.map((u) => ({ id: u.id, nome: u.nome, detalhe: u.email }));
}
