import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { definirContextoRls, type ClienteTransacao } from '../src/compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { CifraCamposAesGcm } from '../src/compartilhado/utilitarios/cifraCampos.js';
import type { EmpresaCenario } from './cenariosTeste.js';

/**
 * Massa fictícia da Fase 3 (somente local, via seed-test). Idempotente por empresa:
 * a existência da vaga interna de teste indica que a massa já foi criada.
 */
const VAGA_INTERNA_MARCADOR = 'Analista de Operações (vaga interna teste)';
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
const PNG_TESTE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const id = { id: true } as const;
const sha256 = (valor: string | Buffer): string => createHash('sha256').update(valor).digest('hex');
const emHoras = (horas: number): Date => new Date(Date.now() + horas * HORA_MS);
const emDias = (dias: number): Date => new Date(Date.now() + dias * DIA_MS);

interface ContextoFase3 {
  tx: ClienteTransacao;
  empresa_id: number;
  u: (chave: string) => number;
  anexo: (nome: string, autor: string) => Promise<number>;
  cifra: CifraCamposAesGcm;
}

async function criarContexto(tx: ClienteTransacao, empresa: EmpresaCenario, cifra: CifraCamposAesGcm): Promise<ContextoFase3> {
  const empresa_id = empresa.empresaId;
  const usuarios = new Map((await tx.usuario.findMany({ select: { id: true, email: true } })).map((x) => [x.email, x.id]));
  const u = (chave: string): number => {
    const usuarioId = usuarios.get(`${chave}@${empresa.dominio}`);
    if (usuarioId === undefined) throw new Error(`Usuário de teste não encontrado em ${empresa.slug}: ${chave}`);
    return usuarioId;
  };
  return {
    tx,
    empresa_id,
    u,
    cifra,
    anexo: async (nome, autor) =>
      (
        await tx.anexo.create({
          data: {
            empresa_id,
            enviado_por_id: u(autor),
            nome_original: nome,
            mime_real: 'image/png',
            tamanho_bytes: PNG_TESTE.length,
            sha256: sha256(PNG_TESTE),
            chave_armazenamento: `teste/fase3/${empresa_id}/${Date.now()}-${Math.random().toString(36).slice(2)}-${nome}`,
            status_antivirus: 'LIMPO',
          },
          select: id,
        })
      ).id,
  };
}

export async function popularFase3(
  tx: ClienteTransacao,
  empresa: EmpresaCenario,
  cifra: CifraCamposAesGcm,
): Promise<boolean> {
  await definirContextoRls(tx, empresa.empresaId);
  if ((await tx.vaga.count({ where: { titulo: VAGA_INTERNA_MARCADOR } })) > 0) return false;

  const ctx = await criarContexto(tx, empresa, cifra);
  const { empresa_id, u } = ctx;
  const colabId = u('colaborador');
  const titularId = u('titular.ficha');
  const gestorId = u('gestor');
  const rhId = u('rh');
  const comId = u('comunicacao');
  const extId = u('externo');

  // 1. CHT — Chat e reunião online (contexto do criador para RLS)
  await definirContextoRls(tx, empresa_id, { usuarioId: colabId, escopoAmpliado: ['conversas', 'mensagens'] });
  const conversa = await tx.conversa.create({
    data: { empresa_id, tipo: 'INDIVIDUAL', criado_por_id: colabId },
    select: id,
  });
  await tx.conversaParticipante.createMany({
    data: [
      { empresa_id, conversa_id: conversa.id, usuario_id: colabId, admin: true },
      { empresa_id, conversa_id: conversa.id, usuario_id: gestorId, admin: false },
    ],
  });
  const msg1 = await tx.mensagem.create({
    data: { empresa_id, conversa_id: conversa.id, autor_id: colabId, conteudo_texto: 'Olá, podemos alinhar a entrega da semana?' },
    select: id,
  });
  await tx.mensagemRecibo.create({
    data: { empresa_id, mensagem_id: msg1.id, usuario_id: gestorId, entregue_em: new Date(), lida_em: new Date() },
  });
  await tx.reuniaoOnline.create({
    data: {
      empresa_id,
      conversa_id: conversa.id,
      criado_por_id: colabId,
      titulo: 'Alinhamento semanal (teste)',
      provedor: 'Jitsi',
      url_externa: 'https://meet.jit.si/master-intra-teste-alinhamento',
      inicio_em: emHoras(2),
      termino_em: emHoras(3),
    },
  });
  await definirContextoRls(tx, empresa_id);

  // 2. CAN — Blog, Hotsite, Newsletter, TV Corporativa
  const blog = await tx.blog.create({
    data: { empresa_id, nome: 'Blog de Inovação', slug: 'blog-inovacao', descricao: 'Novidades internas de tecnologia e processos.' },
    select: id,
  });
  await tx.blogAutor.create({ data: { empresa_id, blog_id: blog.id, usuario_id: comId } });
  const postConteudo = await tx.conteudo.create({
    data: {
      empresa_id,
      tipo: 'BLOG_POST',
      titulo: 'Boas práticas de segurança no trabalho',
      corpo_html: '<p>Artigo fictício de teste no blog interno.</p>',
      autor_id: comId,
      blog_id: blog.id,
      visibilidade: 'PUBLICO',
      status: 'PUBLICADO',
      publicado_em: new Date(),
    },
    select: id,
  });
  const hotsite = await tx.hotsite.create({
    data: { empresa_id, titulo: 'Campanha Qualidade', slug: 'campanha-qualidade', publicado: true, publicado_em: new Date(), criado_por_id: comId },
    select: id,
  });
  await tx.hotsiteBloco.create({
    data: { empresa_id, hotsite_id: hotsite.id, tipo: 'TEXTO', ordem: 10, configuracao: { titulo: 'Bem-vindo', texto: 'Conteúdo fictício de campanha.' } },
  });
  const newsletter = await tx.newsletter.create({
    data: { empresa_id, titulo: 'Resumo Semanal', assunto: 'Destaques da semana', corpo_html: '<p>Newsletter fictícia.</p>', status: 'ENVIADA', enviada_em: new Date(), criado_por_id: comId },
    select: id,
  });
  const envio = await tx.newsletterEnvio.create({
    data: { empresa_id, newsletter_id: newsletter.id, usuario_id: colabId, enviado_em: new Date() },
    select: id,
  });
  await tx.newsletterEvento.create({
    data: { empresa_id, newsletter_id: newsletter.id, envio_id: envio.id, tipo: 'ABERTURA' },
  });
  const tvLocal = await tx.tvLocal.create({
    data: { empresa_id, nome: 'Recepção Matriz', descricao: 'Tela principal da recepção.' },
    select: id,
  });
  const tvProg = await tx.tvProgramacao.create({
    data: { empresa_id, tv_local_id: tvLocal.id, titulo: 'Grade Padrão' },
    select: id,
  });
  await tx.tvItem.create({
    data: { empresa_id, programacao_id: tvProg.id, conteudo_id: postConteudo.id, titulo: 'Destaque Blog', ordem: 10, duracao_segundos: 20 },
  });

  // 3. ENG — Stories, Reconhecimento, Classificados, Comunidades
  const anexoStory = await ctx.anexo('story-teste.png', 'colaborador');
  await tx.story.create({
    data: { empresa_id, autor_id: colabId, anexo_id: anexoStory, legenda: 'Dia de integração!', expira_em: emHoras(24) },
  });
  const rec = await tx.reconhecimento.create({
    data: {
      empresa_id,
      remetente_id: gestorId,
      destinatario_id: colabId,
      valor_empresa: 'Colaboração',
      mensagem: 'Excelente apoio na entrega do projeto.',
      competencia_referencia: new Date(Date.UTC(2026, 11, 1)),
    },
    select: id,
  });
  await tx.seloPerfil.create({
    data: { empresa_id, usuario_id: colabId, reconhecimento_id: rec.id, valor_empresa: 'Colaboração' },
  });
  await tx.classificado.create({
    data: {
      empresa_id,
      autor_id: colabId,
      titulo: 'Monitor 24 polegadas (teste)',
      categoria: 'Eletrônicos',
      descricao: 'Item fictício para teste de classificados.',
      preco_centavos: 45000,
      contato: 'ramal 104',
      expira_em: emDias(30),
    },
  });
  const comunidade = await tx.comunidade.create({
    data: { empresa_id, nome: 'Grupo de Leitura', slug: 'grupo-leitura', tipo: 'ABERTA', criado_por_id: colabId },
    select: id,
  });
  await tx.comunidadeMembro.create({
    data: { empresa_id, comunidade_id: comunidade.id, usuario_id: colabId, papel: 'ADMIN', status: 'ATIVO' },
  });

  // 4. HOL — Holerites cifrados de dois colaboradores distintos para teste de IDOR (CA-07)
  const tipoMensal = await tx.tipoHolerite.findFirstOrThrow({ where: { codigo: 'MENSAL' }, select: id });
  await definirContextoRls(tx, empresa_id, { escopoAmpliado: ['holerites', 'holerite_ciencias', 'holerite_divergencias'] });
  const importacao = await tx.importacaoHolerite.create({
    data: {
      empresa_id,
      tipo_holerite_id: tipoMensal.id,
      competencia: new Date(Date.UTC(2026, 10, 1)),
      formato: 'CSV',
      status: 'PUBLICADA',
      total_registros: 2,
      total_validos: 2,
      total_inconsistencias: 0,
      importado_por_id: rhId,
      publicado_por_id: rhId,
      publicado_em: new Date(),
    },
    select: id,
  });
  const cifrarHolerite = (dados: Record<string, string>): Uint8Array<ArrayBuffer> =>
    new TextEncoder().encode(
      JSON.stringify(Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, cifra.cifrar(v)]))),
    );

  const holeriteColab = await tx.holerite.create({
    data: {
      empresa_id,
      usuario_id: colabId,
      tipo_holerite_id: tipoMensal.id,
      importacao_id: importacao.id,
      competencia: new Date(Date.UTC(2026, 10, 1)),
      versao: 1,
      dados_cifrados: cifrarHolerite({ salario_base: '3500.00', liquido: '2980.00' }),
      publicado: true,
      publicado_em: new Date(),
    },
    select: id,
  });
  await tx.holerite.create({
    data: {
      empresa_id,
      usuario_id: titularId,
      tipo_holerite_id: tipoMensal.id,
      importacao_id: importacao.id,
      competencia: new Date(Date.UTC(2026, 10, 1)),
      versao: 1,
      dados_cifrados: cifrarHolerite({ salario_base: '5200.00', liquido: '4310.00' }),
      publicado: true,
      publicado_em: new Date(),
    },
  });
  await tx.holeriteCiencia.create({
    data: { empresa_id, holerite_id: holeriteColab.id, usuario_id: colabId, ip_hash: sha256('127.0.0.1') },
  });
  await definirContextoRls(tx, empresa_id);

  // 5. REC — 1 vaga interna e 1 vaga externa + candidatura interna sigilosa + candidato externo
  const deptOpe = await tx.departamento.findFirstOrThrow({ where: { nome: 'Operações' }, select: id });
  const vagaInterna = await tx.vaga.create({
    data: {
      empresa_id,
      titulo: VAGA_INTERNA_MARCADOR,
      descricao_html: '<p>Vaga interna fictícia para movimentação.</p>',
      tipo_divulgacao: 'INTERNA',
      departamento_id: deptOpe.id,
      gestor_id: gestorId,
      status: 'ABERTA',
      etapa_visivel_gestor_ordem: 2,
      publicada_em: new Date(),
    },
    select: id,
  });
  const etapaInt1 = await tx.etapaVaga.create({
    data: { empresa_id, vaga_id: vagaInterna.id, nome: 'Triagem RH', ordem: 1, sigilosa_gestor_atual: true },
    select: id,
  });
  await tx.candidatura.create({
    data: { empresa_id, vaga_id: vagaInterna.id, etapa_id: etapaInt1.id, usuario_id: colabId, interna: true, sigilosa: true },
  });

  const vagaExterna = await tx.vaga.create({
    data: {
      empresa_id,
      titulo: 'Desenvolvedor(a) Pleno (vaga externa teste)',
      descricao_html: '<p>Vaga externa fictícia no Trabalhe Conosco.</p>',
      tipo_divulgacao: 'EXTERNA',
      gestor_id: gestorId,
      status: 'ABERTA',
      publicada_em: new Date(),
    },
    select: id,
  });
  const etapaExt1 = await tx.etapaVaga.create({
    data: { empresa_id, vaga_id: vagaExterna.id, nome: 'Análise de Currículo', ordem: 1 },
    select: id,
  });
  const candidato = await tx.candidato.create({
    data: {
      empresa_id,
      nome: 'Candidato Externo Teste',
      email: `candidato.ext@${empresa.dominio}`,
      aceite_privacidade_em: new Date(),
      eliminar_em: emDias(365),
    },
    select: id,
  });
  await tx.candidatura.create({
    data: { empresa_id, vaga_id: vagaExterna.id, etapa_id: etapaExt1.id, candidato_id: candidato.id, interna: false, sigilosa: false },
  });

  // 6. HLP — Grupo, categoria, chamado
  const categoriaHlp = await tx.categoriaChamado.findFirstOrThrow({ select: id });
  await tx.chamado.create({
    data: {
      empresa_id,
      numero: 1,
      solicitante_id: colabId,
      grupo_id: (await tx.categoriaChamado.findUniqueOrThrow({ where: { id: categoriaHlp.id }, select: { grupo_id: true } })).grupo_id,
      categoria_id: categoriaHlp.id,
      titulo: 'Solicitação de acesso ao sistema (teste)',
      descricao_html: '<p>Chamado fictício de teste.</p>',
      sla_resposta_ate: emHoras(1),
      sla_solucao_ate: emHoras(8),
    },
  });

  // 7. BIB — Obra física, exemplar e empréstimo
  const obra = await tx.obra.create({
    data: { empresa_id, titulo: 'Arquitetura Limpa (teste)', autor: 'Autor Fictício', assunto: 'Engenharia de Software', tipo: 'FISICA' },
    select: id,
  });
  const exemplar = await tx.exemplar.create({
    data: { empresa_id, obra_id: obra.id, codigo_patrimonio: `BIB-${empresa_id}-001`, disponivel: false },
    select: id,
  });
  await tx.emprestimo.create({
    data: { empresa_id, exemplar_id: exemplar.id, usuario_id: colabId, prazo_em: emDias(15) },
  });

  // 8. AUD — Modelo, auditoria (auditor de outro departamento), não conformidade
  const modeloAud = await tx.modeloChecklist.create({
    data: { empresa_id, nome: 'Checklist Qualidade ISO (teste)' },
    select: id,
  });
  await tx.perguntaChecklist.create({
    data: { empresa_id, modelo_id: modeloAud.id, texto: 'Os registros estão atualizados?', peso: 2, ordem: 10 },
  });
  const auditoria = await tx.auditoria.create({
    data: {
      empresa_id,
      modelo_id: modeloAud.id,
      departamento_id: deptOpe.id,
      auditor_id: rhId, // RH pertence a Desenvolvimento de Pessoas (≠ Operações)
      titulo: 'Auditoria Operações Q4 (teste)',
      data_prevista: emDias(7),
    },
    select: id,
  });
  await tx.naoConformidade.create({
    data: {
      empresa_id,
      auditoria_id: auditoria.id,
      descricao: 'Registro de evidência pendente (teste).',
      responsavel_id: gestorId,
      prazo: emDias(14),
    },
  });

  // 9. EXT — Externo, formulário público e denúncia anônima (sem usuario_id)
  await tx.usuario.update({
    where: { id: extId },
    data: { ultimo_acesso_externo: new Date() },
  });
  await tx.formularioPublico.create({
    data: {
      empresa_id,
      titulo: 'Pesquisa de Fornecedores (teste)',
      slug: 'pesquisa-fornecedores',
      campos_json: [{ nome: 'avaliacao', tipo: 'numero', obrigatorio: true }],
      criado_por_id: comId,
    },
  });
  await tx.denuncia.create({
    data: {
      empresa_id,
      protocolo: `DEN-${empresa_id}-0001`,
      categoria: 'Conduta',
      descricao: 'Relato fictício anônimo para teste do canal de denúncias.',
    },
  });

  return true;
}

export async function verificarIsolamentoFase3(prisma: PrismaClient, empresas: readonly EmpresaCenario[]): Promise<void> {
  for (const dona of empresas) {
    const { colabId, titularId, adminId, rhId, holeriteColabId } = await prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, dona.empresaId, { escopoAmpliado: ['holerites'] });
      const u = async (chave: string) =>
        (await tx.usuario.findFirstOrThrow({ where: { email: `${chave}@${dona.dominio}` }, select: id })).id;
      const cId = await u('colaborador');
      const tId = await u('titular.ficha');
      const aId = await u('admin.geral');
      const rId = await u('rh');
      const h = await tx.holerite.findFirstOrThrow({ where: { usuario_id: cId }, select: id });
      return { colabId: cId, titularId: tId, adminId: aId, rhId: rId, holeriteColabId: h.id };
    });

    // Titular vê apenas o próprio holerite
    await prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, dona.empresaId, { usuarioId: colabId });
      const proprios = await tx.holerite.findMany({ select: { id: true, usuario_id: true } });
      if (proprios.length !== 1 || proprios[0]?.id !== holeriteColabId) {
        throw new Error(`${dona.slug}: RLS de holerite falhou para titular`);
      }
      const alheio = await tx.holerite.findMany({ where: { usuario_id: titularId }, select: id });
      if (alheio.length !== 0) throw new Error(`${dona.slug}: IDOR em holerite permitido pelo banco`);
    });

    // ADMIN_GERAL não vê nenhum holerite (matriz 3.3 / RN-HOL-01)
    await prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, dona.empresaId, { usuarioId: adminId });
      const qtd = await tx.holerite.count();
      if (qtd !== 0) throw new Error(`${dona.slug}: ADMIN_GERAL enxerga ${qtd} holerite(s)`);
    });

    // RH autorizado vê os holerites
    await prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, dona.empresaId, { usuarioId: rhId });
      const qtd = await tx.holerite.count();
      if (qtd < 2) throw new Error(`${dona.slug}: RH não enxerga holerites (${qtd})`);
    });

    // Isolamento multiempresa: outra empresa não vê vagas/holerites de dona
    for (const outra of empresas.filter((e) => e.empresaId !== dona.empresaId)) {
      await prisma.$transaction(async (tx) => {
        await definirContextoRls(tx, outra.empresaId, { escopoAmpliado: ['holerites'] });
        const vazouHolerite = await tx.holerite.count({ where: { id: holeriteColabId, empresa_id: dona.empresaId } });
        if (vazouHolerite > 0) throw new Error(`Isolamento violado em holerites: ${outra.slug} → ${dona.slug}`);
      });
    }
  }
  console.log('Isolamento e RLS da Fase 3 (incluindo holerites só-titular/RH, sem ADMIN_GERAL): OK.');
}
