import type { ContatoExternoDto, MotivoDuplicidade, SalvarContatoExternoEntrada, TipoContatoExterno } from '@master-intra/contratos';
import { ptBR } from '@/i18n/pt-BR';
import { mascarar, somenteDigitos } from '@/utils/formatacao';

export const LETRAS: readonly string[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Formulário da agenda externa: valores crus (telefones só dígitos, sem máscara). */
export interface FormularioContato {
  tipo: TipoContatoExterno | null;
  nome: string;
  organizacao: string;
  cargo: string;
  email: string;
  telefone: string;
  celular: string;
  ramal: string;
  endereco: string;
  cidade: string;
  estado: string;
  observacoes: string;
  etiquetas: string;
  aniversarioDia: string;
  aniversarioMes: number | null;
  redeSocial: string;
  redeEndereco: string;
  /** Redes além da primeira: a tela edita uma, mas não pode apagar as demais ao salvar. */
  redesExtras: { rede: string; endereco: string }[];
  notas: string;
  finalidade: string;
}

export type CampoContato = 'tipo' | 'nome' | 'meio' | 'email' | 'telefone' | 'celular' | 'estado' | 'finalidade' | 'dia';
export type ErrosContato = Partial<Record<CampoContato, string>>;

export function formularioVazio(): FormularioContato {
  return {
    tipo: null, nome: '', organizacao: '', cargo: '', email: '', telefone: '', celular: '', ramal: '',
    endereco: '', cidade: '', estado: '', observacoes: '', etiquetas: '', aniversarioDia: '', aniversarioMes: null,
    redeSocial: '', redeEndereco: '', redesExtras: [], notas: '', finalidade: '',
  };
}

export function formularioDe(c: ContatoExternoDto): FormularioContato {
  const rede = c.dados_complementares?.redes_sociais?.[0];
  return {
    tipo: c.tipo, nome: c.nome, organizacao: c.organizacao ?? '', cargo: c.cargo ?? '', email: c.email ?? '',
    telefone: c.telefone ?? '', celular: c.celular ?? '', ramal: c.ramal ?? '', endereco: c.endereco ?? '',
    cidade: c.cidade ?? '', estado: c.estado ?? '', observacoes: c.observacoes ?? '', etiquetas: c.etiquetas.join(', '),
    aniversarioDia: c.dados_complementares?.aniversario ? String(c.dados_complementares.aniversario.dia) : '',
    aniversarioMes: c.dados_complementares?.aniversario?.mes ?? null,
    redeSocial: rede?.rede ?? '', redeEndereco: rede?.endereco ?? '', redesExtras: c.dados_complementares?.redes_sociais?.slice(1) ?? [], notas: c.dados_complementares?.notas ?? '',
    finalidade: c.finalidade_complementares ?? '',
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function temComplementares(f: FormularioContato): boolean {
  return Boolean(f.aniversarioDia.trim() || f.aniversarioMes !== null || f.redeEndereco.trim() || f.redesExtras.length || f.notas.trim());
}

/** Validação por etapa (0 identificação, 1 meios, 2 endereço, 3 complementares). */
export function validarEtapa(f: FormularioContato, etapa: number): ErrosContato {
  const e = ptBR.contatos.formulario.erros;
  const erros: ErrosContato = {};
  if (etapa === 0) {
    if (!f.tipo) erros.tipo = e.tipo;
    if (f.nome.trim().length < 2) erros.nome = e.nome;
  }
  if (etapa === 1) {
    const tel = somenteDigitos(f.telefone);
    const cel = somenteDigitos(f.celular);
    if (!f.email.trim() && !tel && !cel) erros.meio = e.meio;
    if (f.email.trim() && !EMAIL.test(f.email.trim())) erros.email = e.email;
    if (tel && (tel.length < 10 || tel.length > 13)) erros.telefone = e.telefone;
    if (cel && (cel.length < 10 || cel.length > 13)) erros.celular = e.telefone;
  }
  if (etapa === 2 && f.estado.trim() && !/^[A-Za-z]{2}$/.test(f.estado.trim())) erros.estado = e.estado;
  if (etapa === 3) {
    const dia = Number(f.aniversarioDia);
    const temDia = f.aniversarioDia.trim().length > 0;
    if (temDia && (!Number.isInteger(dia) || dia < 1 || dia > 31)) erros.dia = e.dia;
    else if (temDia !== (f.aniversarioMes !== null)) erros.dia = e.diaEMes;
    if (temComplementares(f) && f.finalidade.trim().length < 5) erros.finalidade = e.finalidade;
  }
  return erros;
}

export function validarTudo(f: FormularioContato): ErrosContato {
  return { ...validarEtapa(f, 0), ...validarEtapa(f, 1), ...validarEtapa(f, 2), ...validarEtapa(f, 3) };
}

const ou = (v: string): string | null => (v.trim() ? v.trim() : null);

/** DTO limpo para a API: sem máscaras, campos vazios como null. */
export function paraEntrada(f: FormularioContato): SalvarContatoExternoEntrada {
  const dia = Number(f.aniversarioDia);
  const complementares: NonNullable<SalvarContatoExternoEntrada['dados_complementares']> = {};
  if (f.aniversarioDia.trim() && f.aniversarioMes !== null) complementares.aniversario = { dia, mes: f.aniversarioMes };
  const redes = [...(f.redeEndereco.trim() ? [{ rede: f.redeSocial.trim() || 'Outra', endereco: f.redeEndereco.trim() }] : []), ...f.redesExtras];
  if (redes.length) complementares.redes_sociais = redes;
  if (f.notas.trim()) complementares.notas = f.notas.trim();
  const possui = Object.keys(complementares).length > 0;
  return {
    tipo: f.tipo ?? 'OUTROS',
    nome: f.nome.trim(),
    organizacao: ou(f.organizacao),
    cargo: ou(f.cargo),
    email: ou(f.email)?.toLowerCase() ?? null,
    telefone: ou(somenteDigitos(f.telefone)),
    celular: ou(somenteDigitos(f.celular)),
    ramal: ou(somenteDigitos(f.ramal)),
    endereco: ou(f.endereco),
    cidade: ou(f.cidade),
    estado: ou(f.estado)?.toUpperCase() ?? null,
    observacoes: ou(f.observacoes),
    etiquetas: f.etiquetas.split(',').map((x) => x.trim()).filter((x) => x.length > 0),
    dados_complementares: possui ? complementares : null,
    finalidade_complementares: possui ? ou(f.finalidade) : null,
  };
}

export interface DuplicadoEncontrado {
  readonly contatoId: number;
  readonly nome: string;
  readonly motivo: MotivoDuplicidade;
}

/** RN-CTT-02: compara e-mail e telefones normalizados com os candidatos retornados pela busca. */
export function detectarDuplicados(
  entrada: Pick<SalvarContatoExternoEntrada, 'email' | 'telefone' | 'celular'>,
  candidatos: readonly ContatoExternoDto[],
  ignorarId: number | null,
): DuplicadoEncontrado[] {
  const email = entrada.email?.trim().toLowerCase() ?? '';
  const telefones = [entrada.telefone, entrada.celular].filter((t): t is string => Boolean(t));
  const resultado: DuplicadoEncontrado[] = [];
  for (const c of candidatos) {
    if (c.id === ignorarId) continue;
    if (email && c.email?.toLowerCase() === email) resultado.push({ contatoId: c.id, nome: c.nome, motivo: 'EMAIL' });
    else if (telefones.some((t) => t === c.telefone || t === c.celular)) resultado.push({ contatoId: c.id, nome: c.nome, motivo: 'TELEFONE' });
  }
  return resultado;
}

/** Máscara só de exibição: até 11 dígitos usa o padrão nacional; acima disso mostra com DDI. */
export function formatarTelefone(digitos: string | null | undefined): string {
  if (!digitos) return '';
  return digitos.length <= 11 ? mascarar(digitos, 'TELEFONE') : `+${digitos}`;
}
