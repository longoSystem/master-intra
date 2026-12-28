import { computed, ref } from 'vue';
import {
  StatusEmprestimo,
  type AvaliarObraEntrada,
  type EmprestimoDto,
  type ExemplarDto,
  type ListarObrasQuery,
  type ObraAvaliacaoDto,
  type ObraDto,
  type RegrasBibliotecaDto,
  type ReservaObraDto,
  type SalvarObraEntrada,
} from '@master-intra/contratos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import * as api from '@/servicos/biblioteca';

/** Composable da Biblioteca (RF-BIB-01..07, RN-BIB-01/02). */
export function useBiblioteca() {
  const obras = ref<ObraDto[]>([]);
  const obraAtual = ref<ObraDto | null>(null);
  const exemplares = ref<ExemplarDto[]>([]);
  const avaliacoes = ref<ObraAvaliacaoDto[]>([]);
  const emprestimos = ref<EmprestimoDto[]>([]);
  const reservas = ref<ReservaObraDto[]>([]);
  const regras = ref<RegrasBibliotecaDto>({ limite_itens: 2, dias_emprestimo: 15, max_renovacoes: 1 });

  const carregando = ref(false);
  const erro = ref<string | null>(null);
  const naoEncontrado = ref(false);

  const emprestimosAtrasados = computed(() =>
    emprestimos.value.filter((e) => e.status === StatusEmprestimo.ATRASADO),
  );

  async function carregarCatalogo(query: Partial<ListarObrasQuery> = {}): Promise<void> {
    carregando.value = true;
    erro.value = null;
    try {
      const resp = await api.listarObras(query);
      obras.value = resp.itens;
    } catch (e) {
      erro.value = extrairErro(e).mensagem;
    } finally {
      carregando.value = false;
    }
  }

  async function carregarMeusItens(): Promise<void> {
    const [emp, res, reg] = await Promise.all([
      api.listarEmprestimos(),
      api.listarMinhasReservas(),
      api.obterRegrasBiblioteca(),
    ]);
    emprestimos.value = emp.itens;
    reservas.value = res;
    regras.value = reg;
  }

  async function cadastrarObra(entrada: SalvarObraEntrada): Promise<ObraDto> {
    const salva = await api.salvarObra(entrada);
    obras.value = [salva, ...obras.value];
    return salva;
  }

  async function carregarDetalheObra(id: number): Promise<void> {
    carregando.value = true;
    erro.value = null;
    naoEncontrado.value = false;
    try {
      const [obra, ex, av] = await Promise.all([
        api.detalharObra(id),
        api.listarExemplaresObra(id),
        api.listarAvaliacoesObra(id),
      ]);
      obraAtual.value = obra;
      exemplares.value = ex;
      avaliacoes.value = av;
    } catch (e) {
      if (ehNaoEncontrado(e)) {
        naoEncontrado.value = true;
      } else {
        erro.value = extrairErro(e).mensagem;
      }
    } finally {
      carregando.value = false;
    }
  }

  async function pegarEmprestado(exemplarId: number): Promise<EmprestimoDto> {
    const emp = await api.criarEmprestimo({ exemplar_id: exemplarId });
    emprestimos.value = [emp, ...emprestimos.value];
    exemplares.value = exemplares.value.map((ex) =>
      ex.id === exemplarId ? { ...ex, disponivel: false } : ex,
    );
    return emp;
  }

  async function renovar(emprestimoId: number): Promise<void> {
    const atualizado = await api.renovarEmprestimo(emprestimoId);
    emprestimos.value = emprestimos.value.map((e) => (e.id === emprestimoId ? atualizado : e));
  }

  async function devolver(emprestimoId: number): Promise<void> {
    const atualizado = await api.devolverEmprestimo(emprestimoId);
    emprestimos.value = emprestimos.value.map((e) => (e.id === emprestimoId ? atualizado : e));
  }

  async function reservar(obraId: number): Promise<ReservaObraDto> {
    const r = await api.reservarObra(obraId);
    reservas.value = [r, ...reservas.value];
    return r;
  }

  async function baixarDigital(obraId: number): Promise<Blob> {
    return api.baixarDigitalObra(obraId);
  }

  async function enviarAvaliacao(obraId: number, entrada: AvaliarObraEntrada): Promise<void> {
    const av = await api.avaliarObra(obraId, entrada);
    avaliacoes.value = [av, ...avaliacoes.value];
  }

  return {
    obras,
    obraAtual,
    exemplares,
    avaliacoes,
    emprestimos,
    reservas,
    regras,
    emprestimosAtrasados,
    carregando,
    erro,
    naoEncontrado,
    carregarCatalogo,
    carregarMeusItens,
    cadastrarObra,
    carregarDetalheObra,
    pegarEmprestado,
    renovar,
    devolver,
    reservar,
    baixarDigital,
    enviarAvaliacao,
  };
}
