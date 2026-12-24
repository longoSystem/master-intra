import { z } from 'zod';
import {
  perfilAcessoSchema,
  permissaoCatalogoSchema,
  respostaPaginadaSchema,
  usuarioPerfilSchema,
  type AtualizarPerfilEntrada,
  type CriarPerfilEntrada,
  type ModuloCodigo,
  type PerfilAcessoDto,
  type PermissaoCatalogoDto,
  type UsuarioPerfilDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

/** RF-ADM-03: perfis de acesso e matriz de permissões. */
export async function listarPermissoes(): Promise<PermissaoCatalogoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/acessos/permissoes');
  return z.array(permissaoCatalogoSchema).parse(data);
}

export async function listarPerfisAcesso(): Promise<PerfilAcessoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/acessos/perfis', { params: { pagina: 1, por_pagina: 100 } });
  return respostaPaginadaSchema(perfilAcessoSchema).parse(data).itens;
}

export async function criarPerfilAcesso(entrada: CriarPerfilEntrada): Promise<PerfilAcessoDto> {
  const { data } = await clienteHttp.post<unknown>('/acessos/perfis', entrada);
  return perfilAcessoSchema.parse(data);
}

export async function atualizarPerfilAcesso(id: number, entrada: AtualizarPerfilEntrada): Promise<PerfilAcessoDto> {
  const { data } = await clienteHttp.patch<unknown>(`/acessos/perfis/${id}`, entrada);
  return perfilAcessoSchema.parse(data);
}

export async function alternarPerfilAcesso(id: number, ativar: boolean): Promise<PerfilAcessoDto> {
  const { data } = await clienteHttp.post<unknown>(`/acessos/perfis/${id}/${ativar ? 'reativar' : 'inativar'}`);
  return perfilAcessoSchema.parse(data);
}

export async function listarPerfisDoUsuario(usuarioId: number): Promise<UsuarioPerfilDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/acessos/usuarios/${usuarioId}/perfis`);
  return z.array(usuarioPerfilSchema).parse(data);
}

export async function atribuirPerfil(usuarioId: number, perfilId: number, modulo: ModuloCodigo | null): Promise<UsuarioPerfilDto> {
  const corpo: { perfil_id: number; modulo?: ModuloCodigo } = { perfil_id: perfilId };
  if (modulo) corpo.modulo = modulo;
  const { data } = await clienteHttp.post<unknown>(`/acessos/usuarios/${usuarioId}/perfis`, corpo);
  return usuarioPerfilSchema.parse(data);
}

export async function removerPerfilDoUsuario(usuarioId: number, vinculoId: number): Promise<void> {
  await clienteHttp.delete(`/acessos/usuarios/${usuarioId}/perfis/${vinculoId}`);
}
