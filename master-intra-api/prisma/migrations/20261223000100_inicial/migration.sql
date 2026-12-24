
-- CreateEnum
CREATE TYPE "situacao_empresa" AS ENUM ('ATIVA', 'SUSPENSA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "tipo_unidade" AS ENUM ('MATRIZ', 'FILIAL');

-- CreateEnum
CREATE TYPE "situacao_usuario" AS ENUM ('ATIVO', 'INATIVO', 'BLOQUEADO', 'PRIMEIRO_ACESSO');

-- CreateEnum
CREATE TYPE "tipo_segmento" AS ENUM ('MANUAL', 'REGRA');

-- CreateEnum
CREATE TYPE "codigo_modulo" AS ENUM ('GER', 'AUT', 'INI', 'NOT', 'PER', 'AVI', 'COM', 'CTT', 'ENQ', 'EVE', 'GAL', 'INS', 'NTC', 'CHT', 'CAN', 'AGE', 'BAS', 'CAP', 'REQ', 'RES', 'SOF', 'TAR', 'ARQ', 'HLP', 'BIB', 'AUD', 'SOC', 'ANI', 'IDE', 'ENG', 'HOL', 'DOC', 'REC', 'EST', 'CPA', 'EXT', 'ADM', 'LGP', 'IND', 'API');

-- CreateEnum
CREATE TYPE "area_modulo" AS ENUM ('PLATAFORMA', 'COMUNICACAO', 'PRODUTIVIDADE', 'COLABORACAO', 'RECURSOS_HUMANOS', 'EXTRANET', 'ADMINISTRACAO');

-- CreateEnum
CREATE TYPE "codigo_perfil_acesso" AS ENUM ('COLABORADOR', 'GESTOR', 'COMUNICACAO', 'RH', 'ADMIN_MODULO', 'ADMIN_GERAL', 'DPO', 'DIRETORIA', 'EXTERNO');

-- CreateEnum
CREATE TYPE "acao_permissao" AS ENUM ('VISUALIZAR', 'CRIAR', 'GERENCIAR', 'APROVAR', 'PROPRIOS');

-- CreateEnum
CREATE TYPE "escopo_permissao" AS ENUM ('TODOS', 'EQUIPE', 'AREA', 'PROPRIOS');

-- CreateEnum
CREATE TYPE "tipo_termo" AS ENUM ('TERMOS_USO', 'POLITICA_PRIVACIDADE');

-- CreateEnum
CREATE TYPE "tipo_etiqueta" AS ENUM ('HABILIDADE', 'INTERESSE');

-- CreateEnum
CREATE TYPE "tipo_item_curriculo" AS ENUM ('FORMACAO', 'EXPERIENCIA', 'CURSO_PALESTRA', 'PROJETO', 'INFO_ADICIONAL');

-- CreateEnum
CREATE TYPE "escopo_concessao_ficha" AS ENUM ('FICHA', 'CONTATOS', 'AMBOS');

-- CreateEnum
CREATE TYPE "tipo_conteudo" AS ENUM ('NOTICIA', 'AVISO', 'COMUNICADO', 'ENQUETE', 'PUBLICACAO_SOCIAL', 'PAGINA_INSTITUCIONAL', 'BANNER', 'COMENTARIO');

-- CreateEnum
CREATE TYPE "visibilidade" AS ENUM ('PUBLICO', 'PRIVADO');

-- CreateEnum
CREATE TYPE "criterio_visibilidade" AS ENUM ('UNIDADE', 'DEPARTAMENTO', 'CARGO', 'SEGMENTO');

-- CreateEnum
CREATE TYPE "status_publicacao" AS ENUM ('RASCUNHO', 'AGENDADO', 'PUBLICADO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "tipo_reacao" AS ENUM ('CURTIR', 'AMEI', 'APOIO', 'PARABENS', 'ENGRACADO');

-- CreateEnum
CREATE TYPE "status_antivirus" AS ENUM ('PENDENTE', 'LIMPO', 'INFECTADO', 'ERRO', 'NAO_VERIFICADO');

-- CreateEnum
CREATE TYPE "status_tarefa" AS ENUM ('PENDENTE', 'EM_EXECUCAO', 'CONCLUIDA', 'FALHOU');

-- CreateEnum
CREATE TYPE "canal_notificacao" AS ENUM ('IN_APP', 'EMAIL', 'PUSH');

-- CreateEnum
CREATE TYPE "status_comunicado" AS ENUM ('RASCUNHO', 'AGENDADO', 'EM_ANDAMENTO', 'CONCLUIDO');

-- CreateEnum
CREATE TYPE "papel_destinatario" AS ENUM ('RESPONSAVEL', 'COPIA', 'COPIA_OCULTA');

-- CreateEnum
CREATE TYPE "situacao_destinatario" AS ENUM ('PENDENTE', 'RESPONDIDO', 'RESPONDIDO_FORA_PRAZO', 'DISPENSADO');

-- CreateEnum
CREATE TYPE "motivo_conclusao_comunicado" AS ENUM ('TODOS_RESPONDERAM', 'PRAZO_EXPIRADO', 'MANUAL');

-- CreateEnum
CREATE TYPE "origem_destinatario" AS ENUM ('INDIVIDUAL', 'SEGMENTO', 'DEPARTAMENTO', 'UNIDADE', 'CARGO');

-- CreateEnum
CREATE TYPE "tipo_evento_comunicado" AS ENUM ('CRIADO', 'EDITADO', 'PUBLICADO', 'LIDO', 'RESPONDIDO', 'DISPENSADO', 'CONCLUIDO');

-- CreateEnum
CREATE TYPE "secao_institucional" AS ENUM ('SOBRE', 'MISSAO', 'VISAO', 'VALORES', 'FOTOS');

-- CreateEnum
CREATE TYPE "tipo_enquete" AS ENUM ('ENQUETE', 'QUIZ');

-- CreateEnum
CREATE TYPE "tipo_mensagem_aniversario" AS ENUM ('ANIVERSARIO', 'TEMPO_CASA');

-- CreateEnum
CREATE TYPE "tipo_software" AS ENUM ('SOFTWARE', 'LINK');

-- CreateEnum
CREATE TYPE "base_legal_lgpd" AS ENUM ('CONSENTIMENTO', 'OBRIGACAO_LEGAL', 'EXECUCAO_CONTRATO', 'EXERCICIO_DIREITOS', 'PROTECAO_VIDA', 'TUTELA_SAUDE', 'LEGITIMO_INTERESSE');

-- CreateEnum
CREATE TYPE "tipo_solicitacao_lgpd" AS ENUM ('CONFIRMACAO_TRATAMENTO', 'ACESSO', 'CORRECAO', 'PORTABILIDADE', 'REVOGACAO_CONSENTIMENTO', 'ELIMINACAO');

-- CreateEnum
CREATE TYPE "status_solicitacao_lgpd" AS ENUM ('ABERTA', 'EM_ANALISE', 'ATENDIDA', 'NEGADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "gravidade_incidente" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'CRITICA');

-- CreateEnum
CREATE TYPE "status_incidente_lgpd" AS ENUM ('ABERTO', 'EM_ANALISE', 'COMUNICADO', 'ENCERRADO');

-- CreateTable
CREATE TABLE "modulos" (
    "id" SERIAL NOT NULL,
    "codigo" "codigo_modulo" NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "area" "area_modulo" NOT NULL,
    "fase" SMALLINT NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_modulos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissoes" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(120) NOT NULL,
    "modulo" "codigo_modulo" NOT NULL,
    "recurso" VARCHAR(60) NOT NULL DEFAULT 'GERAL',
    "acao" "acao_permissao" NOT NULL,
    "escopo" "escopo_permissao" NOT NULL,
    "descricao" VARCHAR(255) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_permissoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfis_padrao" (
    "id" SERIAL NOT NULL,
    "codigo" "codigo_perfil_acesso" NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "descricao" VARCHAR(255) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_perfis_padrao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfil_padrao_permissoes" (
    "perfil_padrao_id" INTEGER NOT NULL,
    "permissao_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_perfil_padrao_permissoes" PRIMARY KEY ("perfil_padrao_id","permissao_id")
);

-- CreateTable
CREATE TABLE "bases_legais_padrao" (
    "id" SERIAL NOT NULL,
    "tratamento" VARCHAR(150) NOT NULL,
    "finalidade" VARCHAR(500) NOT NULL,
    "base_legal" "base_legal_lgpd" NOT NULL,
    "dados_tratados" VARCHAR(500) NOT NULL,
    "retencao" VARCHAR(150) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_bases_legais_padrao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "empresas" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(63) NOT NULL,
    "situacao" "situacao_empresa" NOT NULL DEFAULT 'ATIVA',
    "limite_unidades" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_empresas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "empresa_identificadores" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "slug" VARCHAR(63) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_empresa_identificadores" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unidades" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_unidade" NOT NULL,
    "matriz_id" INTEGER,
    "nome" VARCHAR(150) NOT NULL,
    "logradouro" VARCHAR(200),
    "numero" VARCHAR(20),
    "complemento" VARCHAR(100),
    "bairro" VARCHAR(100),
    "cidade" VARCHAR(100),
    "uf" CHAR(2),
    "cep" VARCHAR(8),
    "fuso_horario" VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_unidades" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_unidades" (
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_usuario_unidades" PRIMARY KEY ("empresa_id","usuario_id","unidade_id")
);

-- CreateTable
CREATE TABLE "contadores_empresa" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "chave" VARCHAR(60) NOT NULL,
    "valor" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_contadores_empresa" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departamentos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "sigla" VARCHAR(20),
    "superior_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_departamentos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cargos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "nivel" VARCHAR(60),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_cargos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competencias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_competencias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cargo_competencias" (
    "empresa_id" INTEGER NOT NULL,
    "cargo_id" INTEGER NOT NULL,
    "competencia_id" INTEGER NOT NULL,
    "nivel_esperado" SMALLINT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_cargo_competencias" PRIMARY KEY ("empresa_id","cargo_id","competencia_id")
);

-- CreateTable
CREATE TABLE "segmentos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(500),
    "tipo" "tipo_segmento" NOT NULL,
    "regra" JSONB,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_segmentos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "segmento_membros" (
    "empresa_id" INTEGER NOT NULL,
    "segmento_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_segmento_membros" PRIMARY KEY ("empresa_id","segmento_id","usuario_id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "cpf_cifrado" BYTEA,
    "cpf_hash" CHAR(64),
    "matricula" VARCHAR(40),
    "nascimento" DATE,
    "admissao" DATE,
    "situacao" "situacao_usuario" NOT NULL DEFAULT 'ATIVO',
    "superior_id" INTEGER,
    "unidade_id" INTEGER,
    "departamento_id" INTEGER,
    "cargo_id" INTEGER,
    "ramal" VARCHAR(20),
    "telefone" VARCHAR(20),
    "avatar_chave" VARCHAR(255),
    "externo" BOOLEAN NOT NULL DEFAULT false,
    "anonimizado_em" TIMESTAMPTZ(6),
    "desligado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_usuarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credenciais_usuario" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "senha_hash" VARCHAR(255),
    "exige_troca_senha" BOOLEAN NOT NULL DEFAULT false,
    "senha_alterada_em" TIMESTAMPTZ(6),
    "mfa_segredo_cifrado" BYTEA,
    "mfa_ativo" BOOLEAN NOT NULL DEFAULT false,
    "tentativas_falhas" INTEGER NOT NULL DEFAULT 0,
    "bloqueado_ate" TIMESTAMPTZ(6),
    "ultimo_login_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_credenciais_usuario" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfis_acesso" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "codigo" VARCHAR(60) NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "descricao" VARCHAR(255),
    "sistema" BOOLEAN NOT NULL DEFAULT false,
    "perfil_padrao_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_perfis_acesso" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfil_permissoes" (
    "empresa_id" INTEGER NOT NULL,
    "perfil_id" INTEGER NOT NULL,
    "permissao_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_perfil_permissoes" PRIMARY KEY ("empresa_id","perfil_id","permissao_id")
);

-- CreateTable
CREATE TABLE "usuario_perfis" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "perfil_id" INTEGER NOT NULL,
    "modulo" "codigo_modulo",
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_usuario_perfis" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "refresh_hash" CHAR(64) NOT NULL,
    "familia_id" VARCHAR(64) NOT NULL,
    "dispositivo" VARCHAR(255),
    "ip_hash" CHAR(64),
    "ultimo_uso_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "revogada_em" TIMESTAMPTZ(6),
    "motivo_revogacao" VARCHAR(40),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_sessoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokens_recuperacao_senha" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "usado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_tokens_recuperacao_senha" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "termos_versoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_termo" NOT NULL,
    "versao" INTEGER NOT NULL,
    "titulo" VARCHAR(150) NOT NULL,
    "conteudo_html" TEXT NOT NULL,
    "vigente_desde" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_termos_versoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aceites_termos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "termo_versao_id" INTEGER NOT NULL,
    "ip_hash" CHAR(64),
    "aceito_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_aceites_termos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfil_dados_pessoais" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "apelido" VARCHAR(60),
    "sobre" TEXT,
    "linkedin_url" VARCHAR(255),
    "cidade" VARCHAR(100),
    "uf" CHAR(2),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_perfil_dados_pessoais" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etiquetas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_etiqueta" NOT NULL,
    "nome" VARCHAR(60) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_etiquetas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_etiquetas" (
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "etiqueta_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_usuario_etiquetas" PRIMARY KEY ("empresa_id","usuario_id","etiqueta_id")
);

-- CreateTable
CREATE TABLE "itens_curriculo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "tipo" "tipo_item_curriculo" NOT NULL,
    "dados" JSONB NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_itens_curriculo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fichas_medicas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "dados_cifrados" BYTEA NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_fichas_medicas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contatos_emergencia" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "dados_cifrados" BYTEA NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_contatos_emergencia" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "autorizacoes_ficha_medica" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titular_id" INTEGER NOT NULL,
    "autorizado_id" INTEGER NOT NULL,
    "escopo" "escopo_concessao_ficha" NOT NULL,
    "concedido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expira_em" TIMESTAMPTZ(6),
    "revogado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_autorizacoes_ficha_medica" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preferencias_privacidade" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "exibir_aniversario" BOOLEAN NOT NULL DEFAULT true,
    "exibir_tempo_casa" BOOLEAN NOT NULL DEFAULT true,
    "exibir_telefone" BOOLEAN NOT NULL DEFAULT true,
    "exibir_email" BOOLEAN NOT NULL DEFAULT true,
    "exibir_curriculo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_preferencias_privacidade" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "modulo" "codigo_modulo" NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "icone" VARCHAR(60),
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_categorias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conteudos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_conteudo" NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "resumo" VARCHAR(500),
    "corpo_html" TEXT,
    "autor_id" INTEGER NOT NULL,
    "categoria_id" INTEGER,
    "visibilidade" "visibilidade" NOT NULL DEFAULT 'PUBLICO',
    "status" "status_publicacao" NOT NULL DEFAULT 'RASCUNHO',
    "publicado_em" TIMESTAMPTZ(6),
    "expira_em" TIMESTAMPTZ(6),
    "destaque" BOOLEAN NOT NULL DEFAULT false,
    "imagem_capa_chave" VARCHAR(255),
    "arquivado_em" TIMESTAMPTZ(6),
    "busca" tsvector,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_conteudos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regras_visibilidade" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "recurso_tipo" "tipo_conteudo" NOT NULL,
    "recurso_id" INTEGER NOT NULL,
    "criterio" "criterio_visibilidade" NOT NULL,
    "valor_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_regras_visibilidade" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comentarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "comentario_pai_id" INTEGER,
    "texto" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_comentarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "alvo_tipo" "tipo_conteudo" NOT NULL,
    "alvo_id" INTEGER NOT NULL,
    "tipo" "tipo_reacao" NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_reacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visualizacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "visualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_visualizacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anexos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "recurso_tipo" "tipo_conteudo",
    "recurso_id" INTEGER,
    "enviado_por_id" INTEGER NOT NULL,
    "nome_original" VARCHAR(255) NOT NULL,
    "mime_real" VARCHAR(127) NOT NULL,
    "tamanho_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "chave_armazenamento" VARCHAR(255) NOT NULL,
    "status_antivirus" "status_antivirus" NOT NULL DEFAULT 'PENDENTE',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_anexos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rascunhos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "modulo" "codigo_modulo" NOT NULL,
    "recurso_tipo" VARCHAR(40) NOT NULL,
    "recurso_id" INTEGER,
    "dados" JSONB NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_rascunhos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "logs_auditoria" (
    "id" BIGSERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "ocorrido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ator_id" INTEGER,
    "credencial_api_id" INTEGER,
    "acao" VARCHAR(60) NOT NULL,
    "entidade" VARCHAR(60) NOT NULL,
    "entidade_id" VARCHAR(40),
    "antes_depois" JSONB,
    "ip_hash" CHAR(64),
    "id_requisicao" VARCHAR(64),

    CONSTRAINT "pk_logs_auditoria" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarefas_fila" (
    "id" BIGSERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" VARCHAR(80) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "status_tarefa" NOT NULL DEFAULT 'PENDENTE',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "max_tentativas" INTEGER NOT NULL DEFAULT 5,
    "executar_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "travado_em" TIMESTAMPTZ(6),
    "concluido_em" TIMESTAMPTZ(6),
    "erro" TEXT,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_tarefas_fila" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "modulo" "codigo_modulo" NOT NULL,
    "tipo" VARCHAR(60) NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "link" VARCHAR(500),
    "lida_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_notificacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preferencias_notificacao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "modulo" "codigo_modulo" NOT NULL,
    "canal" "canal_notificacao" NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_preferencias_notificacao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finalidades_comunicado" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_finalidades_comunicado" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunicados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "assunto" VARCHAR(200) NOT NULL,
    "corpo_html" TEXT NOT NULL,
    "finalidade_id" INTEGER NOT NULL,
    "emissor_id" INTEGER NOT NULL,
    "enviado_em" TIMESTAMPTZ(6),
    "limite_retorno" TIMESTAMPTZ(6),
    "status" "status_comunicado" NOT NULL DEFAULT 'RASCUNHO',
    "motivo_conclusao" "motivo_conclusao_comunicado",
    "concluido_em" TIMESTAMPTZ(6),
    "concluido_por_id" INTEGER,
    "exige_posicionamento" BOOLEAN NOT NULL DEFAULT true,
    "avisar_email" BOOLEAN NOT NULL DEFAULT false,
    "arquivado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_comunicados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunicado_destinatarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "comunicado_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "papel" "papel_destinatario" NOT NULL,
    "oculto" BOOLEAN NOT NULL DEFAULT false,
    "situacao" "situacao_destinatario" NOT NULL DEFAULT 'PENDENTE',
    "origem" "origem_destinatario" NOT NULL DEFAULT 'INDIVIDUAL',
    "origem_id" INTEGER,
    "dispensado_em" TIMESTAMPTZ(6),
    "lido_em" TIMESTAMPTZ(6),
    "respondido_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_comunicado_destinatarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunicado_posicionamentos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "comunicado_id" INTEGER NOT NULL,
    "destinatario_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "texto" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_comunicado_posicionamentos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunicado_eventos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "comunicado_id" INTEGER NOT NULL,
    "tipo" "tipo_evento_comunicado" NOT NULL,
    "ator_id" INTEGER,
    "detalhes" JSONB,
    "ocorrido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_comunicado_eventos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avisos_vistos" (
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "visto_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_avisos_vistos" PRIMARY KEY ("empresa_id","conteudo_id","usuario_id")
);

-- CreateTable
CREATE TABLE "noticias_detalhe" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "externa" BOOLEAN NOT NULL DEFAULT false,
    "fonte_nome" VARCHAR(150),
    "fonte_url" VARCHAR(500),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_noticias_detalhe" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paginas_institucionais" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "secao" "secao_institucional" NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_paginas_institucionais" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "banners" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(150) NOT NULL,
    "categoria_id" INTEGER,
    "imagem_chave" VARCHAR(255) NOT NULL,
    "link" VARCHAR(500),
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "inicio_em" TIMESTAMPTZ(6),
    "fim_em" TIMESTAMPTZ(6),
    "exibir_no_login" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_banners" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "publicacoes_sociais" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "midias" JSONB,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_publicacoes_sociais" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "publicacao_mencoes" (
    "empresa_id" INTEGER NOT NULL,
    "publicacao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_publicacao_mencoes" PRIMARY KEY ("empresa_id","publicacao_id","usuario_id")
);

-- CreateTable
CREATE TABLE "mensagens_aniversario" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "remetente_id" INTEGER NOT NULL,
    "destinatario_id" INTEGER NOT NULL,
    "tipo" "tipo_mensagem_aniversario" NOT NULL,
    "ano" SMALLINT NOT NULL,
    "texto" VARCHAR(1000) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_mensagens_aniversario" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquetes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "tipo" "tipo_enquete" NOT NULL,
    "anonima" BOOLEAN NOT NULL DEFAULT false,
    "multipla_escolha" BOOLEAN NOT NULL DEFAULT false,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "fim_em" TIMESTAMPTZ(6),
    "resultado_visivel" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_enquetes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquete_opcoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "enquete_id" INTEGER NOT NULL,
    "texto" VARCHAR(300) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "correta" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_enquete_opcoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquete_participacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "enquete_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "participou_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_enquete_participacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquete_votos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" INTEGER NOT NULL,
    "opcao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER,

    CONSTRAINT "pk_enquete_votos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contatos_externos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "organizacao" VARCHAR(150),
    "cargo" VARCHAR(100),
    "email" VARCHAR(254),
    "telefone" VARCHAR(20),
    "ramal" VARCHAR(20),
    "observacoes" TEXT,
    "chave_duplicidade" VARCHAR(300) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_contatos_externos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contato_etiquetas" (
    "empresa_id" INTEGER NOT NULL,
    "contato_id" INTEGER NOT NULL,
    "nome" VARCHAR(60) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_contato_etiquetas" PRIMARY KEY ("empresa_id","contato_id","nome")
);

-- CreateTable
CREATE TABLE "softwares" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "categoria_id" INTEGER,
    "tipo" "tipo_software" NOT NULL DEFAULT 'SOFTWARE',
    "nome" VARCHAR(120) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "descricao" VARCHAR(500),
    "icone" VARCHAR(60),
    "visibilidade" "visibilidade" NOT NULL DEFAULT 'PUBLICO',
    "acessos" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_softwares" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "software_favoritos" (
    "empresa_id" INTEGER NOT NULL,
    "software_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_software_favoritos" PRIMARY KEY ("empresa_id","software_id","usuario_id")
);

-- CreateTable
CREATE TABLE "bases_legais" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tratamento" VARCHAR(150) NOT NULL,
    "finalidade" VARCHAR(500) NOT NULL,
    "base_legal" "base_legal_lgpd" NOT NULL,
    "dados_tratados" VARCHAR(500) NOT NULL,
    "retencao" VARCHAR(150) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_bases_legais" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consentimentos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "base_legal_id" INTEGER NOT NULL,
    "versao_texto" VARCHAR(20),
    "concedido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revogado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_consentimentos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitacoes_lgpd" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "protocolo" VARCHAR(32) NOT NULL,
    "titular_id" INTEGER NOT NULL,
    "tipo" "tipo_solicitacao_lgpd" NOT NULL,
    "status" "status_solicitacao_lgpd" NOT NULL DEFAULT 'ABERTA',
    "descricao" TEXT,
    "prazo_em" TIMESTAMPTZ(6) NOT NULL,
    "respondida_em" TIMESTAMPTZ(6),
    "resposta" TEXT,
    "responsavel_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_solicitacoes_lgpd" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidentes_lgpd" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" TEXT NOT NULL,
    "gravidade" "gravidade_incidente" NOT NULL,
    "status" "status_incidente_lgpd" NOT NULL DEFAULT 'ABERTO',
    "detectado_em" TIMESTAMPTZ(6) NOT NULL,
    "comunicado_anpd_em" TIMESTAMPTZ(6),
    "encerrado_em" TIMESTAMPTZ(6),
    "registrado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_incidentes_lgpd" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracoes_sistema" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome_exibicao" VARCHAR(100) NOT NULL,
    "logo_chave" VARCHAR(255),
    "cor_primaria" CHAR(7) NOT NULL,
    "cor_destaque" CHAR(7) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_configuracoes_sistema" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modulos_configuracao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "codigo" "codigo_modulo" NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "cor" CHAR(7) NOT NULL,
    "icone" VARCHAR(60) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "rotulo" VARCHAR(60) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_modulos_configuracao" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_modulos_codigo" ON "modulos"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_permissoes_codigo" ON "permissoes"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_permissoes_modulo_recurso_acao_escopo" ON "permissoes"("modulo", "recurso", "acao", "escopo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_perfis_padrao_codigo" ON "perfis_padrao"("codigo");

-- CreateIndex
CREATE INDEX "idx_perfil_padrao_permissoes_permissao_id" ON "perfil_padrao_permissoes"("permissao_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_bases_legais_padrao_tratamento" ON "bases_legais_padrao"("tratamento");

-- CreateIndex
CREATE UNIQUE INDEX "uq_empresas_slug" ON "empresas"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_empresa_identificadores_slug" ON "empresa_identificadores"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_empresa_identificadores_empresa_id_id" ON "empresa_identificadores"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_unidades_empresa_id_matriz_id" ON "unidades"("empresa_id", "matriz_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_unidades_empresa_id_id" ON "unidades"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_unidades_empresa_id_nome" ON "unidades"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_usuario_unidades_empresa_id_unidade_id" ON "usuario_unidades"("empresa_id", "unidade_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_contadores_empresa_empresa_id_id" ON "contadores_empresa"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_contadores_empresa_empresa_id_chave" ON "contadores_empresa"("empresa_id", "chave");

-- CreateIndex
CREATE INDEX "idx_departamentos_empresa_id_superior_id" ON "departamentos"("empresa_id", "superior_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_departamentos_empresa_id_id" ON "departamentos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_departamentos_empresa_id_nome" ON "departamentos"("empresa_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cargos_empresa_id_id" ON "cargos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cargos_empresa_id_nome" ON "cargos"("empresa_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "uq_competencias_empresa_id_id" ON "competencias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_competencias_empresa_id_nome" ON "competencias"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_cargo_competencias_empresa_id_competencia_id" ON "cargo_competencias"("empresa_id", "competencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_segmentos_empresa_id_id" ON "segmentos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_segmentos_empresa_id_nome" ON "segmentos"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_segmento_membros_empresa_id_usuario_id" ON "segmento_membros"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_usuarios_empresa_id_departamento_id" ON "usuarios"("empresa_id", "departamento_id");

-- CreateIndex
CREATE INDEX "idx_usuarios_empresa_id_unidade_id" ON "usuarios"("empresa_id", "unidade_id");

-- CreateIndex
CREATE INDEX "idx_usuarios_empresa_id_superior_id" ON "usuarios"("empresa_id", "superior_id");

-- CreateIndex
CREATE INDEX "idx_usuarios_empresa_id_cargo_id" ON "usuarios"("empresa_id", "cargo_id");

-- CreateIndex
CREATE INDEX "idx_usuarios_empresa_id_situacao" ON "usuarios"("empresa_id", "situacao");

-- CreateIndex
CREATE INDEX "idx_usuarios_nome_trgm" ON "usuarios" USING GIN ("nome" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "uq_usuarios_empresa_id_id" ON "usuarios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_usuarios_empresa_id_email" ON "usuarios"("empresa_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "uq_usuarios_empresa_id_cpf_hash" ON "usuarios"("empresa_id", "cpf_hash");

-- CreateIndex
CREATE UNIQUE INDEX "uq_usuarios_empresa_id_matricula" ON "usuarios"("empresa_id", "matricula");

-- CreateIndex
CREATE UNIQUE INDEX "uq_credenciais_usuario_empresa_id_id" ON "credenciais_usuario"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_credenciais_usuario_empresa_id_usuario_id" ON "credenciais_usuario"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_perfis_acesso_empresa_id_id" ON "perfis_acesso"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_perfis_acesso_empresa_id_codigo" ON "perfis_acesso"("empresa_id", "codigo");

-- CreateIndex
CREATE INDEX "idx_perfil_permissoes_permissao_id" ON "perfil_permissoes"("permissao_id");

-- CreateIndex
CREATE INDEX "idx_usuario_perfis_empresa_id_usuario_id" ON "usuario_perfis"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_usuario_perfis_empresa_id_perfil_id" ON "usuario_perfis"("empresa_id", "perfil_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_usuario_perfis_empresa_id_id" ON "usuario_perfis"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sessoes_refresh_hash" ON "sessoes"("refresh_hash");

-- CreateIndex
CREATE INDEX "idx_sessoes_empresa_id_usuario_id" ON "sessoes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_sessoes_empresa_id_familia_id" ON "sessoes"("empresa_id", "familia_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sessoes_empresa_id_id" ON "sessoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tokens_recuperacao_senha_token_hash" ON "tokens_recuperacao_senha"("token_hash");

-- CreateIndex
CREATE INDEX "idx_tokens_recuperacao_senha_empresa_id_usuario_id" ON "tokens_recuperacao_senha"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tokens_recuperacao_senha_empresa_id_id" ON "tokens_recuperacao_senha"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_termos_versoes_empresa_id_id" ON "termos_versoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_termos_versoes_empresa_id_tipo_versao" ON "termos_versoes"("empresa_id", "tipo", "versao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_aceites_termos_empresa_id_id" ON "aceites_termos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_aceites_termos_empresa_id_usuario_id_termo_versao_id" ON "aceites_termos"("empresa_id", "usuario_id", "termo_versao_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_perfil_dados_pessoais_empresa_id_id" ON "perfil_dados_pessoais"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_perfil_dados_pessoais_empresa_id_usuario_id" ON "perfil_dados_pessoais"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etiquetas_empresa_id_id" ON "etiquetas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etiquetas_empresa_id_tipo_nome" ON "etiquetas"("empresa_id", "tipo", "nome");

-- CreateIndex
CREATE INDEX "idx_usuario_etiquetas_empresa_id_etiqueta_id" ON "usuario_etiquetas"("empresa_id", "etiqueta_id");

-- CreateIndex
CREATE INDEX "idx_itens_curriculo_empresa_id_usuario_id" ON "itens_curriculo"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_itens_curriculo_empresa_id_id" ON "itens_curriculo"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_fichas_medicas_empresa_id_id" ON "fichas_medicas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_fichas_medicas_empresa_id_usuario_id" ON "fichas_medicas"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_contatos_emergencia_empresa_id_usuario_id" ON "contatos_emergencia"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_contatos_emergencia_empresa_id_id" ON "contatos_emergencia"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_autorizacoes_ficha_medica_empresa_id_titular_id" ON "autorizacoes_ficha_medica"("empresa_id", "titular_id");

-- CreateIndex
CREATE INDEX "idx_autorizacoes_ficha_medica_empresa_id_autorizado_id" ON "autorizacoes_ficha_medica"("empresa_id", "autorizado_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_autorizacoes_ficha_medica_empresa_id_id" ON "autorizacoes_ficha_medica"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_preferencias_privacidade_empresa_id_id" ON "preferencias_privacidade"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_preferencias_privacidade_empresa_id_usuario_id" ON "preferencias_privacidade"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_categorias_empresa_id_id" ON "categorias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_categorias_empresa_id_modulo_nome" ON "categorias"("empresa_id", "modulo", "nome");

-- CreateIndex
CREATE INDEX "idx_conteudos_empresa_id_tipo_status_publicado_em" ON "conteudos"("empresa_id", "tipo", "status", "publicado_em");

-- CreateIndex
CREATE INDEX "idx_conteudos_empresa_id_autor_id" ON "conteudos"("empresa_id", "autor_id");

-- CreateIndex
CREATE INDEX "idx_conteudos_empresa_id_categoria_id" ON "conteudos"("empresa_id", "categoria_id");

-- CreateIndex
CREATE INDEX "idx_conteudos_titulo_trgm" ON "conteudos" USING GIN ("titulo" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "uq_conteudos_empresa_id_id" ON "conteudos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_regras_visibilidade_empresa_id_criterio_valor_id" ON "regras_visibilidade"("empresa_id", "criterio", "valor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_regras_visibilidade_empresa_id_id" ON "regras_visibilidade"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_regras_visibilidade_recurso_criterio_valor" ON "regras_visibilidade"("empresa_id", "recurso_tipo", "recurso_id", "criterio", "valor_id");

-- CreateIndex
CREATE INDEX "idx_comentarios_empresa_id_conteudo_id_criado_em" ON "comentarios"("empresa_id", "conteudo_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comentarios_empresa_id_id" ON "comentarios"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_reacoes_empresa_id_alvo_tipo_alvo_id" ON "reacoes"("empresa_id", "alvo_tipo", "alvo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reacoes_empresa_id_id" ON "reacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reacoes_empresa_id_usuario_id_alvo_tipo_alvo_id" ON "reacoes"("empresa_id", "usuario_id", "alvo_tipo", "alvo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_visualizacoes_empresa_id_id" ON "visualizacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_visualizacoes_empresa_id_conteudo_id_usuario_id" ON "visualizacoes"("empresa_id", "conteudo_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_anexos_chave_armazenamento" ON "anexos"("chave_armazenamento");

-- CreateIndex
CREATE INDEX "idx_anexos_empresa_id_recurso_tipo_recurso_id" ON "anexos"("empresa_id", "recurso_tipo", "recurso_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_anexos_empresa_id_id" ON "anexos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_rascunhos_empresa_id_usuario_id_modulo" ON "rascunhos"("empresa_id", "usuario_id", "modulo");

-- CreateIndex
CREATE UNIQUE INDEX "uq_rascunhos_empresa_id_id" ON "rascunhos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_logs_auditoria_empresa_id_ocorrido_em" ON "logs_auditoria"("empresa_id", "ocorrido_em");

-- CreateIndex
CREATE INDEX "idx_logs_auditoria_empresa_id_entidade_entidade_id" ON "logs_auditoria"("empresa_id", "entidade", "entidade_id");

-- CreateIndex
CREATE INDEX "idx_logs_auditoria_empresa_id_ator_id" ON "logs_auditoria"("empresa_id", "ator_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_logs_auditoria_empresa_id_id" ON "logs_auditoria"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_tarefas_fila_empresa_id_status_executar_em" ON "tarefas_fila"("empresa_id", "status", "executar_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tarefas_fila_empresa_id_id" ON "tarefas_fila"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_notificacoes_empresa_id_usuario_id_lida_em_criado_em" ON "notificacoes"("empresa_id", "usuario_id", "lida_em", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_notificacoes_empresa_id_id" ON "notificacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_preferencias_notificacao_empresa_id_id" ON "preferencias_notificacao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_preferencias_notificacao_usuario_modulo_canal" ON "preferencias_notificacao"("empresa_id", "usuario_id", "modulo", "canal");

-- CreateIndex
CREATE UNIQUE INDEX "uq_finalidades_comunicado_empresa_id_id" ON "finalidades_comunicado"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_finalidades_comunicado_empresa_id_nome" ON "finalidades_comunicado"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_comunicados_empresa_id_status_limite_retorno" ON "comunicados"("empresa_id", "status", "limite_retorno");

-- CreateIndex
CREATE INDEX "idx_comunicados_empresa_id_emissor_id" ON "comunicados"("empresa_id", "emissor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunicados_empresa_id_id" ON "comunicados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunicados_empresa_id_numero" ON "comunicados"("empresa_id", "numero");

-- CreateIndex
CREATE INDEX "idx_comunicado_destinatarios_empresa_id_usuario_id_situacao" ON "comunicado_destinatarios"("empresa_id", "usuario_id", "situacao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunicado_destinatarios_empresa_id_id" ON "comunicado_destinatarios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunicado_destinatarios_comunicado_id_usuario_id" ON "comunicado_destinatarios"("comunicado_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_comunicado_posicionamentos_empresa_id_comunicado_id" ON "comunicado_posicionamentos"("empresa_id", "comunicado_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunicado_posicionamentos_empresa_id_id" ON "comunicado_posicionamentos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_comunicado_eventos_empresa_id_comunicado_id_ocorrido_em" ON "comunicado_eventos"("empresa_id", "comunicado_id", "ocorrido_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comunicado_eventos_empresa_id_id" ON "comunicado_eventos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_avisos_vistos_empresa_id_usuario_id" ON "avisos_vistos"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_noticias_detalhe_empresa_id_id" ON "noticias_detalhe"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_noticias_detalhe_empresa_id_conteudo_id" ON "noticias_detalhe"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_paginas_institucionais_empresa_id_secao_ordem" ON "paginas_institucionais"("empresa_id", "secao", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_paginas_institucionais_empresa_id_id" ON "paginas_institucionais"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_paginas_institucionais_empresa_id_conteudo_id" ON "paginas_institucionais"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_banners_empresa_id_exibir_no_login_ordem" ON "banners"("empresa_id", "exibir_no_login", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_banners_empresa_id_id" ON "banners"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_publicacoes_sociais_empresa_id_id" ON "publicacoes_sociais"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_publicacoes_sociais_empresa_id_conteudo_id" ON "publicacoes_sociais"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_publicacao_mencoes_empresa_id_usuario_id" ON "publicacao_mencoes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_mensagens_aniversario_empresa_id_destinatario_id_ano" ON "mensagens_aniversario"("empresa_id", "destinatario_id", "ano");

-- CreateIndex
CREATE UNIQUE INDEX "uq_mensagens_aniversario_empresa_id_id" ON "mensagens_aniversario"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enquetes_empresa_id_id" ON "enquetes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enquetes_empresa_id_conteudo_id" ON "enquetes"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_enquete_opcoes_empresa_id_enquete_id" ON "enquete_opcoes"("empresa_id", "enquete_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enquete_opcoes_empresa_id_id" ON "enquete_opcoes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_enquete_participacoes_empresa_id_usuario_id" ON "enquete_participacoes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enquete_participacoes_empresa_id_id" ON "enquete_participacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enquete_participacoes_enquete_id_usuario_id" ON "enquete_participacoes"("enquete_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_enquete_votos_empresa_id_opcao_id" ON "enquete_votos"("empresa_id", "opcao_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_enquete_votos_empresa_id_id" ON "enquete_votos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_contatos_externos_empresa_id_chave_duplicidade" ON "contatos_externos"("empresa_id", "chave_duplicidade");

-- CreateIndex
CREATE INDEX "idx_contatos_externos_nome_trgm" ON "contatos_externos" USING GIN ("nome" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "idx_contatos_externos_organizacao_trgm" ON "contatos_externos" USING GIN ("organizacao" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "uq_contatos_externos_empresa_id_id" ON "contatos_externos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_softwares_empresa_id_categoria_id" ON "softwares"("empresa_id", "categoria_id");

-- CreateIndex
CREATE INDEX "idx_softwares_nome_trgm" ON "softwares" USING GIN ("nome" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "uq_softwares_empresa_id_id" ON "softwares"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_software_favoritos_empresa_id_usuario_id" ON "software_favoritos"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_bases_legais_empresa_id_id" ON "bases_legais"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_bases_legais_empresa_id_tratamento" ON "bases_legais"("empresa_id", "tratamento");

-- CreateIndex
CREATE INDEX "idx_consentimentos_empresa_id_usuario_id" ON "consentimentos"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_consentimentos_empresa_id_id" ON "consentimentos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_solicitacoes_lgpd_protocolo" ON "solicitacoes_lgpd"("protocolo");

-- CreateIndex
CREATE INDEX "idx_solicitacoes_lgpd_empresa_id_status_prazo_em" ON "solicitacoes_lgpd"("empresa_id", "status", "prazo_em");

-- CreateIndex
CREATE INDEX "idx_solicitacoes_lgpd_empresa_id_titular_id" ON "solicitacoes_lgpd"("empresa_id", "titular_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_solicitacoes_lgpd_empresa_id_id" ON "solicitacoes_lgpd"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_incidentes_lgpd_empresa_id_status" ON "incidentes_lgpd"("empresa_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_incidentes_lgpd_empresa_id_id" ON "incidentes_lgpd"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_configuracoes_sistema_empresa_id" ON "configuracoes_sistema"("empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_configuracoes_sistema_empresa_id_id" ON "configuracoes_sistema"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_modulos_configuracao_empresa_id_id" ON "modulos_configuracao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_modulos_configuracao_empresa_id_codigo" ON "modulos_configuracao"("empresa_id", "codigo");

-- AddForeignKey
ALTER TABLE "perfil_padrao_permissoes" ADD CONSTRAINT "fk_perfil_padrao_permissoes_perfis_padrao" FOREIGN KEY ("perfil_padrao_id") REFERENCES "perfis_padrao"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfil_padrao_permissoes" ADD CONSTRAINT "fk_perfil_padrao_permissoes_permissoes" FOREIGN KEY ("permissao_id") REFERENCES "permissoes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "empresa_identificadores" ADD CONSTRAINT "fk_empresa_identificadores_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "unidades" ADD CONSTRAINT "fk_unidades_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "unidades" ADD CONSTRAINT "fk_unidades_unidades_matriz_id" FOREIGN KEY ("empresa_id", "matriz_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_unidades" ADD CONSTRAINT "fk_usuario_unidades_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_unidades" ADD CONSTRAINT "fk_usuario_unidades_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_unidades" ADD CONSTRAINT "fk_usuario_unidades_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contadores_empresa" ADD CONSTRAINT "fk_contadores_empresa_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departamentos" ADD CONSTRAINT "fk_departamentos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departamentos" ADD CONSTRAINT "fk_departamentos_departamentos_superior_id" FOREIGN KEY ("empresa_id", "superior_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cargos" ADD CONSTRAINT "fk_cargos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "competencias" ADD CONSTRAINT "fk_competencias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cargo_competencias" ADD CONSTRAINT "fk_cargo_competencias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cargo_competencias" ADD CONSTRAINT "fk_cargo_competencias_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cargo_competencias" ADD CONSTRAINT "fk_cargo_competencias_competencias" FOREIGN KEY ("empresa_id", "competencia_id") REFERENCES "competencias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "segmentos" ADD CONSTRAINT "fk_segmentos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "segmento_membros" ADD CONSTRAINT "fk_segmento_membros_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "segmento_membros" ADD CONSTRAINT "fk_segmento_membros_segmentos" FOREIGN KEY ("empresa_id", "segmento_id") REFERENCES "segmentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "segmento_membros" ADD CONSTRAINT "fk_segmento_membros_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuarios_usuarios_superior_id" FOREIGN KEY ("empresa_id", "superior_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuarios_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuarios_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuarios_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "credenciais_usuario" ADD CONSTRAINT "fk_credenciais_usuario_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "credenciais_usuario" ADD CONSTRAINT "fk_credenciais_usuario_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfis_acesso" ADD CONSTRAINT "fk_perfis_acesso_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfis_acesso" ADD CONSTRAINT "fk_perfis_acesso_perfis_padrao" FOREIGN KEY ("perfil_padrao_id") REFERENCES "perfis_padrao"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfil_permissoes" ADD CONSTRAINT "fk_perfil_permissoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfil_permissoes" ADD CONSTRAINT "fk_perfil_permissoes_perfis_acesso" FOREIGN KEY ("empresa_id", "perfil_id") REFERENCES "perfis_acesso"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfil_permissoes" ADD CONSTRAINT "fk_perfil_permissoes_permissoes" FOREIGN KEY ("permissao_id") REFERENCES "permissoes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_perfis" ADD CONSTRAINT "fk_usuario_perfis_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_perfis" ADD CONSTRAINT "fk_usuario_perfis_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_perfis" ADD CONSTRAINT "fk_usuario_perfis_perfis_acesso" FOREIGN KEY ("empresa_id", "perfil_id") REFERENCES "perfis_acesso"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sessoes" ADD CONSTRAINT "fk_sessoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sessoes" ADD CONSTRAINT "fk_sessoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tokens_recuperacao_senha" ADD CONSTRAINT "fk_tokens_recuperacao_senha_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tokens_recuperacao_senha" ADD CONSTRAINT "fk_tokens_recuperacao_senha_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "termos_versoes" ADD CONSTRAINT "fk_termos_versoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "aceites_termos" ADD CONSTRAINT "fk_aceites_termos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "aceites_termos" ADD CONSTRAINT "fk_aceites_termos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "aceites_termos" ADD CONSTRAINT "fk_aceites_termos_termos_versoes" FOREIGN KEY ("empresa_id", "termo_versao_id") REFERENCES "termos_versoes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfil_dados_pessoais" ADD CONSTRAINT "fk_perfil_dados_pessoais_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "perfil_dados_pessoais" ADD CONSTRAINT "fk_perfil_dados_pessoais_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etiquetas" ADD CONSTRAINT "fk_etiquetas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_etiquetas" ADD CONSTRAINT "fk_usuario_etiquetas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_etiquetas" ADD CONSTRAINT "fk_usuario_etiquetas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "usuario_etiquetas" ADD CONSTRAINT "fk_usuario_etiquetas_etiquetas" FOREIGN KEY ("empresa_id", "etiqueta_id") REFERENCES "etiquetas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_curriculo" ADD CONSTRAINT "fk_itens_curriculo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_curriculo" ADD CONSTRAINT "fk_itens_curriculo_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fichas_medicas" ADD CONSTRAINT "fk_fichas_medicas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fichas_medicas" ADD CONSTRAINT "fk_fichas_medicas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contatos_emergencia" ADD CONSTRAINT "fk_contatos_emergencia_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contatos_emergencia" ADD CONSTRAINT "fk_contatos_emergencia_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "autorizacoes_ficha_medica" ADD CONSTRAINT "fk_autorizacoes_ficha_medica_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "autorizacoes_ficha_medica" ADD CONSTRAINT "fk_autorizacoes_ficha_medica_usuarios_titular_id" FOREIGN KEY ("empresa_id", "titular_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "autorizacoes_ficha_medica" ADD CONSTRAINT "fk_autorizacoes_ficha_medica_usuarios_autorizado_id" FOREIGN KEY ("empresa_id", "autorizado_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "preferencias_privacidade" ADD CONSTRAINT "fk_preferencias_privacidade_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "preferencias_privacidade" ADD CONSTRAINT "fk_preferencias_privacidade_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "categorias" ADD CONSTRAINT "fk_categorias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conteudos" ADD CONSTRAINT "fk_conteudos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conteudos" ADD CONSTRAINT "fk_conteudos_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "conteudos" ADD CONSTRAINT "fk_conteudos_categorias" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regras_visibilidade" ADD CONSTRAINT "fk_regras_visibilidade_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comentarios" ADD CONSTRAINT "fk_comentarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comentarios" ADD CONSTRAINT "fk_comentarios_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comentarios" ADD CONSTRAINT "fk_comentarios_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comentarios" ADD CONSTRAINT "fk_comentarios_comentarios_comentario_pai_id" FOREIGN KEY ("empresa_id", "comentario_pai_id") REFERENCES "comentarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reacoes" ADD CONSTRAINT "fk_reacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reacoes" ADD CONSTRAINT "fk_reacoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "visualizacoes" ADD CONSTRAINT "fk_visualizacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "visualizacoes" ADD CONSTRAINT "fk_visualizacoes_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "visualizacoes" ADD CONSTRAINT "fk_visualizacoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "fk_anexos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "fk_anexos_usuarios" FOREIGN KEY ("empresa_id", "enviado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rascunhos" ADD CONSTRAINT "fk_rascunhos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rascunhos" ADD CONSTRAINT "fk_rascunhos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "logs_auditoria" ADD CONSTRAINT "fk_logs_auditoria_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "logs_auditoria" ADD CONSTRAINT "fk_logs_auditoria_usuarios" FOREIGN KEY ("empresa_id", "ator_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefas_fila" ADD CONSTRAINT "fk_tarefas_fila_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "fk_notificacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "fk_notificacoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "preferencias_notificacao" ADD CONSTRAINT "fk_preferencias_notificacao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "preferencias_notificacao" ADD CONSTRAINT "fk_preferencias_notificacao_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "finalidades_comunicado" ADD CONSTRAINT "fk_finalidades_comunicado_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicados" ADD CONSTRAINT "fk_comunicados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicados" ADD CONSTRAINT "fk_comunicados_finalidades_comunicado" FOREIGN KEY ("empresa_id", "finalidade_id") REFERENCES "finalidades_comunicado"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicados" ADD CONSTRAINT "fk_comunicados_usuarios_emissor_id" FOREIGN KEY ("empresa_id", "emissor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicados" ADD CONSTRAINT "fk_comunicados_usuarios_concluido_por_id" FOREIGN KEY ("empresa_id", "concluido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_destinatarios" ADD CONSTRAINT "fk_comunicado_destinatarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_destinatarios" ADD CONSTRAINT "fk_comunicado_destinatarios_comunicados" FOREIGN KEY ("empresa_id", "comunicado_id") REFERENCES "comunicados"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_destinatarios" ADD CONSTRAINT "fk_comunicado_destinatarios_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_posicionamentos" ADD CONSTRAINT "fk_comunicado_posicionamentos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_posicionamentos" ADD CONSTRAINT "fk_comunicado_posicionamentos_comunicados" FOREIGN KEY ("empresa_id", "comunicado_id") REFERENCES "comunicados"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_posicionamentos" ADD CONSTRAINT "fk_comunicado_posicionamentos_comunicado_destinatarios" FOREIGN KEY ("empresa_id", "destinatario_id") REFERENCES "comunicado_destinatarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_posicionamentos" ADD CONSTRAINT "fk_comunicado_posicionamentos_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_eventos" ADD CONSTRAINT "fk_comunicado_eventos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_eventos" ADD CONSTRAINT "fk_comunicado_eventos_comunicados" FOREIGN KEY ("empresa_id", "comunicado_id") REFERENCES "comunicados"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "comunicado_eventos" ADD CONSTRAINT "fk_comunicado_eventos_usuarios" FOREIGN KEY ("empresa_id", "ator_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avisos_vistos" ADD CONSTRAINT "fk_avisos_vistos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avisos_vistos" ADD CONSTRAINT "fk_avisos_vistos_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avisos_vistos" ADD CONSTRAINT "fk_avisos_vistos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "noticias_detalhe" ADD CONSTRAINT "fk_noticias_detalhe_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "noticias_detalhe" ADD CONSTRAINT "fk_noticias_detalhe_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "paginas_institucionais" ADD CONSTRAINT "fk_paginas_institucionais_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "paginas_institucionais" ADD CONSTRAINT "fk_paginas_institucionais_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "banners" ADD CONSTRAINT "fk_banners_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "banners" ADD CONSTRAINT "fk_banners_categorias" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_sociais" ADD CONSTRAINT "fk_publicacoes_sociais_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_sociais" ADD CONSTRAINT "fk_publicacoes_sociais_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacao_mencoes" ADD CONSTRAINT "fk_publicacao_mencoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacao_mencoes" ADD CONSTRAINT "fk_publicacao_mencoes_publicacoes_sociais" FOREIGN KEY ("empresa_id", "publicacao_id") REFERENCES "publicacoes_sociais"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacao_mencoes" ADD CONSTRAINT "fk_publicacao_mencoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens_aniversario" ADD CONSTRAINT "fk_mensagens_aniversario_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens_aniversario" ADD CONSTRAINT "fk_mensagens_aniversario_usuarios_remetente_id" FOREIGN KEY ("empresa_id", "remetente_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mensagens_aniversario" ADD CONSTRAINT "fk_mensagens_aniversario_usuarios_destinatario_id" FOREIGN KEY ("empresa_id", "destinatario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquetes" ADD CONSTRAINT "fk_enquetes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquetes" ADD CONSTRAINT "fk_enquetes_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_opcoes" ADD CONSTRAINT "fk_enquete_opcoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_opcoes" ADD CONSTRAINT "fk_enquete_opcoes_enquetes" FOREIGN KEY ("empresa_id", "enquete_id") REFERENCES "enquetes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_participacoes" ADD CONSTRAINT "fk_enquete_participacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_participacoes" ADD CONSTRAINT "fk_enquete_participacoes_enquetes" FOREIGN KEY ("empresa_id", "enquete_id") REFERENCES "enquetes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_participacoes" ADD CONSTRAINT "fk_enquete_participacoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_votos" ADD CONSTRAINT "fk_enquete_votos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_votos" ADD CONSTRAINT "fk_enquete_votos_enquete_opcoes" FOREIGN KEY ("empresa_id", "opcao_id") REFERENCES "enquete_opcoes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enquete_votos" ADD CONSTRAINT "fk_enquete_votos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contatos_externos" ADD CONSTRAINT "fk_contatos_externos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contato_etiquetas" ADD CONSTRAINT "fk_contato_etiquetas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contato_etiquetas" ADD CONSTRAINT "fk_contato_etiquetas_contatos_externos" FOREIGN KEY ("empresa_id", "contato_id") REFERENCES "contatos_externos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "softwares" ADD CONSTRAINT "fk_softwares_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "softwares" ADD CONSTRAINT "fk_softwares_categorias" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "software_favoritos" ADD CONSTRAINT "fk_software_favoritos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "software_favoritos" ADD CONSTRAINT "fk_software_favoritos_softwares" FOREIGN KEY ("empresa_id", "software_id") REFERENCES "softwares"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "software_favoritos" ADD CONSTRAINT "fk_software_favoritos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bases_legais" ADD CONSTRAINT "fk_bases_legais_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "consentimentos" ADD CONSTRAINT "fk_consentimentos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "consentimentos" ADD CONSTRAINT "fk_consentimentos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "consentimentos" ADD CONSTRAINT "fk_consentimentos_bases_legais" FOREIGN KEY ("empresa_id", "base_legal_id") REFERENCES "bases_legais"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "solicitacoes_lgpd" ADD CONSTRAINT "fk_solicitacoes_lgpd_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "solicitacoes_lgpd" ADD CONSTRAINT "fk_solicitacoes_lgpd_usuarios_titular_id" FOREIGN KEY ("empresa_id", "titular_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "solicitacoes_lgpd" ADD CONSTRAINT "fk_solicitacoes_lgpd_usuarios_responsavel_id" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "incidentes_lgpd" ADD CONSTRAINT "fk_incidentes_lgpd_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "incidentes_lgpd" ADD CONSTRAINT "fk_incidentes_lgpd_usuarios" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "configuracoes_sistema" ADD CONSTRAINT "fk_configuracoes_sistema_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "modulos_configuracao" ADD CONSTRAINT "fk_modulos_configuracao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "modulos_configuracao" ADD CONSTRAINT "fk_modulos_configuracao_modulos" FOREIGN KEY ("codigo") REFERENCES "modulos"("codigo") ON DELETE RESTRICT ON UPDATE RESTRICT;
