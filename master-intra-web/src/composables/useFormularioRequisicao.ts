import {
  OperadorCondicao,
  TipoCampoFormulario,
  type CampoFormularioDto,
  type Condicao,
  type RespostasFormulario,
  type ValorResposta,
} from '@master-intra/contratos';

/** Avalia se uma condição de exibição ou regra de desvio é atendida pelas respostas atuais. */
export function condicaoAtendida(condicao: Condicao | null | undefined, respostas: RespostasFormulario): boolean {
  if (!condicao) return true;
  const atual = respostas[condicao.campo];
  if (atual === undefined || atual === null) return false;
  const esperado = condicao.valor;

  switch (condicao.operador) {
    case OperadorCondicao.IGUAL:
      return Array.isArray(atual) ? atual.map(String).includes(String(esperado)) : String(atual) === String(esperado);
    case OperadorCondicao.DIFERENTE:
      return Array.isArray(atual) ? !atual.map(String).includes(String(esperado)) : String(atual) !== String(esperado);
    case OperadorCondicao.MAIOR:
      return typeof atual === 'number' && typeof esperado === 'number'
        ? atual > esperado
        : Number(atual) > Number(esperado);
    case OperadorCondicao.MAIOR_IGUAL:
      return typeof atual === 'number' && typeof esperado === 'number'
        ? atual >= esperado
        : Number(atual) >= Number(esperado);
    case OperadorCondicao.MENOR:
      return typeof atual === 'number' && typeof esperado === 'number'
        ? atual < esperado
        : Number(atual) < Number(esperado);
    case OperadorCondicao.MENOR_IGUAL:
      return typeof atual === 'number' && typeof esperado === 'number'
        ? atual <= esperado
        : Number(atual) <= Number(esperado);
    case OperadorCondicao.CONTEM:
      if (Array.isArray(atual)) return atual.map(String).includes(String(esperado));
      return String(atual).toLowerCase().includes(String(esperado).toLowerCase());
  }
}

export function camposVisiveisFormulario(
  campos: readonly CampoFormularioDto[],
  respostas: RespostasFormulario,
): CampoFormularioDto[] {
  return campos.filter((campo) => condicaoAtendida(campo.condicao_exibicao, respostas));
}

export function respostaPreenchida(valor: ValorResposta | null | undefined): boolean {
  if (valor === null || valor === undefined) return false;
  if (typeof valor === 'string') return valor.trim().length > 0;
  if (typeof valor === 'number') return Number.isFinite(valor);
  return valor.length > 0;
}

/** Valida apenas os campos atualmente visíveis conforme `condicao_exibicao` (RF-REQ-16). */
export function validarRespostasDinamicas(
  campos: readonly CampoFormularioDto[],
  respostas: RespostasFormulario,
  mensagemObrigatorio: string,
): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const campo of camposVisiveisFormulario(campos, respostas)) {
    if (!campo.obrigatorio) continue;
    if (!respostaPreenchida(respostas[campo.chave])) {
      erros[campo.chave] = mensagemObrigatorio;
    }
  }
  return erros;
}

/** Remove respostas de campos ocultos e normaliza valores vazios antes de enviar à API. */
export function limparRespostasParaEnvio(
  campos: readonly CampoFormularioDto[],
  respostas: RespostasFormulario,
): RespostasFormulario {
  const visiveis = new Set(camposVisiveisFormulario(campos, respostas).map((c) => c.chave));
  const saida: RespostasFormulario = {};
  for (const campo of campos) {
    if (!visiveis.has(campo.chave)) continue;
    const valor = respostas[campo.chave];
    if (!respostaPreenchida(valor)) {
      saida[campo.chave] = null;
      continue;
    }
    if (campo.tipo === TipoCampoFormulario.TEXTO || campo.tipo === TipoCampoFormulario.TEXTO_LONGO) {
      saida[campo.chave] = typeof valor === 'string' ? valor.trim() : valor ?? null;
    } else {
      saida[campo.chave] = valor ?? null;
    }
  }
  return saida;
}

/** Máscara visual exclusivamente para exibição em tela (BRL). */
export function formatarMoedaBrl(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
}

/** Converte entrada mascarada (ex.: "1.234,56" ou "1234.56") em número limpo para a API. */
export function converterMoedaParaNumero(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.-]/g, '').trim();
  if (!limpo) return null;
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : null;
}
