import {
  LocalCurso,
  Visibilidade,
  VisibilidadeCurso,
  type CursoDetalheDto,
  type RegraVisibilidade,
} from '@master-intra/contratos';

export interface DuracaoHms {
  readonly horas: number;
  readonly minutos: number;
  readonly segundos: number;
}

export function segundosParaHms(total: number | null | undefined): DuracaoHms {
  if (!total || total <= 0) return { horas: 0, minutos: 0, segundos: 0 };
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return { horas: h, minutos: m, segundos: s };
}

export function hmsParaSegundos(hms: DuracaoHms): number | null {
  const total = Math.max(0, Math.floor(hms.horas)) * 3600 + Math.max(0, Math.floor(hms.minutos)) * 60 + Math.max(0, Math.floor(hms.segundos));
  return total > 0 ? total : null;
}

export function formatarCargaHoraria(total: number | null | undefined): string {
  if (!total || total <= 0) return 'Não informada';
  const { horas, minutos, segundos } = segundosParaHms(total);
  const partes: string[] = [];
  if (horas > 0) partes.push(`${horas}h`);
  if (minutos > 0) partes.push(`${minutos}min`);
  if (segundos > 0 && horas === 0) partes.push(`${segundos}s`);
  return partes.join(' ') || '0min';
}

/** RN-CAP-01: certificado só fica disponível após 100% do conteúdo e aprovação na avaliação. */
export function certificadoDisponivel(curso: Pick<CursoDetalheDto, 'certificado_habilitado' | 'certificado_id' | 'matricula' | 'avaliacao'>): boolean {
  if (!curso.certificado_habilitado || !curso.certificado_id) return false;
  if (!curso.matricula || curso.matricula.progresso < 100) return false;
  if (curso.avaliacao && !curso.avaliacao.aprovado) return false;
  return true;
}

export interface DadosValidacaoCursoRapido {
  readonly nome: string;
  readonly areaId: number | null;
  readonly inicioEm: string | null;
  readonly cargaHorariaSegundos: number | null;
  readonly local: LocalCurso;
  readonly link: string;
  readonly visibilidade: VisibilidadeCurso;
  readonly regra: RegraVisibilidade;
  readonly convidadosIds: readonly number[];
  readonly certificadoHabilitado: boolean;
  readonly certificadoSegundaPagina: boolean;
  readonly certificadoDescricao: string;
}

export function validarCursoRapido(dados: DadosValidacaoCursoRapido): string | null {
  if (dados.nome.trim().length < 3) return 'Informe o nome do curso com pelo menos 3 caracteres.';
  if (!dados.areaId) return 'Selecione a área de conhecimento.';
  if (!dados.inicioEm) return 'Informe a data e hora de início.';
  if (dados.local === LocalCurso.ONLINE) {
    try {
      const url = new URL(dados.link.trim());
      if (url.protocol !== 'https:') return 'O link do curso online deve usar HTTPS.';
    } catch {
      return 'Informe um link HTTPS válido para o curso online.';
    }
  }
  if (dados.certificadoHabilitado && (!dados.cargaHorariaSegundos || dados.cargaHorariaSegundos <= 0)) {
    return 'Informe a carga horária para emitir certificado.';
  }
  if (dados.certificadoSegundaPagina && dados.certificadoDescricao.trim().length === 0) {
    return 'Descreva o conteúdo da segunda página do certificado.';
  }
  if (
    dados.visibilidade === VisibilidadeCurso.PRIVADA &&
    (dados.regra.visibilidade !== Visibilidade.PRIVADO || dados.regra.criterios.length === 0)
  ) {
    return 'Defina ao menos um critério de público para curso privado.';
  }
  if (dados.visibilidade === VisibilidadeCurso.CONVIDADOS && dados.convidadosIds.length === 0) {
    return 'Selecione ao menos um convidado para o curso.';
  }
  return null;
}
