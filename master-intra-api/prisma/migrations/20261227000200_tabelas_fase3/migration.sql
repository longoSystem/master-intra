-- CreateEnum
CREATE TYPE "tipo_conversa" AS ENUM ('INDIVIDUAL', 'GRUPO');

-- CreateEnum
CREATE TYPE "tipo_bloco_hotsite" AS ENUM ('TEXTO', 'IMAGEM', 'VIDEO', 'BOTAO', 'GALERIA', 'FORMULARIO');

-- CreateEnum
CREATE TYPE "status_newsletter" AS ENUM ('RASCUNHO', 'AGENDADA', 'ENVIANDO', 'ENVIADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "tipo_evento_newsletter" AS ENUM ('ABERTURA', 'CLIQUE');

-- CreateEnum
CREATE TYPE "tipo_comunidade" AS ENUM ('ABERTA', 'CONVITE');

-- CreateEnum
CREATE TYPE "papel_comunidade" AS ENUM ('MEMBRO', 'MODERADOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "status_membro_comunidade" AS ENUM ('ATIVO', 'PENDENTE', 'RECUSADO');

-- CreateEnum
CREATE TYPE "formato_importacao_holerite" AS ENUM ('CSV', 'XML');

-- CreateEnum
CREATE TYPE "status_importacao_holerite" AS ENUM ('RECEBIDA', 'PROCESSANDO', 'CONFERENCIA', 'PUBLICADA', 'ERRO', 'CANCELADA');

-- CreateEnum
CREATE TYPE "status_divergencia_holerite" AS ENUM ('ABERTA', 'EM_ANALISE', 'RESOLVIDA', 'IMPROCEDENTE');

-- CreateEnum
CREATE TYPE "tipo_divulgacao_vaga" AS ENUM ('INTERNA', 'EXTERNA', 'AMBAS');

-- CreateEnum
CREATE TYPE "status_vaga" AS ENUM ('RASCUNHO', 'ABERTA', 'PAUSADA', 'ENCERRADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "status_candidatura" AS ENUM ('ATIVA', 'APROVADA', 'REPROVADA', 'DESISTIU');

-- CreateEnum
CREATE TYPE "nivel_impacto_urgencia" AS ENUM ('BAIXO', 'MEDIO', 'ALTO', 'CRITICO');

-- CreateEnum
CREATE TYPE "prioridade_chamado" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'URGENTE');

-- CreateEnum
CREATE TYPE "status_chamado" AS ENUM ('ABERTO', 'EM_ATENDIMENTO', 'AGUARDANDO_SOLICITANTE', 'RESOLVIDO', 'ENCERRADO', 'REABERTO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "tipo_obra_biblioteca" AS ENUM ('FISICA', 'DIGITAL');

-- CreateEnum
CREATE TYPE "status_emprestimo" AS ENUM ('ATIVO', 'DEVOLVIDO', 'ATRASADO');

-- CreateEnum
CREATE TYPE "status_reserva_obra" AS ENUM ('AGUARDANDO', 'DISPONIVEL', 'ATENDIDA', 'CANCELADA', 'EXPIRADA');

-- CreateEnum
CREATE TYPE "status_plano_auditoria" AS ENUM ('PLANEJADO', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "status_auditoria_interna" AS ENUM ('AGENDADA', 'EM_EXECUCAO', 'CONCLUIDA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "status_nao_conformidade" AS ENUM ('ABERTA', 'EM_TRATAMENTO', 'AGUARDANDO_VERIFICACAO', 'ENCERRADA');

-- CreateEnum
CREATE TYPE "status_denuncia" AS ENUM ('RECEBIDA', 'EM_APURACAO', 'CONCLUIDA', 'ARQUIVADA');

-- DropIndex
DROP INDEX "uq_modulos_configuracao_empresa_id_codigo";

-- AlterTable
ALTER TABLE "conteudos" ADD COLUMN     "blog_id" INTEGER;

-- AlterTable
ALTER TABLE "modulos_configuracao" ADD COLUMN     "unidade_id" INTEGER;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "ultimo_acesso_externo" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "conversas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_conversa" NOT NULL,
    "titulo" VARCHAR(150),
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_conversas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversa_participantes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conversa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "admin" BOOLEAN NOT NULL DEFAULT false,
    "entrou_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saiu_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_conversa_participantes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensagens" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conversa_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "conteudo_texto" TEXT,
    "resposta_a_id" INTEGER,
    "anexo_id" INTEGER,
    "removida_em" TIMESTAMPTZ(6),
    "busca" tsvector,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_mensagens" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensagem_recibos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "mensagem_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "entregue_em" TIMESTAMPTZ(6),
    "lida_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_mensagem_recibos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reunioes_online" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conversa_id" INTEGER,
    "agenda_evento_id" INTEGER,
    "criado_por_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "provedor" VARCHAR(60) NOT NULL,
    "url_externa" VARCHAR(500) NOT NULL,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "termino_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_reunioes_online" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blogs" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "descricao" VARCHAR(500),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_blogs" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_autores" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "blog_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_blog_autores" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotsites" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "conteudo_id" INTEGER,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "publicado_em" TIMESTAMPTZ(6),
    "expira_em" TIMESTAMPTZ(6),
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_hotsites" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotsite_blocos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "hotsite_id" INTEGER NOT NULL,
    "tipo" "tipo_bloco_hotsite" NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "configuracao" JSONB NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_hotsite_blocos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletters" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "assunto" VARCHAR(200) NOT NULL,
    "corpo_html" TEXT NOT NULL,
    "status" "status_newsletter" NOT NULL DEFAULT 'RASCUNHO',
    "agendada_em" TIMESTAMPTZ(6),
    "enviada_em" TIMESTAMPTZ(6),
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_newsletters" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_envios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "newsletter_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "enviado_em" TIMESTAMPTZ(6),
    "falha" VARCHAR(300),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_newsletter_envios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_eventos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "newsletter_id" INTEGER NOT NULL,
    "envio_id" INTEGER NOT NULL,
    "tipo" "tipo_evento_newsletter" NOT NULL,
    "url_destino" VARCHAR(500),
    "ocorrido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_newsletter_eventos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tv_locais" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "unidade_id" INTEGER,
    "descricao" VARCHAR(300),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_tv_locais" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tv_programacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tv_local_id" INTEGER NOT NULL,
    "titulo" VARCHAR(150) NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_tv_programacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tv_itens" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "programacao_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER,
    "anexo_id" INTEGER,
    "titulo" VARCHAR(200) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "duracao_segundos" INTEGER NOT NULL DEFAULT 15,
    "inicio_em" TIMESTAMPTZ(6),
    "termino_em" TIMESTAMPTZ(6),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_tv_itens" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stories" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "anexo_id" INTEGER NOT NULL,
    "legenda" VARCHAR(300),
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "moderacao" "moderacao_publicacao" NOT NULL DEFAULT 'VISIVEL',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_stories" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconhecimentos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "remetente_id" INTEGER NOT NULL,
    "destinatario_id" INTEGER NOT NULL,
    "valor_empresa" VARCHAR(100) NOT NULL,
    "mensagem" TEXT NOT NULL,
    "compartilhar_feed" BOOLEAN NOT NULL DEFAULT true,
    "conteudo_id" INTEGER,
    "competencia_referencia" DATE NOT NULL,
    "moderacao" "moderacao_publicacao" NOT NULL DEFAULT 'VISIVEL',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_reconhecimentos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "selos_perfil" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "reconhecimento_id" INTEGER NOT NULL,
    "valor_empresa" VARCHAR(100) NOT NULL,
    "concedido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_selos_perfil" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classificados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "titulo" VARCHAR(150) NOT NULL,
    "categoria" VARCHAR(80) NOT NULL,
    "descricao" TEXT NOT NULL,
    "preco_centavos" INTEGER,
    "contato" VARCHAR(150) NOT NULL,
    "anexo_id" INTEGER,
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "moderacao" "moderacao_publicacao" NOT NULL DEFAULT 'VISIVEL',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_classificados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunidades" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "descricao" TEXT,
    "tipo" "tipo_comunidade" NOT NULL DEFAULT 'ABERTA',
    "criado_por_id" INTEGER NOT NULL,
    "moderacao" "moderacao_publicacao" NOT NULL DEFAULT 'VISIVEL',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_comunidades" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunidade_membros" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "comunidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "papel" "papel_comunidade" NOT NULL DEFAULT 'MEMBRO',
    "status" "status_membro_comunidade" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_comunidade_membros" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_holerite" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "codigo" VARCHAR(40) NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_tipos_holerite" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "importacoes_holerite" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo_holerite_id" INTEGER NOT NULL,
    "competencia" DATE NOT NULL,
    "formato" "formato_importacao_holerite" NOT NULL,
    "status" "status_importacao_holerite" NOT NULL DEFAULT 'RECEBIDA',
    "total_registros" INTEGER NOT NULL DEFAULT 0,
    "total_validos" INTEGER NOT NULL DEFAULT 0,
    "total_inconsistencias" INTEGER NOT NULL DEFAULT 0,
    "inconsistencias_json" JSONB,
    "anexo_id" INTEGER,
    "importado_por_id" INTEGER NOT NULL,
    "publicado_por_id" INTEGER,
    "publicado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_importacoes_holerite" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holerites" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "tipo_holerite_id" INTEGER NOT NULL,
    "importacao_id" INTEGER,
    "competencia" DATE NOT NULL,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "substituido_por_id" INTEGER,
    "dados_cifrados" BYTEA NOT NULL,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "publicado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_holerites" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holerite_ciencias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "holerite_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "ciente_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_hash" CHAR(64),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_holerite_ciencias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holerite_divergencias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "holerite_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "status" "status_divergencia_holerite" NOT NULL DEFAULT 'ABERTA',
    "resposta_rh" TEXT,
    "respondido_por_id" INTEGER,
    "respondido_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_holerite_divergencias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vagas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao_html" TEXT NOT NULL,
    "requisitos_html" TEXT,
    "tipo_divulgacao" "tipo_divulgacao_vaga" NOT NULL DEFAULT 'INTERNA',
    "departamento_id" INTEGER,
    "cargo_id" INTEGER,
    "unidade_id" INTEGER,
    "gestor_id" INTEGER NOT NULL,
    "status" "status_vaga" NOT NULL DEFAULT 'RASCUNHO',
    "etapa_visivel_gestor_ordem" INTEGER,
    "publicada_em" TIMESTAMPTZ(6),
    "encerrada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_vagas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etapas_vaga" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "vaga_id" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "ordem" INTEGER NOT NULL,
    "sigilosa_gestor_atual" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_etapas_vaga" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidatos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "telefone" VARCHAR(30),
    "curriculo_resumo" TEXT,
    "anexo_curriculo_id" INTEGER,
    "aceite_privacidade_em" TIMESTAMPTZ(6) NOT NULL,
    "eliminar_em" TIMESTAMPTZ(6) NOT NULL,
    "usuario_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_candidatos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidaturas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "vaga_id" INTEGER NOT NULL,
    "etapa_id" INTEGER NOT NULL,
    "candidato_id" INTEGER,
    "usuario_id" INTEGER,
    "interna" BOOLEAN NOT NULL DEFAULT false,
    "sigilosa" BOOLEAN NOT NULL DEFAULT true,
    "status" "status_candidatura" NOT NULL DEFAULT 'ATIVA',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_candidaturas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "vaga_id" INTEGER NOT NULL,
    "indicado_por_id" INTEGER NOT NULL,
    "candidato_id" INTEGER,
    "nome_indicado" VARCHAR(150) NOT NULL,
    "email_indicado" VARCHAR(254) NOT NULL,
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_indicacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacoes_candidato" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "candidatura_id" INTEGER NOT NULL,
    "avaliador_id" INTEGER NOT NULL,
    "nota" INTEGER,
    "comentario" TEXT,
    "recomendacao" VARCHAR(60),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_avaliacoes_candidato" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grupos_atendimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "descricao" VARCHAR(300),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_grupos_atendimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grupo_atendimento_membros" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "grupo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "coordenador" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_grupo_atendimento_membros" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias_chamado" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "grupo_id" INTEGER NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "sla_resposta_minutos" INTEGER NOT NULL DEFAULT 60,
    "sla_solucao_minutos" INTEGER NOT NULL DEFAULT 480,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_categorias_chamado" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "solicitante_id" INTEGER NOT NULL,
    "grupo_id" INTEGER NOT NULL,
    "categoria_id" INTEGER NOT NULL,
    "atendente_id" INTEGER,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao_html" TEXT NOT NULL,
    "impacto" "nivel_impacto_urgencia" NOT NULL DEFAULT 'MEDIO',
    "urgencia" "nivel_impacto_urgencia" NOT NULL DEFAULT 'MEDIO',
    "prioridade" "prioridade_chamado" NOT NULL DEFAULT 'MEDIA',
    "status" "status_chamado" NOT NULL DEFAULT 'ABERTO',
    "sla_resposta_ate" TIMESTAMPTZ(6) NOT NULL,
    "sla_solucao_ate" TIMESTAMPTZ(6) NOT NULL,
    "primeira_resposta_em" TIMESTAMPTZ(6),
    "pausado_em" TIMESTAMPTZ(6),
    "tempo_pausado_segundos" INTEGER NOT NULL DEFAULT 0,
    "resolvido_em" TIMESTAMPTZ(6),
    "encerrado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_chamados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamado_interacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "chamado_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "interna" BOOLEAN NOT NULL DEFAULT false,
    "mensagem" TEXT NOT NULL,
    "anexo_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_chamado_interacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamado_avaliacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "chamado_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "nota" INTEGER NOT NULL,
    "comentario" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_chamado_avaliacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obras" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "autor" VARCHAR(150) NOT NULL,
    "isbn" VARCHAR(32),
    "assunto" VARCHAR(120),
    "tipo" "tipo_obra_biblioteca" NOT NULL,
    "anexo_digital_id" INTEGER,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_obras" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exemplares" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "obra_id" INTEGER NOT NULL,
    "codigo_patrimonio" VARCHAR(60) NOT NULL,
    "unidade_id" INTEGER,
    "disponivel" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_exemplares" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emprestimos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "exemplar_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "retirado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prazo_em" TIMESTAMPTZ(6) NOT NULL,
    "renovacoes" INTEGER NOT NULL DEFAULT 0,
    "devolvido_em" TIMESTAMPTZ(6),
    "status" "status_emprestimo" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_emprestimos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservas_obra" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "obra_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "posicao_fila" INTEGER NOT NULL,
    "status" "status_reserva_obra" NOT NULL DEFAULT 'AGUARDANDO',
    "notificado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_reservas_obra" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obra_avaliacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "obra_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "nota" INTEGER NOT NULL,
    "comentario" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_obra_avaliacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planos_auditoria" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "ano" INTEGER NOT NULL,
    "objetivo" TEXT,
    "status" "status_plano_auditoria" NOT NULL DEFAULT 'PLANEJADO',
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_planos_auditoria" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modelos_checklist" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_modelos_checklist" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perguntas_checklist" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "modelo_id" INTEGER NOT NULL,
    "texto" VARCHAR(500) NOT NULL,
    "peso" INTEGER NOT NULL DEFAULT 1,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_perguntas_checklist" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditorias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "plano_id" INTEGER,
    "modelo_id" INTEGER NOT NULL,
    "departamento_id" INTEGER NOT NULL,
    "auditor_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "data_prevista" DATE NOT NULL,
    "realizada_em" TIMESTAMPTZ(6),
    "nota_final" DECIMAL(5,2),
    "status" "status_auditoria_interna" NOT NULL DEFAULT 'AGENDADA',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_auditorias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respostas_auditoria" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "auditoria_id" INTEGER NOT NULL,
    "pergunta_id" INTEGER NOT NULL,
    "conforme" BOOLEAN NOT NULL,
    "evidencia" TEXT,
    "observacao" TEXT,
    "anexo_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_respostas_auditoria" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nao_conformidades" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "auditoria_id" INTEGER NOT NULL,
    "resposta_id" INTEGER,
    "descricao" TEXT NOT NULL,
    "responsavel_id" INTEGER NOT NULL,
    "prazo" DATE NOT NULL,
    "verificador_id" INTEGER,
    "verificada_em" TIMESTAMPTZ(6),
    "eficaz" BOOLEAN,
    "status" "status_nao_conformidade" NOT NULL DEFAULT 'ABERTA',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_nao_conformidades" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acoes_corretivas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nao_conformidade_id" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "responsavel_id" INTEGER NOT NULL,
    "prazo" DATE NOT NULL,
    "concluida_em" TIMESTAMPTZ(6),
    "evidencia" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_acoes_corretivas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "convites_externos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "perfil_id" INTEGER NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "aceito_em" TIMESTAMPTZ(6),
    "convidado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_convites_externos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compartilhamentos_externos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "anexo_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "perfil_id" INTEGER,
    "token_hash" CHAR(64) NOT NULL,
    "expira_em" TIMESTAMPTZ(6),
    "max_downloads" INTEGER,
    "downloads" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_compartilhamentos_externos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formularios_publicos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "descricao" TEXT,
    "campos_json" JSONB NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "expira_em" TIMESTAMPTZ(6),
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_formularios_publicos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respostas_formulario_publico" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "formulario_id" INTEGER NOT NULL,
    "respostas_json" JSONB NOT NULL,
    "ip_hash" CHAR(64),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_respostas_formulario_publico" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "denuncias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "protocolo" VARCHAR(32) NOT NULL,
    "categoria" VARCHAR(80) NOT NULL,
    "descricao" TEXT NOT NULL,
    "anexo_id" INTEGER,
    "status" "status_denuncia" NOT NULL DEFAULT 'RECEBIDA',
    "resposta_publica" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_denuncias" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_conversas_empresa_id_tipo" ON "conversas"("empresa_id", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_conversas_empresa_id_id" ON "conversas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_conversa_participantes_empresa_id_usuario_id" ON "conversa_participantes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_conversa_participantes_empresa_id_id" ON "conversa_participantes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_mensagens_empresa_id_conversa_id_criado_em" ON "mensagens"("empresa_id", "conversa_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_mensagens_empresa_id_id" ON "mensagens"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_mensagem_recibos_empresa_id_id" ON "mensagem_recibos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_mensagem_recibos_empresa_id_mensagem_id_usuario_id" ON "mensagem_recibos"("empresa_id", "mensagem_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_reunioes_online_empresa_id_agenda_evento_id" ON "reunioes_online"("empresa_id", "agenda_evento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reunioes_online_empresa_id_id" ON "reunioes_online"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_blogs_empresa_id_id" ON "blogs"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_blogs_empresa_id_slug" ON "blogs"("empresa_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_blog_autores_empresa_id_id" ON "blog_autores"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_blog_autores_empresa_id_blog_id_usuario_id" ON "blog_autores"("empresa_id", "blog_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_hotsites_empresa_id_id" ON "hotsites"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_hotsites_empresa_id_slug" ON "hotsites"("empresa_id", "slug");

-- CreateIndex
CREATE INDEX "idx_hotsite_blocos_empresa_id_hotsite_id_ordem" ON "hotsite_blocos"("empresa_id", "hotsite_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_hotsite_blocos_empresa_id_id" ON "hotsite_blocos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_newsletters_empresa_id_status_agendada_em" ON "newsletters"("empresa_id", "status", "agendada_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_newsletters_empresa_id_id" ON "newsletters"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_newsletter_envios_empresa_id_id" ON "newsletter_envios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_newsletter_envios_empresa_id_newsletter_id_usuario_id" ON "newsletter_envios"("empresa_id", "newsletter_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_newsletter_eventos_empresa_id_newsletter_id_tipo" ON "newsletter_eventos"("empresa_id", "newsletter_id", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_newsletter_eventos_empresa_id_id" ON "newsletter_eventos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tv_locais_empresa_id_id" ON "tv_locais"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tv_programacoes_empresa_id_id" ON "tv_programacoes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_tv_itens_empresa_id_programacao_id_ordem" ON "tv_itens"("empresa_id", "programacao_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tv_itens_empresa_id_id" ON "tv_itens"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_stories_empresa_id_expira_em" ON "stories"("empresa_id", "expira_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_stories_empresa_id_id" ON "stories"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_reconhecimentos_empresa_id_remetente_competencia" ON "reconhecimentos"("empresa_id", "remetente_id", "competencia_referencia");

-- CreateIndex
CREATE INDEX "idx_reconhecimentos_empresa_id_destinatario_id" ON "reconhecimentos"("empresa_id", "destinatario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reconhecimentos_empresa_id_id" ON "reconhecimentos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_selos_perfil_empresa_id_usuario_id" ON "selos_perfil"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_selos_perfil_empresa_id_id" ON "selos_perfil"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_selos_perfil_empresa_id_reconhecimento_id" ON "selos_perfil"("empresa_id", "reconhecimento_id");

-- CreateIndex
CREATE INDEX "idx_classificados_empresa_id_expira_em" ON "classificados"("empresa_id", "expira_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_classificados_empresa_id_id" ON "classificados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunidades_empresa_id_id" ON "comunidades"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunidades_empresa_id_slug" ON "comunidades"("empresa_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunidade_membros_empresa_id_id" ON "comunidade_membros"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunidade_membros_empresa_id_comunidade_id_usuario_id" ON "comunidade_membros"("empresa_id", "comunidade_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tipos_holerite_empresa_id_id" ON "tipos_holerite"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tipos_holerite_empresa_id_codigo" ON "tipos_holerite"("empresa_id", "codigo");

-- CreateIndex
CREATE INDEX "idx_importacoes_holerite_empresa_id_competencia_tipo" ON "importacoes_holerite"("empresa_id", "competencia", "tipo_holerite_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_importacoes_holerite_empresa_id_id" ON "importacoes_holerite"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_holerites_empresa_id_usuario_id_competencia" ON "holerites"("empresa_id", "usuario_id", "competencia");

-- CreateIndex
CREATE UNIQUE INDEX "uq_holerites_empresa_id_id" ON "holerites"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_holerites_empresa_usuario_tipo_competencia_versao" ON "holerites"("empresa_id", "usuario_id", "tipo_holerite_id", "competencia", "versao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_holerite_ciencias_empresa_id_id" ON "holerite_ciencias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_holerite_ciencias_empresa_id_holerite_id_usuario_id" ON "holerite_ciencias"("empresa_id", "holerite_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_holerite_divergencias_empresa_id_holerite_id" ON "holerite_divergencias"("empresa_id", "holerite_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_holerite_divergencias_empresa_id_id" ON "holerite_divergencias"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_vagas_empresa_id_status_tipo_divulgacao" ON "vagas"("empresa_id", "status", "tipo_divulgacao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_vagas_empresa_id_id" ON "vagas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etapas_vaga_empresa_id_id" ON "etapas_vaga"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etapas_vaga_empresa_id_vaga_id_ordem" ON "etapas_vaga"("empresa_id", "vaga_id", "ordem");

-- CreateIndex
CREATE INDEX "idx_candidatos_empresa_id_eliminar_em" ON "candidatos"("empresa_id", "eliminar_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_candidatos_empresa_id_id" ON "candidatos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_candidaturas_empresa_id_vaga_id_etapa_id" ON "candidaturas"("empresa_id", "vaga_id", "etapa_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_candidaturas_empresa_id_id" ON "candidaturas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_indicacoes_empresa_id_vaga_id" ON "indicacoes"("empresa_id", "vaga_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_indicacoes_empresa_id_id" ON "indicacoes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_avaliacoes_candidato_empresa_id_candidatura_id" ON "avaliacoes_candidato"("empresa_id", "candidatura_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_avaliacoes_candidato_empresa_id_id" ON "avaliacoes_candidato"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_grupos_atendimento_empresa_id_id" ON "grupos_atendimento"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_grupo_atendimento_membros_empresa_id_id" ON "grupo_atendimento_membros"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_grupo_atendimento_membros_empresa_id_grupo_id_usuario_id" ON "grupo_atendimento_membros"("empresa_id", "grupo_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_categorias_chamado_empresa_id_id" ON "categorias_chamado"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_chamados_empresa_id_status_grupo_id" ON "chamados"("empresa_id", "status", "grupo_id");

-- CreateIndex
CREATE INDEX "idx_chamados_empresa_id_solicitante_id" ON "chamados"("empresa_id", "solicitante_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chamados_empresa_id_id" ON "chamados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chamados_empresa_id_numero" ON "chamados"("empresa_id", "numero");

-- CreateIndex
CREATE INDEX "idx_chamado_interacoes_empresa_id_chamado_id_criado_em" ON "chamado_interacoes"("empresa_id", "chamado_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chamado_interacoes_empresa_id_id" ON "chamado_interacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chamado_avaliacoes_empresa_id_id" ON "chamado_avaliacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chamado_avaliacoes_empresa_id_chamado_id" ON "chamado_avaliacoes"("empresa_id", "chamado_id");

-- CreateIndex
CREATE INDEX "idx_obras_empresa_id_tipo_ativo" ON "obras"("empresa_id", "tipo", "ativo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_obras_empresa_id_id" ON "obras"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_exemplares_empresa_id_id" ON "exemplares"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_exemplares_empresa_id_codigo_patrimonio" ON "exemplares"("empresa_id", "codigo_patrimonio");

-- CreateIndex
CREATE INDEX "idx_emprestimos_empresa_id_usuario_id_status" ON "emprestimos"("empresa_id", "usuario_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_emprestimos_empresa_id_id" ON "emprestimos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_reservas_obra_empresa_id_obra_id_status_posicao_fila" ON "reservas_obra"("empresa_id", "obra_id", "status", "posicao_fila");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reservas_obra_empresa_id_id" ON "reservas_obra"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_obra_avaliacoes_empresa_id_id" ON "obra_avaliacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_obra_avaliacoes_empresa_id_obra_id_usuario_id" ON "obra_avaliacoes"("empresa_id", "obra_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_planos_auditoria_empresa_id_id" ON "planos_auditoria"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_modelos_checklist_empresa_id_id" ON "modelos_checklist"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_perguntas_checklist_empresa_id_modelo_id_ordem" ON "perguntas_checklist"("empresa_id", "modelo_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_perguntas_checklist_empresa_id_id" ON "perguntas_checklist"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_auditorias_empresa_id_departamento_id_status" ON "auditorias"("empresa_id", "departamento_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_auditorias_empresa_id_id" ON "auditorias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_respostas_auditoria_empresa_id_id" ON "respostas_auditoria"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_respostas_auditoria_empresa_id_auditoria_id_pergunta_id" ON "respostas_auditoria"("empresa_id", "auditoria_id", "pergunta_id");

-- CreateIndex
CREATE INDEX "idx_nao_conformidades_empresa_id_auditoria_id_status" ON "nao_conformidades"("empresa_id", "auditoria_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_nao_conformidades_empresa_id_id" ON "nao_conformidades"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_acoes_corretivas_empresa_id_id" ON "acoes_corretivas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_convites_externos_empresa_id_id" ON "convites_externos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_convites_externos_empresa_id_token_hash" ON "convites_externos"("empresa_id", "token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "uq_compartilhamentos_externos_empresa_id_id" ON "compartilhamentos_externos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_compartilhamentos_externos_empresa_id_token_hash" ON "compartilhamentos_externos"("empresa_id", "token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "uq_formularios_publicos_empresa_id_id" ON "formularios_publicos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_formularios_publicos_empresa_id_slug" ON "formularios_publicos"("empresa_id", "slug");

-- CreateIndex
CREATE INDEX "idx_respostas_formulario_publico_empresa_id_formulario_id" ON "respostas_formulario_publico"("empresa_id", "formulario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_respostas_formulario_publico_empresa_id_id" ON "respostas_formulario_publico"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_denuncias_empresa_id_id" ON "denuncias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_denuncias_empresa_id_protocolo" ON "denuncias"("empresa_id", "protocolo");

-- CreateIndex
CREATE INDEX "idx_modulos_configuracao_empresa_id_codigo" ON "modulos_configuracao"("empresa_id", "codigo");

-- AddForeignKey
ALTER TABLE "conteudos" ADD CONSTRAINT "fk_conteudos_blogs" FOREIGN KEY ("empresa_id", "blog_id") REFERENCES "blogs"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "modulos_configuracao" ADD CONSTRAINT "fk_modulos_configuracao_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conversas" ADD CONSTRAINT "fk_conversas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conversas" ADD CONSTRAINT "fk_conversas_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conversa_participantes" ADD CONSTRAINT "fk_conversa_participantes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conversa_participantes" ADD CONSTRAINT "fk_conversa_participantes_conversas" FOREIGN KEY ("empresa_id", "conversa_id") REFERENCES "conversas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conversa_participantes" ADD CONSTRAINT "fk_conversa_participantes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "fk_mensagens_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "fk_mensagens_conversas" FOREIGN KEY ("empresa_id", "conversa_id") REFERENCES "conversas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "fk_mensagens_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "fk_mensagens_mensagens" FOREIGN KEY ("empresa_id", "resposta_a_id") REFERENCES "mensagens"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "fk_mensagens_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagem_recibos" ADD CONSTRAINT "fk_mensagem_recibos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagem_recibos" ADD CONSTRAINT "fk_mensagem_recibos_mensagens" FOREIGN KEY ("empresa_id", "mensagem_id") REFERENCES "mensagens"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagem_recibos" ADD CONSTRAINT "fk_mensagem_recibos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reunioes_online" ADD CONSTRAINT "fk_reunioes_online_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reunioes_online" ADD CONSTRAINT "fk_reunioes_online_conversas" FOREIGN KEY ("empresa_id", "conversa_id") REFERENCES "conversas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reunioes_online" ADD CONSTRAINT "fk_reunioes_online_agenda_eventos" FOREIGN KEY ("empresa_id", "agenda_evento_id") REFERENCES "agenda_eventos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reunioes_online" ADD CONSTRAINT "fk_reunioes_online_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blogs" ADD CONSTRAINT "fk_blogs_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blog_autores" ADD CONSTRAINT "fk_blog_autores_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blog_autores" ADD CONSTRAINT "fk_blog_autores_blogs" FOREIGN KEY ("empresa_id", "blog_id") REFERENCES "blogs"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blog_autores" ADD CONSTRAINT "fk_blog_autores_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "hotsites" ADD CONSTRAINT "fk_hotsites_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "hotsites" ADD CONSTRAINT "fk_hotsites_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "hotsites" ADD CONSTRAINT "fk_hotsites_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "hotsite_blocos" ADD CONSTRAINT "fk_hotsite_blocos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "hotsite_blocos" ADD CONSTRAINT "fk_hotsite_blocos_hotsites" FOREIGN KEY ("empresa_id", "hotsite_id") REFERENCES "hotsites"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletters" ADD CONSTRAINT "fk_newsletters_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletters" ADD CONSTRAINT "fk_newsletters_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletter_envios" ADD CONSTRAINT "fk_newsletter_envios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletter_envios" ADD CONSTRAINT "fk_newsletter_envios_newsletters" FOREIGN KEY ("empresa_id", "newsletter_id") REFERENCES "newsletters"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletter_envios" ADD CONSTRAINT "fk_newsletter_envios_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletter_eventos" ADD CONSTRAINT "fk_newsletter_eventos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletter_eventos" ADD CONSTRAINT "fk_newsletter_eventos_newsletters" FOREIGN KEY ("empresa_id", "newsletter_id") REFERENCES "newsletters"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "newsletter_eventos" ADD CONSTRAINT "fk_newsletter_eventos_newsletter_envios" FOREIGN KEY ("empresa_id", "envio_id") REFERENCES "newsletter_envios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_locais" ADD CONSTRAINT "fk_tv_locais_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_locais" ADD CONSTRAINT "fk_tv_locais_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_programacoes" ADD CONSTRAINT "fk_tv_programacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_programacoes" ADD CONSTRAINT "fk_tv_programacoes_tv_locais" FOREIGN KEY ("empresa_id", "tv_local_id") REFERENCES "tv_locais"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_itens" ADD CONSTRAINT "fk_tv_itens_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_itens" ADD CONSTRAINT "fk_tv_itens_tv_programacoes" FOREIGN KEY ("empresa_id", "programacao_id") REFERENCES "tv_programacoes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_itens" ADD CONSTRAINT "fk_tv_itens_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tv_itens" ADD CONSTRAINT "fk_tv_itens_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stories" ADD CONSTRAINT "fk_stories_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stories" ADD CONSTRAINT "fk_stories_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stories" ADD CONSTRAINT "fk_stories_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reconhecimentos" ADD CONSTRAINT "fk_reconhecimentos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reconhecimentos" ADD CONSTRAINT "fk_reconhecimentos_usuarios_remetente" FOREIGN KEY ("empresa_id", "remetente_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reconhecimentos" ADD CONSTRAINT "fk_reconhecimentos_usuarios_destinatario" FOREIGN KEY ("empresa_id", "destinatario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reconhecimentos" ADD CONSTRAINT "fk_reconhecimentos_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "selos_perfil" ADD CONSTRAINT "fk_selos_perfil_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "selos_perfil" ADD CONSTRAINT "fk_selos_perfil_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "selos_perfil" ADD CONSTRAINT "fk_selos_perfil_reconhecimentos" FOREIGN KEY ("empresa_id", "reconhecimento_id") REFERENCES "reconhecimentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "classificados" ADD CONSTRAINT "fk_classificados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "classificados" ADD CONSTRAINT "fk_classificados_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "classificados" ADD CONSTRAINT "fk_classificados_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunidades" ADD CONSTRAINT "fk_comunidades_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunidades" ADD CONSTRAINT "fk_comunidades_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunidade_membros" ADD CONSTRAINT "fk_comunidade_membros_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunidade_membros" ADD CONSTRAINT "fk_comunidade_membros_comunidades" FOREIGN KEY ("empresa_id", "comunidade_id") REFERENCES "comunidades"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunidade_membros" ADD CONSTRAINT "fk_comunidade_membros_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tipos_holerite" ADD CONSTRAINT "fk_tipos_holerite_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "importacoes_holerite" ADD CONSTRAINT "fk_importacoes_holerite_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "importacoes_holerite" ADD CONSTRAINT "fk_importacoes_holerite_tipos_holerite" FOREIGN KEY ("empresa_id", "tipo_holerite_id") REFERENCES "tipos_holerite"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "importacoes_holerite" ADD CONSTRAINT "fk_importacoes_holerite_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "importacoes_holerite" ADD CONSTRAINT "fk_importacoes_holerite_usuarios_importador" FOREIGN KEY ("empresa_id", "importado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "importacoes_holerite" ADD CONSTRAINT "fk_importacoes_holerite_usuarios_publicador" FOREIGN KEY ("empresa_id", "publicado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerites" ADD CONSTRAINT "fk_holerites_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerites" ADD CONSTRAINT "fk_holerites_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerites" ADD CONSTRAINT "fk_holerites_tipos_holerite" FOREIGN KEY ("empresa_id", "tipo_holerite_id") REFERENCES "tipos_holerite"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerites" ADD CONSTRAINT "fk_holerites_importacoes_holerite" FOREIGN KEY ("empresa_id", "importacao_id") REFERENCES "importacoes_holerite"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerites" ADD CONSTRAINT "fk_holerites_holerites" FOREIGN KEY ("empresa_id", "substituido_por_id") REFERENCES "holerites"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_ciencias" ADD CONSTRAINT "fk_holerite_ciencias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_ciencias" ADD CONSTRAINT "fk_holerite_ciencias_holerites" FOREIGN KEY ("empresa_id", "holerite_id") REFERENCES "holerites"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_ciencias" ADD CONSTRAINT "fk_holerite_ciencias_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_divergencias" ADD CONSTRAINT "fk_holerite_divergencias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_divergencias" ADD CONSTRAINT "fk_holerite_divergencias_holerites" FOREIGN KEY ("empresa_id", "holerite_id") REFERENCES "holerites"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_divergencias" ADD CONSTRAINT "fk_holerite_divergencias_usuarios_titular" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "holerite_divergencias" ADD CONSTRAINT "fk_holerite_divergencias_usuarios_respondente" FOREIGN KEY ("empresa_id", "respondido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vagas" ADD CONSTRAINT "fk_vagas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vagas" ADD CONSTRAINT "fk_vagas_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vagas" ADD CONSTRAINT "fk_vagas_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vagas" ADD CONSTRAINT "fk_vagas_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vagas" ADD CONSTRAINT "fk_vagas_usuarios" FOREIGN KEY ("empresa_id", "gestor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_vaga" ADD CONSTRAINT "fk_etapas_vaga_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_vaga" ADD CONSTRAINT "fk_etapas_vaga_vagas" FOREIGN KEY ("empresa_id", "vaga_id") REFERENCES "vagas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidatos" ADD CONSTRAINT "fk_candidatos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidatos" ADD CONSTRAINT "fk_candidatos_anexos" FOREIGN KEY ("empresa_id", "anexo_curriculo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidatos" ADD CONSTRAINT "fk_candidatos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidaturas" ADD CONSTRAINT "fk_candidaturas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidaturas" ADD CONSTRAINT "fk_candidaturas_vagas" FOREIGN KEY ("empresa_id", "vaga_id") REFERENCES "vagas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidaturas" ADD CONSTRAINT "fk_candidaturas_etapas_vaga" FOREIGN KEY ("empresa_id", "etapa_id") REFERENCES "etapas_vaga"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidaturas" ADD CONSTRAINT "fk_candidaturas_candidatos" FOREIGN KEY ("empresa_id", "candidato_id") REFERENCES "candidatos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "candidaturas" ADD CONSTRAINT "fk_candidaturas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicacoes" ADD CONSTRAINT "fk_indicacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicacoes" ADD CONSTRAINT "fk_indicacoes_vagas" FOREIGN KEY ("empresa_id", "vaga_id") REFERENCES "vagas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicacoes" ADD CONSTRAINT "fk_indicacoes_usuarios" FOREIGN KEY ("empresa_id", "indicado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicacoes" ADD CONSTRAINT "fk_indicacoes_candidatos" FOREIGN KEY ("empresa_id", "candidato_id") REFERENCES "candidatos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avaliacoes_candidato" ADD CONSTRAINT "fk_avaliacoes_candidato_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avaliacoes_candidato" ADD CONSTRAINT "fk_avaliacoes_candidato_candidaturas" FOREIGN KEY ("empresa_id", "candidatura_id") REFERENCES "candidaturas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avaliacoes_candidato" ADD CONSTRAINT "fk_avaliacoes_candidato_usuarios" FOREIGN KEY ("empresa_id", "avaliador_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grupos_atendimento" ADD CONSTRAINT "fk_grupos_atendimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grupo_atendimento_membros" ADD CONSTRAINT "fk_grupo_atendimento_membros_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grupo_atendimento_membros" ADD CONSTRAINT "fk_grupo_atendimento_membros_grupos_atendimento" FOREIGN KEY ("empresa_id", "grupo_id") REFERENCES "grupos_atendimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grupo_atendimento_membros" ADD CONSTRAINT "fk_grupo_atendimento_membros_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "categorias_chamado" ADD CONSTRAINT "fk_categorias_chamado_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "categorias_chamado" ADD CONSTRAINT "fk_categorias_chamado_grupos_atendimento" FOREIGN KEY ("empresa_id", "grupo_id") REFERENCES "grupos_atendimento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamados" ADD CONSTRAINT "fk_chamados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamados" ADD CONSTRAINT "fk_chamados_usuarios_solicitante" FOREIGN KEY ("empresa_id", "solicitante_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamados" ADD CONSTRAINT "fk_chamados_grupos_atendimento" FOREIGN KEY ("empresa_id", "grupo_id") REFERENCES "grupos_atendimento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamados" ADD CONSTRAINT "fk_chamados_categorias_chamado" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias_chamado"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamados" ADD CONSTRAINT "fk_chamados_usuarios_atendente" FOREIGN KEY ("empresa_id", "atendente_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_interacoes" ADD CONSTRAINT "fk_chamado_interacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_interacoes" ADD CONSTRAINT "fk_chamado_interacoes_chamados" FOREIGN KEY ("empresa_id", "chamado_id") REFERENCES "chamados"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_interacoes" ADD CONSTRAINT "fk_chamado_interacoes_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_interacoes" ADD CONSTRAINT "fk_chamado_interacoes_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_avaliacoes" ADD CONSTRAINT "fk_chamado_avaliacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_avaliacoes" ADD CONSTRAINT "fk_chamado_avaliacoes_chamados" FOREIGN KEY ("empresa_id", "chamado_id") REFERENCES "chamados"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamado_avaliacoes" ADD CONSTRAINT "fk_chamado_avaliacoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "obras" ADD CONSTRAINT "fk_obras_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "obras" ADD CONSTRAINT "fk_obras_anexos" FOREIGN KEY ("empresa_id", "anexo_digital_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "exemplares" ADD CONSTRAINT "fk_exemplares_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "exemplares" ADD CONSTRAINT "fk_exemplares_obras" FOREIGN KEY ("empresa_id", "obra_id") REFERENCES "obras"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "exemplares" ADD CONSTRAINT "fk_exemplares_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "emprestimos" ADD CONSTRAINT "fk_emprestimos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "emprestimos" ADD CONSTRAINT "fk_emprestimos_exemplares" FOREIGN KEY ("empresa_id", "exemplar_id") REFERENCES "exemplares"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "emprestimos" ADD CONSTRAINT "fk_emprestimos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas_obra" ADD CONSTRAINT "fk_reservas_obra_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas_obra" ADD CONSTRAINT "fk_reservas_obra_obras" FOREIGN KEY ("empresa_id", "obra_id") REFERENCES "obras"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas_obra" ADD CONSTRAINT "fk_reservas_obra_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "obra_avaliacoes" ADD CONSTRAINT "fk_obra_avaliacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "obra_avaliacoes" ADD CONSTRAINT "fk_obra_avaliacoes_obras" FOREIGN KEY ("empresa_id", "obra_id") REFERENCES "obras"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "obra_avaliacoes" ADD CONSTRAINT "fk_obra_avaliacoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "planos_auditoria" ADD CONSTRAINT "fk_planos_auditoria_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "planos_auditoria" ADD CONSTRAINT "fk_planos_auditoria_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "modelos_checklist" ADD CONSTRAINT "fk_modelos_checklist_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perguntas_checklist" ADD CONSTRAINT "fk_perguntas_checklist_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perguntas_checklist" ADD CONSTRAINT "fk_perguntas_checklist_modelos_checklist" FOREIGN KEY ("empresa_id", "modelo_id") REFERENCES "modelos_checklist"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "auditorias" ADD CONSTRAINT "fk_auditorias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "auditorias" ADD CONSTRAINT "fk_auditorias_planos_auditoria" FOREIGN KEY ("empresa_id", "plano_id") REFERENCES "planos_auditoria"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "auditorias" ADD CONSTRAINT "fk_auditorias_modelos_checklist" FOREIGN KEY ("empresa_id", "modelo_id") REFERENCES "modelos_checklist"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "auditorias" ADD CONSTRAINT "fk_auditorias_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "auditorias" ADD CONSTRAINT "fk_auditorias_usuarios" FOREIGN KEY ("empresa_id", "auditor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_auditoria" ADD CONSTRAINT "fk_respostas_auditoria_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_auditoria" ADD CONSTRAINT "fk_respostas_auditoria_auditorias" FOREIGN KEY ("empresa_id", "auditoria_id") REFERENCES "auditorias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_auditoria" ADD CONSTRAINT "fk_respostas_auditoria_perguntas_checklist" FOREIGN KEY ("empresa_id", "pergunta_id") REFERENCES "perguntas_checklist"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_auditoria" ADD CONSTRAINT "fk_respostas_auditoria_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "fk_nao_conformidades_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "fk_nao_conformidades_auditorias" FOREIGN KEY ("empresa_id", "auditoria_id") REFERENCES "auditorias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "fk_nao_conformidades_respostas_auditoria" FOREIGN KEY ("empresa_id", "resposta_id") REFERENCES "respostas_auditoria"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "fk_nao_conformidades_usuarios_responsavel" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "fk_nao_conformidades_usuarios_verificador" FOREIGN KEY ("empresa_id", "verificador_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acoes_corretivas" ADD CONSTRAINT "fk_acoes_corretivas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acoes_corretivas" ADD CONSTRAINT "fk_acoes_corretivas_nao_conformidades" FOREIGN KEY ("empresa_id", "nao_conformidade_id") REFERENCES "nao_conformidades"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acoes_corretivas" ADD CONSTRAINT "fk_acoes_corretivas_usuarios" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "convites_externos" ADD CONSTRAINT "fk_convites_externos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "convites_externos" ADD CONSTRAINT "fk_convites_externos_perfis_acesso" FOREIGN KEY ("empresa_id", "perfil_id") REFERENCES "perfis_acesso"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "convites_externos" ADD CONSTRAINT "fk_convites_externos_usuarios" FOREIGN KEY ("empresa_id", "convidado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "compartilhamentos_externos" ADD CONSTRAINT "fk_compartilhamentos_externos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "compartilhamentos_externos" ADD CONSTRAINT "fk_compartilhamentos_externos_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "compartilhamentos_externos" ADD CONSTRAINT "fk_compartilhamentos_externos_perfis_acesso" FOREIGN KEY ("empresa_id", "perfil_id") REFERENCES "perfis_acesso"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "compartilhamentos_externos" ADD CONSTRAINT "fk_compartilhamentos_externos_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "formularios_publicos" ADD CONSTRAINT "fk_formularios_publicos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "formularios_publicos" ADD CONSTRAINT "fk_formularios_publicos_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_formulario_publico" ADD CONSTRAINT "fk_respostas_formulario_publico_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_formulario_publico" ADD CONSTRAINT "fk_respostas_formulario_publico_formularios_publicos" FOREIGN KEY ("empresa_id", "formulario_id") REFERENCES "formularios_publicos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "denuncias" ADD CONSTRAINT "fk_denuncias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "denuncias" ADD CONSTRAINT "fk_denuncias_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
