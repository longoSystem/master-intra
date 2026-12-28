# Massa de testes da Fase 1

Dados fictícios para testar o MasterIntra em banco **local**. Todos os e-mails usam o domínio reservado `teste.invalid`, que não recebe mensagens.

## Como executar

Antes: papéis do banco, migrations e `.env` da raiz completo (ver o Runbook no `README.md` da raiz). Defina `SEED_TEST_PASSWORD` com pelo menos 12 caracteres.

```bash
npm run seed --prefix master-intra-api
npm run seed:test --prefix master-intra-api
```

O script `seed:test` já inclui `--confirm-local`. Rodar de novo não duplica contas nem cenários.

## Senha

Todas as contas usam o valor de `SEED_TEST_PASSWORD`. A senha não está escrita neste arquivo nem no código. Se a variável mudar depois da primeira execução, o seed para com uma mensagem clara, porque as contas existentes mantêm a senha antiga.

## Empresas

| Identificador no login | Estrutura | Limite de unidades |
|---|---|---|
| `empresa-a-teste` | Só a matriz | 1 |
| `empresa-b-teste` | Matriz, Filial Norte e Filial Sul | 3 |

## Contas

As mesmas 15 contas existem nas duas empresas: `<conta>@a.teste.invalid` e `<conta>@b.teste.invalid`.

| Conta | Para testar |
|---|---|
| `diretoria` | Perfil de diretoria; recebe a cópia oculta do CA-01 |
| `admin.geral` | Administração completa da empresa |
| `gestor` | Gestão de equipe |
| `rh` | Recursos humanos; autor do comunicado do CA-01 |
| `comunicacao` | Comunicados, avisos, notícias e enquetes |
| `admin.modulo` | Administra só o módulo de notícias |
| `dpo` | Privacidade e pedidos LGPD |
| `colaborador` | Uso comum, sem administração |
| `externo` | Usuário externo |
| `inativo` | Login recusado |
| `troca.senha` | Troca de senha obrigatória no primeiro acesso |
| `titular.ficha` | Titular de ficha médica |
| `concessao.valida` | Lê a ficha do titular |
| `concessao.revogada` | Concessão revogada: recebe 404 |
| `concessao.expirada` | Concessão expirada: recebe 404 |

No primeiro acesso, cada conta precisa aceitar os termos.

## Cenários de aceite

Criados nas duas empresas pela própria API, com o papel de runtime.

| ID | Registro | Como conferir |
|---|---|---|
| CA-01 | Comunicado `[CA-01] Nova escala de plantão`, prazo de 7 dias | `colaborador` e `gestor` têm pendência; só o autor e a cópia oculta sabem que `diretoria` recebeu |
| CA-04 | `[CA-04] Notícia restrita a Operações` e `[CA-04] Aviso restrito a Operações` | Quem está fora do departamento não encontra em lista, busca ou contador, e o link direto responde 404 |
| CA-05 | `[CA-05] Pesquisa anônima de turno`, com votos de `gestor`, `dpo` e `rh` | O resultado não mostra quem votou; `colaborador` ainda pode votar |
| CA-08 | `[CA-08] Pedido fictício de acesso aos dados`, aberto por `colaborador` | `dpo` vê o protocolo e o prazo |

## Cenários e dados da Fase 2

Criados nas duas empresas (`empresa-a-teste` e `empresa-b-teste`) pelo mesmo `npm run seed:test --prefix master-intra-api`, reutilizando as mesmas 15 contas fictícias (todas usam `SEED_TEST_PASSWORD`, sem senhas gravadas).

| Módulo | Registros fictícios | Como conferir |
|---|---|---|
| Eventos e sorteios | `Encontro de integração` (2 vagas, lista de espera), `Sorteio de livros` (aberto) e `Sorteio de vale-cultura` (realizado) | `colaborador` e `gestor` confirmados; `rh` em espera |
| Galerias | Álbum `Semana de integração` e vídeo `Boas-vindas em vídeo` | Pedido de remoção de `colaborador` pendente para `comunicacao` |
| Requisições (CA-02) | Fluxo `Compra de material (teste)` (superior, diretoria, compras) e requisições em andamento/devolvida | `gestor` aprova/devolve com justificativa |
| Reservas (CA-03) | `Sala de reunião 1 (teste)` e `Veículo compartilhado (teste)` | Disputa de horário e aprovação pelo responsável |
| Agenda | `Reunião de equipe`, `Reunião semanal de Operações` e feriado `Confraternização Universal` | Disponibilidade e convites |
| Ideias | Ideias `Impressão frente e verso por padrão` e `Canecas no lugar de copos descartáveis` | Votos, critérios e avaliação |
| Base de conhecimento | Artigos/manuais da área inicial e perguntas | Sugestões, versões e aprovação |
| Capacitação | Curso com módulo `Fundamentos` e avaliação final (nota mínima 70) | Matrícula, tentativas e certificado público |
| Tarefas | Área `Organização do almoxarifado (teste)` e tarefas (`Inventariar as prateleiras`, `Comprar etiquetas`, etc.) | Quadro Kanban, subtarefas e horas |
| Arquivos | Pastas hierárquicas, `logotipo-ficticio.png` (2 versões) e pasta `Rascunhos antigos` na lixeira | Herança de permissões, busca e restauração |
| Documentos (CA-06) | `Política de uso de equipamentos (teste)` | Abertura obrigatória, assinatura e comprovante |
| Campanhas | Automações `Tempo de casa (teste)` e `Campanhas anuais (teste)` (`Mês da saúde (teste)`) | Pré-visualização e calendário |
| Indicadores | Painel `Adesão mensal (teste)` | Supressão de grupo `< 5` e visão do gestor |
| Integrações | Credencial `Folha de pagamento (teste)` e webhook `Aviso de requisição (teste)` | OAuth2 `client_credentials` e entrega assinada |

CA-07 é da Fase 3 (holerite) e está coberto nos testes automatizados abaixo, sem senhas gravadas.

## Cenários e dados da Fase 3

Coleta de cenários para homologação da Fase 3 (sem senhas gravadas; contas de teste utilizam `SEED_TEST_PASSWORD` quando aplicável):

| Módulo | Cenário / registro fictício | Como conferir |
|---|---|---|
| Holerite Online (`CA-07`) | Importação CSV/XML cifrada em repouso (`AES-256-GCM`) para `colaborador` | Reautenticação em memória obrigatória; acesso de outra conta ou `admin.geral` retorna `404` e gera registro em `logs_auditoria`; ciência e divergência |
| Chat e Reuniões (`CHT`) | Conversa direta e grupo entre `colaborador` e `gestor` + link de reunião `https://` | Mensagens em tempo real via WebSocket (`/api/v1/chat/ws`) com fallback polling; terceiro fora da conversa não vê pelo RLS; auditoria restrita |
| Canais Editoriais (`CAN`) | Postagem no Blog, Hotsite temático, Newsletter com tracking HMAC e playlist de TV | Pixel de abertura e redirecionamento validam HMAC e domínio (sem open redirect); player de TV opera offline via cache local e rejeita conteúdo privado/PII |
| Engajamento (`ENG`) | Stories (24h), reconhecimentos entre pares (máx. 5/mês), classificados (30d) e comunidades | Stories expirados somem automaticamente; 6º reconhecimento no mês é bloqueado; moderação de anúncio |
| Recrutamento (`REC`) | Vaga interna/pública e candidatura interna de `colaborador` | Candidatura interna fica sigilosa ao gestor atual; quadro Kanban operável por teclado; descarte automático de currículos externos após 12 meses |
| Help Desk (`HLP`) | Módulo desligado por padrão por empresa/unidade (`modulos_configuracao`) | Com módulo desligado responde `404` (fail-closed); quando habilitado, controla chamados, SLA e encerramento automático |
| Biblioteca (`BIB`) | Acervo com exemplares, reserva e empréstimo | Bloqueio de novo empréstimo quando o colaborador possui item em atraso; avisos de devolução |
| Auditoria Interna (`AUD`) | Checklist ponderado, plano de ação e não conformidade (NC) | Bloqueio de autoauditoria no próprio departamento e bloqueio de encerramento de NC pelo próprio responsável |
| Extranet e Denúncias (`EXT`) | Conta `externo`, compartilhamento com expiração, Trabalhe Conosco e Canal de Denúncias | `externo` é isolado em `/extranet` (`404` nos módulos internos); denúncia anônima gera protocolo sem sessão nem IP; acesso vencido é revogado pelo job |

## Salvaguardas

- `NODE_ENV=production` aborta antes de qualquer gravação.
- Sem `--confirm-local`, o seed aborta.
- `SEED_TEST_PASSWORD` ausente ou com menos de 12 caracteres aborta.
- O seed não apaga dados.
- Os testes de integração criam empresas próprias e não dependem desta massa.
