import { CanalNotificacao, ChaveParametro, documentoRicoSchema, ModuloCodigo, type RegraVisibilidade } from '@master-intra/contratos';
import { describe, expect, it } from 'vitest';
import { BancoMemoria, RelogioTeste } from '../__testes__/memoria.js';
import { DadosWave04, FilaMemoria, RepositorioNotificacoesMemoria, RepositorioParametrosMemoria } from '../__testes__/memoriaWave04.js';
import { calcularPrazoResposta, formatarProtocolo } from '../modulos/lgpd/servico.js';
import { NotificadorMulticanal, TAREFA_EMAIL_NOTIFICACAO } from '../modulos/notificacoes/notificador.js';
import { PushNulo } from '../modulos/notificacoes/ports.js';
import { contentDispositionSeguro, validarArquivo } from './arquivos/validarArquivo.js';
import { neutralizarFormula } from './exportacao/planilha.js';
import { calcularBackoffMs } from './fila/worker.js';
import { sanitizarHtml } from './seguranca/sanitizarHtml.js';
import { ServicoVisibilidade, type PerfilVisibilidade } from './visibilidade/servicoVisibilidade.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const PDF_MINIMO = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');
const REGRAS = { extensoesPermitidas: ['pdf', 'png', 'jpg', 'txt'], tamanhoMaximoBytes: 1024 * 1024 };

describe('ServicoVisibilidade — tabela-verdade RN-GER-02 (E entre tipos, OU entre valores)', () => {
  const servico = new ServicoVisibilidade();
  const perfil: PerfilVisibilidade = { usuarioId: 1, unidadeId: 10, departamentoId: 20, cargoId: 30, segmentoIds: [40, 41] };
  const privado = (criterios: RegraVisibilidade['criterios']): RegraVisibilidade => ({ visibilidade: 'PRIVADO', criterios });

  it.each<[string, RegraVisibilidade, boolean]>([
    ['público sem critérios', { visibilidade: 'PUBLICO', criterios: [] }, true],
    ['privado sem critérios', privado([]), false],
    ['OU no mesmo tipo (um valor atende)', privado([{ criterio: 'DEPARTAMENTO', ids: [99, 20] }]), true],
    ['OU no mesmo tipo (nenhum atende)', privado([{ criterio: 'DEPARTAMENTO', ids: [98, 99] }]), false],
    ['E entre tipos (ambos atendem)', privado([{ criterio: 'DEPARTAMENTO', ids: [20] }, { criterio: 'CARGO', ids: [30] }]), true],
    ['E entre tipos (um falha)', privado([{ criterio: 'DEPARTAMENTO', ids: [20] }, { criterio: 'CARGO', ids: [31] }]), false],
    ['segmento com interseção', privado([{ criterio: 'SEGMENTO', ids: [41, 50] }]), true],
    ['unidade + segmento (segmento falha)', privado([{ criterio: 'UNIDADE', ids: [10] }, { criterio: 'SEGMENTO', ids: [50] }]), false],
    ['critérios repetidos do mesmo tipo se combinam por OU', privado([{ criterio: 'CARGO', ids: [31] }, { criterio: 'CARGO', ids: [30] }]), true],
    ['público com critérios restringe', { visibilidade: 'PUBLICO', criterios: [{ criterio: 'UNIDADE', ids: [11] }] }, false],
  ])('%s → %s', (_nome, regra, esperado) => {
    expect(servico.visivel(regra, perfil)).toBe(esperado);
  });

  it('o autor sempre vê o próprio conteúdo', () => {
    expect(servico.visivel(privado([]), perfil, { autorId: 1 })).toBe(true);
    expect(servico.visivel(privado([]), perfil, { autorId: 2 })).toBe(false);
  });

  it('perfil sem departamento não atende critério de departamento', () => {
    expect(servico.visivel(privado([{ criterio: 'DEPARTAMENTO', ids: [20] }]), { ...perfil, departamentoId: null })).toBe(false);
  });
});

describe('validarArquivo — extensão + MIME real + SHA-256', () => {
  it('aceita PNG real e calcula o SHA-256', async () => {
    const r = await validarArquivo('foto.PNG', PNG_1X1, REGRAS);
    expect(r).toMatchObject({ extensao: 'png', mimeReal: 'image/png', tamanhoBytes: PNG_1X1.length });
    expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejeita extensão permitida cujo MIME real difere', async () => {
    await expect(validarArquivo('foto.png', PDF_MINIMO, REGRAS)).rejects.toMatchObject({ codigo: 'VALIDACAO' });
    await expect(validarArquivo('relatorio.pdf', PNG_1X1, REGRAS)).rejects.toThrow('não corresponde');
    await expect(validarArquivo('notas.txt', PNG_1X1, REGRAS)).rejects.toThrow('não corresponde');
  });

  it('rejeita extensão fora da lista, arquivo vazio e acima do limite', async () => {
    await expect(validarArquivo('script.exe', PDF_MINIMO, REGRAS)).rejects.toThrow('não permitido');
    await expect(validarArquivo('vazio.pdf', Buffer.alloc(0), REGRAS)).rejects.toThrow('vazio');
    await expect(validarArquivo('grande.pdf', PDF_MINIMO, { ...REGRAS, tamanhoMaximoBytes: 10 })).rejects.toThrow('tamanho máximo');
  });

  it('Content-Disposition seguro (sem aspas/quebras e com filename*)', () => {
    const cd = contentDispositionSeguro('rel"at\r\nório.pdf');
    expect(cd.startsWith('attachment;')).toBe(true);
    expect(cd).not.toMatch(/[\r\n]/);
    expect(cd).toContain("filename*=UTF-8''");
  });
});

describe('Texto rico — allowlist ProseMirror + sanitize-html', () => {
  it('remove script, on* e esquemas perigosos', () => {
    const limpo = sanitizarHtml('<p onclick="x()">Oi<script>alert(1)</script><a href="javascript:alert(1)">l</a><img src="http://x/a.png"></p>');
    expect(limpo).not.toMatch(/script|onclick|javascript:|http:\/\/x/);
    expect(limpo).toContain('<p>Oi');
  });

  it('força rel seguro nos links', () => {
    expect(sanitizarHtml('<a href="https://exemplo.test">x</a>')).toContain('rel="noopener noreferrer nofollow"');
  });

  it('documento ProseMirror: aceita nós permitidos e rejeita desconhecidos', () => {
    expect(documentoRicoSchema.safeParse({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'oi' }] }] }).success).toBe(true);
    expect(documentoRicoSchema.safeParse({ type: 'doc', content: [{ type: 'iframe' }] }).success).toBe(false);
    expect(documentoRicoSchema.safeParse({ type: 'paragraph' }).success).toBe(false);
  });
});

describe('Exportação XLSX/CSV — mitigação de injeção de fórmula', () => {
  it.each(['=SOMA(A1)', '+1', '-1', '@cmd', '\tx'])('neutraliza %j', (valor) => {
    expect(neutralizarFormula(valor)).toBe(`'${valor}`);
  });
  it('mantém valores seguros', () => {
    expect(neutralizarFormula('texto')).toBe('texto');
    expect(neutralizarFormula(-5)).toBe(-5);
    expect(neutralizarFormula(null)).toBeNull();
  });
});

describe('LGPD — protocolo único e prazo de 15 dias (CA-08)', () => {
  it('formata o protocolo com ano, empresa e sequencial', () => {
    expect(formatarProtocolo(2026, 7, 42)).toBe('LGPD-2026-7-000042');
    expect(formatarProtocolo(2026, 7, 42)).not.toBe(formatarProtocolo(2026, 8, 42));
  });
  it('prazo de resposta = criação + 15 dias', () => {
    const criado = new Date('2026-12-23T12:00:00.000Z');
    expect(calcularPrazoResposta(criado).toISOString()).toBe('2027-01-07T12:00:00.000Z');
  });
});

describe('Fila — backoff exponencial', () => {
  it('cresce exponencialmente e respeita o teto', () => {
    expect(calcularBackoffMs(1)).toBe(60_000);
    expect(calcularBackoffMs(2)).toBe(120_000);
    expect(calcularBackoffMs(3)).toBe(240_000);
    expect(calcularBackoffMs(50)).toBe(calcularBackoffMs(60));
  });
});

describe('NotificadorMulticanal', () => {
  function montar() {
    const banco = new BancoMemoria();
    const empresa = banco.criarEmpresa('alfa');
    const autor = banco.criarUsuario(empresa, 'autor@alfa.test');
    const ana = banco.criarUsuario(empresa, 'ana@alfa.test');
    const bia = banco.criarUsuario(empresa, 'bia@alfa.test');
    const dados = new DadosWave04(banco, new RelogioTeste());
    const repo = new RepositorioNotificacoesMemoria(dados);
    const parametros = new RepositorioParametrosMemoria();
    const fila = new FilaMemoria();
    const erros: string[] = [];
    const logger = { info: () => undefined, error: (_o: object, msg: string) => void erros.push(msg) };
    const notificador = new NotificadorMulticanal(repo, parametros, fila, fila, new PushNulo(), logger);
    const ctx = { empresaId: empresa, usuarioId: autor };
    const evento = { modulo: ModuloCodigo.AVI, tipo: 'TESTE', titulo: 'Novo aviso', autorId: autor, destinatarios: [autor, ana, bia, ana] };
    return { dados, repo, parametros, fila, erros, notificador, ctx, evento, autor, ana, bia };
  }

  it('nunca notifica o autor e deduplica destinatários (RN-NOT-01)', async () => {
    const t = montar();
    const r = await t.notificador.notificar(t.ctx, t.evento);
    expect(r.destinatarios).toBe(2);
    expect(t.dados.notificacoes.map((n) => n.usuarioId).sort()).toEqual([t.ana, t.bia].sort());
    expect(t.fila.tarefas.filter((x) => x.tipo === TAREFA_EMAIL_NOTIFICACAO)).toHaveLength(2);
  });

  it('falha de um destinatário/canal não bloqueia os demais', async () => {
    const t = montar();
    t.repo.falharPara.add(t.ana);
    const r = await t.notificador.notificar(t.ctx, t.evento);
    expect(r.destinatarios).toBe(1);
    expect(t.dados.notificacoes.map((n) => n.usuarioId)).toEqual([t.bia]);
    expect(r.emailsEnfileirados).toBe(2);
    expect(t.erros).toHaveLength(1);
  });

  it('agrupa notificações não lidas com a mesma chave (RF-NOT-08)', async () => {
    const t = montar();
    const evento = { ...t.evento, destinatarios: [t.ana], chaveAgrupamento: 'comentario:1' };
    await t.notificador.notificar(t.ctx, evento);
    await t.notificador.notificar(t.ctx, evento);
    expect(t.dados.notificacoes).toHaveLength(1);
    expect(t.dados.notificacoes[0]?.quantidade).toBe(2);
  });

  it('respeita opt-out, exceto em módulo de aviso obrigatório (RN-NOT-02)', async () => {
    const t = montar();
    await t.repo.salvarPreferencias(t.ctx, t.ana, [
      { modulo: ModuloCodigo.AVI, canal: CanalNotificacao.IN_APP, ativo: false },
      { modulo: ModuloCodigo.AVI, canal: CanalNotificacao.EMAIL, ativo: false },
    ]);
    await t.notificador.notificar(t.ctx, { ...t.evento, destinatarios: [t.ana] });
    expect(t.dados.notificacoes).toHaveLength(0);
    expect(t.fila.tarefas).toHaveLength(0);

    await t.parametros.salvar(t.ctx, ChaveParametro.AVISOS_OBRIGATORIOS, { modulos: [ModuloCodigo.AVI] });
    await t.notificador.notificar(t.ctx, { ...t.evento, destinatarios: [t.ana] });
    expect(t.dados.notificacoes).toHaveLength(1);
    expect(t.fila.tarefas).toHaveLength(1);
  });
});
