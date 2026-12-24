# MasterIntra: Documento de Requisitos do Sistema

| | |
|---|---|
| **Projeto** | MasterIntra, intranet e rede social corporativa |
| **Versão** | 1.0 |
| **Data** | 22/12/2026 |
| **Solicitante** | Juliano Wick |
| **Situação** | Para validação |
| **Referência funcional** | VivaIntra (91 capturas de tela e site público) |
| **Conteúdo** | 40 módulos, 425 requisitos funcionais, 124 regras de negócio, 54 requisitos não funcionais e 59 diagramas |

> Os diagramas usam a sintaxe Mermaid, exibida automaticamente no GitHub, no GitLab e no VS Code (com extensão de Mermaid, se necessário).

## Sumário

- [1. Introdução](#1-introdução)
- [2. Escopo](#2-escopo)
- [3. Usuários e permissões](#3-usuários-e-permissões)
- [4. Visão geral da solução](#4-visão-geral-da-solução)
- [5. Requisitos funcionais por módulo](#5-requisitos-funcionais-por-módulo)
  - [5.1 Plataforma](#51-plataforma)
    - [5.1.1 Padrões comuns a todos os módulos (GER)](#511-padrões-comuns-a-todos-os-módulos-ger)
    - [5.1.2 Autenticação e acesso (AUT)](#512-autenticação-e-acesso-aut)
    - [5.1.3 Página inicial e navegação (INI)](#513-página-inicial-e-navegação-ini)
    - [5.1.4 Notificações (NOT)](#514-notificações-not)
    - [5.1.5 Meu Perfil (PER)](#515-meu-perfil-per)
  - [5.2 Comunicação](#52-comunicação)
    - [5.2.1 Avisos (AVI)](#521-avisos-avi)
    - [5.2.2 Comunicado Interno (COM)](#522-comunicado-interno-com)
    - [5.2.3 Contatos e Ramais (CTT)](#523-contatos-e-ramais-ctt)
    - [5.2.4 Enquetes e Quiz (ENQ)](#524-enquetes-e-quiz-enq)
    - [5.2.5 Eventos e Sorteios (EVE)](#525-eventos-e-sorteios-eve)
    - [5.2.6 Galerias (GAL)](#526-galerias-gal)
    - [5.2.7 Institucional (INS)](#527-institucional-ins)
    - [5.2.8 Notícias (NTC)](#528-notícias-ntc)
    - [5.2.9 Chat e reuniões online (CHT)](#529-chat-e-reuniões-online-cht)
    - [5.2.10 Canais editoriais: blog, banners, hotsite, newsletter e TV corporativa (CAN)](#5210-canais-editoriais-blog-banners-hotsite-newsletter-e-tv-corporativa-can)
  - [5.3 Produtividade](#53-produtividade)
    - [5.3.1 Agenda (AGE)](#531-agenda-age)
    - [5.3.2 Base de Conhecimento (BAS)](#532-base-de-conhecimento-bas)
    - [5.3.3 Capacitação e Universidade Corporativa (CAP)](#533-capacitação-e-universidade-corporativa-cap)
    - [5.3.4 Requisições (fluxos de trabalho) (REQ)](#534-requisições-fluxos-de-trabalho-req)
    - [5.3.5 Reserva de Recursos (RES)](#535-reserva-de-recursos-res)
    - [5.3.6 Softwares e links úteis (SOF)](#536-softwares-e-links-úteis-sof)
    - [5.3.7 Tarefas (TAR)](#537-tarefas-tar)
    - [5.3.8 Diretório de arquivos (ARQ)](#538-diretório-de-arquivos-arq)
    - [5.3.9 Help Desk (HLP)](#539-help-desk-hlp)
    - [5.3.10 Biblioteca (BIB)](#5310-biblioteca-bib)
    - [5.3.11 Auditoria de processos (AUD)](#5311-auditoria-de-processos-aud)
  - [5.4 Colaboração](#54-colaboração)
    - [5.4.1 Social (Linha do Tempo) (SOC)](#541-social-linha-do-tempo-soc)
    - [5.4.2 Aniversariantes e tempo de casa (ANI)](#542-aniversariantes-e-tempo-de-casa-ani)
    - [5.4.3 Caixa de Ideias (IDE)](#543-caixa-de-ideias-ide)
    - [5.4.4 Stories, reconhecimento, classificados e comunidades (ENG)](#544-stories-reconhecimento-classificados-e-comunidades-eng)
  - [5.5 Recursos Humanos](#55-recursos-humanos)
    - [5.5.1 Holerite Online (HOL)](#551-holerite-online-hol)
    - [5.5.2 Documentos eletrônicos (DOC)](#552-documentos-eletrônicos-doc)
    - [5.5.3 Recrutamento e Seleção (REC)](#553-recrutamento-e-seleção-rec)
    - [5.5.4 Estrutura organizacional: cargos, departamentos e competências (EST)](#554-estrutura-organizacional-cargos-departamentos-e-competências-est)
    - [5.5.5 Campanhas e publicações automáticas (CPA)](#555-campanhas-e-publicações-automáticas-cpa)
  - [5.6 Extranet](#56-extranet)
    - [5.6.1 Extranet (EXT)](#561-extranet-ext)
  - [5.7 Administração](#57-administração)
    - [5.7.1 Painel administrativo (ADM)](#571-painel-administrativo-adm)
    - [5.7.2 LGPD e privacidade (LGP)](#572-lgpd-e-privacidade-lgp)
    - [5.7.3 Indicadores e relatórios (IND)](#573-indicadores-e-relatórios-ind)
    - [5.7.4 Integrações e API (API)](#574-integrações-e-api-api)
- [6. Requisitos não funcionais](#6-requisitos-não-funcionais)
- [7. Modelo de dados conceitual](#7-modelo-de-dados-conceitual)
- [8. Fluxos entre módulos](#8-fluxos-entre-módulos)
- [9. Diretrizes de interface](#9-diretrizes-de-interface)
- [10. Critérios de aceite dos fluxos críticos](#10-critérios-de-aceite-dos-fluxos-críticos)
- [11. Roteiro de construção](#11-roteiro-de-construção)
- [12. Rastreabilidade](#12-rastreabilidade)
- [13. Decisões pendentes](#13-decisões-pendentes)
- [14. Glossário](#14-glossário)

---

## 1. Introdução

### 1.1 Objetivo

Este documento define o que o MasterIntra deve fazer (requisitos funcionais), com que qualidade (requisitos não funcionais) e sob quais regras (regras de negócio). Serve de base para estimativa, projeto, desenvolvimento, testes e aceite.

### 1.2 Visão do produto

O MasterIntra é uma intranet corporativa que reúne, em um só lugar, a comunicação oficial, a rede social interna, as ferramentas de produtividade e os serviços de RH. Os objetivos são:

- garantir que a comunicação oficial chegue, seja lida e deixe registro;
- substituir pedidos por e-mail e papel por fluxos rastreáveis, com prazo;
- preservar e facilitar o acesso ao conhecimento da empresa;
- aproximar as pessoas e reconhecer conquistas;
- dar à gestão indicadores de uso, prazos e engajamento.

### 1.3 Como o levantamento foi feito

| Fonte | O que foi usado | Limite |
|---|---|---|
| Capturas de tela | 91 imagens da pasta `images-vivaintra`, todas analisadas | Mostram a visão de um usuário. Não há telas de login, do painel administrativo nem do aplicativo móvel |
| Site vivaintra.com | Páginas de recursos por área e por função, planos, LGPD e documentação da API | Textos comerciais, com pouco detalhe de comportamento |
| Manual do VivaIntra | Página de Documentos Eletrônicos | As demais páginas consultadas e a página de Segurança do site estavam inacessíveis em 22/12/2026. No navegador, a página de Segurança acusou certificado vencido |

O MasterIntra é um produto próprio. O VivaIntra foi usado como referência de funcionalidades; marca, textos, ícones, layout e código não devem ser copiados. As capturas contêm dados reais de pessoas, que não foram reproduzidos aqui. Recomenda-se restringir o acesso à pasta de imagens.

### 1.4 Como ler os requisitos

**Identificadores:** `RF-XXX-nn` (requisito funcional), `RN-XXX-nn` (regra de negócio) e `RNF-XXX-nn` (requisito não funcional), em que `XXX` é a sigla do módulo ou da categoria.

**Origem** indica o grau de certeza de cada requisito:

| Origem | Significado |
|---|---|
| **Tela n** | Observado na captura cujo nome começa com o número *n* (lista na seção 12.1) |
| **Site** | Descrito nas páginas públicas ou no manual do VivaIntra |
| **Proposta** | Não consta nas fontes. Foi sugerido para completar o funcionamento e **precisa da sua validação** |

**Prioridade:** **Essencial** (sem ele o módulo não funciona), **Importante** (agrega valor relevante e pode vir em seguida) e **Desejável** (pode ser adiado). A **fase** do módulo indica quando construí-lo (seção 11).

As prioridades, as fases e as regras de negócio são propostas, salvo quando o texto citar o que foi visto nas telas ou no site. Nos campos, a marca **(\*)** indica obrigatoriedade vista na tela; nos demais casos ela é proposta.

---

## 2. Escopo

### 2.1 Mapa de módulos

```mermaid
mindmap
  root((MasterIntra))
    Plataforma
      Autenticação
      Página inicial
      Notificações
      Meu Perfil
    Comunicação
      Avisos
      Comunicado Interno
      Contatos e Ramais
      Enquetes e Quiz
      Eventos e Sorteios
      Galerias
      Institucional
      Notícias
      Chat e reuniões
      Canais editoriais
    Produtividade
      Agenda
      Base de Conhecimento
      Capacitação
      Requisições
      Reserva de Recursos
      Softwares
      Tarefas
      Arquivos
      Help Desk
      Biblioteca
      Auditoria
    Colaboração
      Social
      Aniversariantes
      Caixa de Ideias
      Engajamento
    Recursos Humanos
      Holerite
      Documentos
      Recrutamento
      Estrutura
      Campanhas
    Extranet
    Administração
      Painel
      LGPD
      Indicadores
      API
```

### 2.2 Lista de módulos

| Sigla | Módulo | Área | Fase | Requisitos | Seção |
|---|---|---|:-:|:-:|:-:|
| GER | Padrões comuns a todos os módulos | Plataforma | 1 | 19 | 5.1.1 |
| AUT | Autenticação e acesso | Plataforma | 1 | 10 | 5.1.2 |
| INI | Página inicial e navegação | Plataforma | 1 | 12 | 5.1.3 |
| NOT | Notificações | Plataforma | 1 | 9 | 5.1.4 |
| PER | Meu Perfil | Plataforma | 1 | 17 | 5.1.5 |
| AVI | Avisos | Comunicação | 1 | 8 | 5.2.1 |
| COM | Comunicado Interno | Comunicação | 1 | 20 | 5.2.2 |
| CTT | Contatos e Ramais | Comunicação | 1 | 10 | 5.2.3 |
| ENQ | Enquetes e Quiz | Comunicação | 1 | 11 | 5.2.4 |
| EVE | Eventos e Sorteios | Comunicação | 2 | 12 | 5.2.5 |
| GAL | Galerias | Comunicação | 2 | 9 | 5.2.6 |
| INS | Institucional | Comunicação | 1 | 8 | 5.2.7 |
| NTC | Notícias | Comunicação | 1 | 10 | 5.2.8 |
| CHT | Chat e reuniões online | Comunicação | 3 | 8 | 5.2.9 |
| CAN | Canais editoriais: blog, banners, hotsite, newsletter e TV corporativa | Comunicação | 3 | 8 | 5.2.10 |
| AGE | Agenda | Produtividade | 2 | 11 | 5.3.1 |
| BAS | Base de Conhecimento | Produtividade | 2 | 18 | 5.3.2 |
| CAP | Capacitação e Universidade Corporativa | Produtividade | 2 | 14 | 5.3.3 |
| REQ | Requisições (fluxos de trabalho) | Produtividade | 2 | 23 | 5.3.4 |
| RES | Reserva de Recursos | Produtividade | 2 | 15 | 5.3.5 |
| SOF | Softwares e links úteis | Produtividade | 1 | 8 | 5.3.6 |
| TAR | Tarefas | Produtividade | 2 | 14 | 5.3.7 |
| ARQ | Diretório de arquivos | Produtividade | 2 | 8 | 5.3.8 |
| HLP | Help Desk | Produtividade | 3 | 8 | 5.3.9 |
| BIB | Biblioteca | Produtividade | 3 | 7 | 5.3.10 |
| AUD | Auditoria de processos | Produtividade | 3 | 6 | 5.3.11 |
| SOC | Social (Linha do Tempo) | Colaboração | 1 | 12 | 5.4.1 |
| ANI | Aniversariantes e tempo de casa | Colaboração | 1 | 7 | 5.4.2 |
| IDE | Caixa de Ideias | Colaboração | 2 | 9 | 5.4.3 |
| ENG | Stories, reconhecimento, classificados e comunidades | Colaboração | 3 | 6 | 5.4.4 |
| HOL | Holerite Online | Recursos Humanos | 3 | 8 | 5.5.1 |
| DOC | Documentos eletrônicos | Recursos Humanos | 2 | 8 | 5.5.2 |
| REC | Recrutamento e Seleção | Recursos Humanos | 3 | 8 | 5.5.3 |
| EST | Estrutura organizacional: cargos, departamentos e competências | Recursos Humanos | 1 | 8 | 5.5.4 |
| CPA | Campanhas e publicações automáticas | Recursos Humanos | 2 | 7 | 5.5.5 |
| EXT | Extranet | Extranet | 3 | 8 | 5.6.1 |
| ADM | Painel administrativo | Administração | 1 | 12 | 5.7.1 |
| LGP | LGPD e privacidade | Administração | 1 | 11 | 5.7.2 |
| IND | Indicadores e relatórios | Administração | 2 | 8 | 5.7.3 |
| API | Integrações e API | Administração | 2 | 10 | 5.7.4 |

### 2.3 Fora do escopo desta versão

- Cálculo de folha de pagamento e controle de ponto (o MasterIntra só exibe o holerite recebido).
- Gestão comercial de planos, assinatura e cobrança do próprio produto.
- Motor próprio de videoconferência (recomenda-se integração).
- Assinatura digital qualificada ICP-Brasil (pode ser integrada depois).
- Substituição dos sistemas já acessados pelo módulo Softwares.

### 2.4 Premissas

- O sistema atende **uma empresa com várias unidades**. Se a intenção for vender para várias empresas, a decisão deve ser tomada antes da modelagem do banco (seção 13).
- A interface é em português do Brasil, preparada para outros idiomas.
- O acesso é por navegador, em computador e celular. O aplicativo móvel vem em fase posterior.

---

## 3. Usuários e permissões

### 3.1 Perfis

| Perfil | Descrição | Principais interesses |
|---|---|---|
| **Colaborador** | Usuário padrão | Ler, interagir, solicitar e consultar |
| **Gestor** | Lidera equipe ou área | Aprovar, acompanhar prazos e equipe |
| **Gestor de comunicação** | Marketing ou comunicação interna | Publicar e medir alcance |
| **RH** | Gestão de pessoas | Cadastros, documentos, treinamento e vagas |
| **Administrador de módulo** | Responsável por um módulo | Configurar categorias, regras e conteúdo |
| **Administrador geral** | TI ou responsável pela intranet | Usuários, acessos, segurança e aparência |
| **Encarregado (DPO)** | Responsável pela LGPD | Pedidos de titulares e incidentes |
| **Diretoria** | Alta gestão | Indicadores consolidados |
| **Usuário externo** | Cliente, fornecedor ou candidato | Conteúdo da extranet |

### 3.2 Recursos em destaque por função

O site do VivaIntra organiza os recursos por função. A relação ajuda a definir a página inicial de cada público:

| Função | Recursos destacados no site |
|---|---|
| **Diretoria** | Chat, Comunicado Interno, Institucional, Agenda, Caixa de Ideias, Indicadores |
| **Gerentes** | Notícias, Reuniões online, Publicações automáticas, Agenda, Auditoria, Recrutamento e Seleção |
| **Analistas** | Chat, Notificações, Requisições, Base de Conhecimento, Universidade Corporativa, Holerite |
| **Operacionais** | Notícias, Contatos e Ramais, Linha do Tempo, Tarefas, Reserva de Recursos, Holerite |

### 3.3 Matriz de permissões inicial (proposta)

Legenda: **V** visualizar, **C** criar, **G** gerenciar tudo do módulo, **A** aprovar, **P** apenas os próprios dados, **–** sem acesso.

| Módulo | Colaborador | Gestor | Comunicação | RH | Adm. geral | Externo |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Avisos | V | V C | G | V C | G | – |
| Comunicado Interno | V | V C | G | V C | G | – |
| Notícias, Galerias, Banners | V | V | G | V | G | V (externas) |
| Enquetes | V | V C | G | V C | G | – |
| Eventos e Sorteios | V | V C | G | V C | G | – |
| Social | V C | V C | G | V C | G | – |
| Agenda | P | P | P | P | P | – |
| Base de Conhecimento | V C | V C A | V C | V C A | G | – |
| Capacitação | V | V (equipe) | V | G | G | – |
| Requisições | C P | C A | C A | C A | G | – |
| Reserva de Recursos | C P | C A | C P | C P | G | – |
| Tarefas | C P | C G (área) | C P | C P | G | – |
| Perfil | P | V (equipe) | V | G | G | – |
| Ficha médica | P | – | – | – | – | – |
| Holerite | P | P | P | G | – | – |
| Documentos eletrônicos | P | V (equipe) | P | G | G | – |
| Recrutamento | V | V C A | V | G | – | C P |
| Indicadores | – | V (equipe) | V | V | G | – |
| Painel administrativo | – | – | – | V (usuários) | G | – |
| LGPD | P | P | P | V | V | P |

A ficha médica só é aberta a quem receber permissão nominal. O tratamento dos pedidos LGPD cabe ao Encarregado. O holerite não fica disponível ao administrador geral, de forma intencional.

### 3.4 Casos de uso principais

```mermaid
flowchart LR
    COL([Colaborador])
    GES([Gestor])
    CMN([Comunicação])
    RHU([RH])
    ADM([Administrador])
    DPO([Encarregado])
    subgraph MI[MasterIntra]
        U1(Ler e confirmar comunicados)
        U2(Publicar e interagir no feed)
        U3(Abrir requisição)
        U4(Reservar recurso)
        U5(Consultar conhecimento)
        U6(Fazer curso)
        U7(Assinar documento)
        U8(Aprovar requisição ou reserva)
        U9(Acompanhar equipe)
        U10(Publicar notícia, aviso e campanha)
        U11(Medir alcance)
        U12(Manter estrutura e pessoas)
        U13(Publicar documentos e vagas)
        U14(Gerir acessos e módulos)
        U15(Atender pedidos LGPD)
    end
    COL --- U1
    COL --- U2
    COL --- U3
    COL --- U4
    COL --- U5
    COL --- U6
    COL --- U7
    GES --- U8
    GES --- U9
    CMN --- U10
    CMN --- U11
    RHU --- U12
    RHU --- U13
    ADM --- U14
    DPO --- U15
```

Gestor, Comunicação, RH, Administrador e Encarregado também são colaboradores e herdam os casos de uso desse perfil.

---

## 4. Visão geral da solução

### 4.1 Contexto

```mermaid
flowchart TB
    subgraph Pessoas
        A[Colaboradores e gestores]
        B[Administradores]
        C[Usuários externos]
        T[TVs corporativas]
    end
    M[[MasterIntra]]
    subgraph Externos[Sistemas externos]
        I[Active Directory e SSO]
        F[Folha e ERP]
        E[Serviço de e-mail]
        P[Push móvel]
        K[Google Agenda e Microsoft 365]
        V[Videoconferência]
    end
    A --> M
    B --> M
    C --> M
    M --> T
    M <--> I
    F --> M
    M --> E
    M --> P
    M <--> K
    M <--> V
```

### 4.2 Arquitetura lógica sugerida

Recomenda-se começar por um **monólito modular**: uma única aplicação, com módulos isolados por domínio. É mais simples de construir e operar, e permite separar partes depois, se houver necessidade. A escolha de linguagem e framework fica em aberto (seção 13).

```mermaid
flowchart TB
    subgraph Cliente
        W[Aplicação web responsiva]
        MB[Aplicativo móvel, fase futura]
    end
    subgraph Aplicacao[Aplicação MasterIntra]
        G[API e controle de acesso]
        D1[Comunicação]
        D2[Produtividade]
        D3[Colaboração]
        D4[Recursos Humanos]
        D5[Administração e LGPD]
        S[Serviços comuns:<br/>visibilidade, anexos, notificações,<br/>comentários, busca, auditoria]
    end
    subgraph Dados
        DB[(Banco relacional)]
        FS[(Armazenamento de arquivos)]
        CA[(Cache)]
        SE[(Índice de busca)]
        Q[[Fila de tarefas]]
    end
    J[Processos em segundo plano]
    W --> G
    MB --> G
    G --> D1 & D2 & D3 & D4 & D5
    D1 & D2 & D3 & D4 & D5 --> S
    S --> DB
    S --> FS
    S --> CA
    S --> SE
    S --> Q
    Q --> J
    J --> DB
```

### 4.3 Dependências entre módulos

```mermaid
flowchart LR
    EST[Estrutura organizacional] --> ADM[Usuários e acessos]
    ADM --> AUT[Autenticação]
    AUT --> GER[Padrões comuns]
    GER --> NOT[Notificações]
    NOT --> COM[Comunicação]
    NOT --> SOC[Social]
    NOT --> PRO[Produtividade]
    NOT --> RHU[Recursos Humanos]
    SOC --> ANI[Aniversariantes e campanhas]
    COM --> IND[Indicadores]
    PRO --> IND
    RHU --> IND
    GER --> EXT[Extranet]
```

---

## 5. Requisitos funcionais por módulo

Cada módulo traz descrição, atores, requisitos, campos (quando há formulário), regras de negócio e fluxos.

### 5.1 Plataforma

#### 5.1.1 Padrões comuns a todos os módulos (GER)

O que se repete em quase todas as telas analisadas foi reunido aqui para ser construído uma única vez, como componentes e serviços compartilhados. Os demais módulos herdam estes requisitos.

**Fase:** 1 · **Atores:** Todos os perfis

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-GER-01 | Permitir definir a **visibilidade** de um conteúdo como Público (todos os usuários internos) ou Privado, restrito por unidade, departamento, cargo e segmento. | Essencial | Telas 6.2, 8.3 |
| RF-GER-02 | Quando mais de um critério de restrição for informado, exibir ao autor a quantidade de pessoas alcançadas antes de salvar. | Essencial | Proposta |
| RF-GER-03 | Oferecer **editor de texto rico** com negrito, itálico, sublinhado, cor de destaque, listas, alinhamento, títulos, tabela, link, linha horizontal e edição do código-fonte. A versão completa (Comunicado Interno) inclui também tachado, sobrescrito, subscrito, fonte, tamanho, imagem, vídeo, tela cheia, desfazer e refazer. | Essencial | Telas 3.3, 11.3, 12.6 |
| RF-GER-04 | Permitir **anexar arquivos** com validação de extensão e tamanho e mensagem que informe o que é aceito. | Essencial | Telas 14.4, 12.9 |
| RF-GER-05 | Oferecer em todas as listagens uma **busca simples** e um **filtro avançado** em painel suspenso, com os campos próprios do módulo. | Essencial | Telas 5.1, 3.5 |
| RF-GER-06 | Paginar listagens e informar a faixa exibida e o total de registros. | Essencial | Telas 4, 9.3, 14.1 |
| RF-GER-07 | Permitir **ordenar** listagens pelas colunas principais. | Essencial | Telas 3.5, 14.1 |
| RF-GER-08 | Permitir alternar entre visualização em grade e em lista nos módulos que exibem cartões. | Importante | Telas 13, 17 |
| RF-GER-09 | Permitir **exportar** para planilha o resultado filtrado das listagens gerenciais. | Importante | Telas 14.1, 17 |
| RF-GER-10 | Permitir **reagir** a publicações com um conjunto de reações e mostrar o total e os tipos usados. | Essencial | Telas 10.2, 20 |
| RF-GER-11 | Permitir **comentar** publicações e mostrar a quantidade de comentários. | Essencial | Telas 10.2, 20 |
| RF-GER-12 | Exibir mensagem clara quando a listagem não tiver resultados. | Essencial | Telas 6.3, 7, 13 |
| RF-GER-13 | Exibir **trilha de navegação** (breadcrumb) em todas as páginas internas. | Essencial | Telas 3, 12.3, 15.2 |
| RF-GER-14 | Permitir cadastrar **categorias** com nome e ícone por módulo e filtrar o conteúdo por elas. | Importante | Telas 8, 7, 12 |
| RF-GER-15 | Permitir **arquivar** registros encerrados e consultá-los em uma área de Arquivo. | Importante | Telas 3.5, 14, 17 |
| RF-GER-16 | Exibir o atalho **Configurações** do módulo somente a quem tem permissão de gestão. | Essencial | Telas 3.5, 8, 11, 12, 13 |
| RF-GER-17 | Permitir escolher, ao salvar, se os destinatários também serão avisados por e-mail. | Importante | Telas 3.3, 17.2 |
| RF-GER-18 | Confirmar com o usuário toda exclusão, informar o que será removido e registrar a ação na trilha de auditoria. | Importante | Proposta |
| RF-GER-19 | Salvar rascunho automaticamente em formulários longos e recuperá-lo após queda de sessão. | Importante | Proposta |

**Regras de negócio**

- **RN-GER-01:** Um conteúdo privado nunca aparece em listas, busca, notificações, indicadores nominais ou feed para quem não está no público definido.
- **RN-GER-02:** A combinação de critérios de visibilidade usa **E** entre tipos diferentes (unidade E cargo) e **OU** entre valores do mesmo tipo. É uma proposta: as telas não mostram como o VivaIntra combina os critérios.
- **RN-GER-03:** Só o criador ou um administrador do módulo pode editar ou excluir um registro. A página de LGPD do VivaIntra descreve a mesma regra.
- **RN-GER-04:** Datas são gravadas em UTC e exibidas no fuso da unidade do usuário, no formato dd/mm/aaaa hh:mm.

**Diagrama: Verificação de visibilidade de um conteúdo**

```mermaid
flowchart TD
    A[Usuário solicita um conteúdo] --> B{Sessão válida?}
    B -- Não --> L[Redireciona para o login]
    B -- Sim --> C{Tem acesso ao módulo?}
    C -- Não --> N[Responde 'não encontrado']
    C -- Sim --> D{Conteúdo é público?}
    D -- Sim --> V[Exibe o conteúdo]
    D -- Não --> E{É o criador ou gestor do módulo?}
    E -- Sim --> V
    E -- Não --> F{Atende unidade, departamento,<br/>cargo e segmento definidos?}
    F -- Sim --> V
    F -- Não --> N
    V --> R[Registra a visualização]
```

#### 5.1.2 Autenticação e acesso (AUT)

Porta de entrada do sistema. Não há captura da tela de login; os requisitos vêm das páginas públicas do VivaIntra (login com e-mail, recuperação de senha, integração com AD e SSO, banner na tela de login) e de boas práticas.

**Fase:** 1 · **Atores:** Colaborador, Usuário externo, Administrador, Provedor de identidade

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-AUT-01 | Autenticar o usuário por e-mail e senha. | Essencial | Site |
| RF-AUT-02 | Permitir recuperar a senha por link enviado ao e-mail cadastrado. | Essencial | Site |
| RF-AUT-03 | Permitir autenticação única (**SSO**) com o provedor corporativo e sincronização com Active Directory. | Importante | Site |
| RF-AUT-04 | Oferecer segundo fator de autenticação (MFA) por aplicativo autenticador, exigível por perfil. | Importante | Proposta |
| RF-AUT-05 | Permitir exigir a troca de senha no primeiro acesso. | Essencial | Site |
| RF-AUT-06 | Bloquear temporariamente novas tentativas após falhas consecutivas e avisar o titular. | Essencial | Proposta |
| RF-AUT-07 | Encerrar a sessão por saída voluntária, inatividade ou inativação do usuário. | Essencial | Proposta |
| RF-AUT-08 | Permitir ao usuário ver seus dispositivos conectados e encerrar sessões. | Importante | Proposta |
| RF-AUT-09 | Exibir banner e identidade visual da empresa na tela de login. | Importante | Site |
| RF-AUT-10 | Disponibilizar Termos de Uso, Política de Privacidade e Ajuda, com registro do aceite e da versão aceita. | Essencial | Telas 10.2, 15.1 |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| E-mail | Texto (e-mail) | Sim | Único no sistema |
| Senha | Texto oculto | Sim, sem SSO | Mínimo de 12 caracteres; recusar senhas vazadas ou comuns |
| Código MFA | Numérico, 6 dígitos | Conforme o perfil | Expira em 30 segundos |

**Regras de negócio**

- **RN-AUT-01:** A mensagem de erro de login não revela se o e-mail existe.
- **RN-AUT-02:** O link de recuperação vale 30 minutos e só pode ser usado uma vez.
- **RN-AUT-03:** Usuário inativo não autentica, e suas sessões são encerradas em até 5 minutos.

**Diagrama: Autenticação local e por SSO**

```mermaid
sequenceDiagram
    actor U as Usuário
    participant W as MasterIntra Web
    participant A as Serviço de autenticação
    participant I as Provedor de identidade
    U->>W: Acessa o portal
    W-->>U: Exibe login com as opções disponíveis
    alt Login corporativo (SSO)
        U->>W: Escolhe entrar com conta corporativa
        W->>I: Redireciona para autenticação
        I-->>A: Retorna identidade confirmada
    else E-mail e senha
        U->>W: Informa e-mail e senha
        W->>A: Envia credenciais
        A->>A: Valida senha e situação do usuário
    end
    opt MFA exigido
        A-->>U: Solicita o código
        U->>A: Informa o código
    end
    A->>A: Registra o acesso
    A-->>W: Cria a sessão com perfis e permissões
    W-->>U: Abre a página inicial
```

#### 5.1.3 Página inicial e navegação (INI)

Primeira tela após o login. Reúne menu lateral por grupos, cabeçalho com busca e contadores, carrossel de destaques, compositor de publicação, feed em duas colunas e painel lateral de atividades recentes. É também onde o sistema cobra pendências.

**Fase:** 1 · **Atores:** Colaborador, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-INI-01 | Exibir **menu lateral** agrupado em Comunicação, Produtividade e Colaboração, com ícone por módulo e destaque para o módulo atual. | Essencial | Tela 1 |
| RF-INI-02 | Recolher o menu para modo compacto, só com ícones, nas telas internas dos módulos. | Essencial | Tela 2.1 |
| RF-INI-03 | Montar o menu conforme as permissões do usuário e a configuração feita pelo administrador. | Essencial | Site |
| RF-INI-04 | Exibir **cabeçalho fixo** com logotipo, busca, menu do usuário e três contadores: avisos, agenda e notificações. | Essencial | Tela 1 |
| RF-INI-05 | Oferecer **busca global** com seletor de escopo (por exemplo, a Base de Conhecimento) ao lado do campo. | Importante | Tela 1 |
| RF-INI-06 | Exibir **carrossel de banners** com navegação, indicadores de posição, categoria, título e link. | Essencial | Tela 1 |
| RF-INI-07 | Permitir ao administrador **adicionar painéis** à página inicial, escolher o arranjo de colunas e reordená-los. | Importante | Tela 1 |
| RF-INI-08 | Exibir o compositor de publicação e o feed da Linha do Tempo na página inicial. | Essencial | Telas 1, 20 |
| RF-INI-09 | Exibir painel lateral com as **atividades recentes** dos colegas. | Importante | Tela 1 |
| RF-INI-10 | Ao entrar, abrir janela com os **comunicados internos pendentes**, com número, assunto, situação, data de início, limite de retorno, finalidade, criador e botão Detalhar. | Essencial | Tela 2 |
| RF-INI-11 | Reunir na página inicial um cartão "Minhas pendências" com comunicados, avisos, requisições, tarefas, documentos a assinar e cursos obrigatórios. | Importante | Proposta |
| RF-INI-12 | Exibir atalhos para baixar o aplicativo móvel nas lojas. | Desejável | Tela 15.1 |

**Regras de negócio**

- **RN-INI-01:** A janela de comunicados pendentes só aparece se houver ao menos um comunicado sem resposta do usuário.
- **RN-INI-02:** Cada contador do cabeçalho reflete somente itens que o usuário pode abrir. Contador acima de 99 é exibido como "99+", já que a tela analisada mostra números altos (333) que perdem o valor de alerta.

**Diagrama: Entrada na página inicial**

```mermaid
flowchart TD
    A[Login concluído] --> B[Carrega permissões e menu]
    B --> C[Carrega contadores, banners e feed]
    C --> D{Há comunicados<br/>sem resposta?}
    D -- Sim --> E[Abre janela de pendências]
    E --> F{Usuário clica em Detalhar?}
    F -- Sim --> G[Abre o comunicado]
    F -- Fecha --> H[Página inicial]
    D -- Não --> H
    H --> I[Navega pelo menu, busca ou feed]
```

#### 5.1.4 Notificações (NOT)

Serviço central que avisa o usuário por vários canais. Todos os módulos publicam eventos nele; nenhum módulo envia e-mail ou push por conta própria.

**Fase:** 1 · **Atores:** Colaborador, Administrador, Sistema

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-NOT-01 | Exibir **central de notificações** com contador de não lidas, ícone do módulo, autor, texto e horário. | Essencial | Tela 1 + Site |
| RF-NOT-02 | Abrir o item de origem ao clicar na notificação e marcá-la como lida. | Essencial | Proposta |
| RF-NOT-03 | Permitir marcar todas como lidas e filtrar por módulo. | Importante | Proposta |
| RF-NOT-04 | Enviar notificações também por e-mail. | Essencial | Telas 3.3, 17.2 + Site |
| RF-NOT-05 | Enviar notificações push ao aplicativo móvel. | Importante | Site |
| RF-NOT-06 | Permitir ao usuário escolher, por módulo, os canais que deseja receber. | Importante | Proposta |
| RF-NOT-07 | Permitir ao administrador tornar obrigatórios certos avisos, como comunicados e documentos a assinar. | Importante | Proposta |
| RF-NOT-08 | Enviar **lembretes** antes e depois do vencimento de prazos de comunicados, tarefas, requisições e cursos. | Importante | Proposta |
| RF-NOT-09 | Agrupar notificações repetidas do mesmo item e oferecer resumo diário por e-mail. | Desejável | Proposta |

**Regras de negócio**

- **RN-NOT-01:** O usuário nunca é notificado de uma ação feita por ele mesmo.
- **RN-NOT-02:** Falha de um canal não impede os demais. O envio é repetido até 5 vezes, com intervalo crescente.
- **RN-NOT-03:** Notificações são guardadas por 12 meses.

**Diagrama: Publicação e entrega de uma notificação**

```mermaid
sequenceDiagram
    participant M as Módulo de origem
    participant F as Fila de eventos
    participant N as Serviço de notificações
    participant P as Preferências
    participant C as Canais (portal, e-mail, push)
    actor U as Usuário
    M->>F: Publica evento (ex. comunicado enviado)
    F->>N: Entrega o evento
    N->>N: Resolve destinatários e visibilidade
    N->>P: Consulta canais permitidos
    P-->>N: Canais por usuário
    N->>C: Envia por canal
    C-->>U: Exibe ou entrega a mensagem
    alt Falha no canal
        C-->>N: Erro
        N->>F: Reagenda nova tentativa
    end
    U->>N: Abre e marca como lida
```

#### 5.1.5 Meu Perfil (PER)

Página pessoal do colaborador, com seis áreas: Sobre Mim, Linha do Tempo, Quadro Organizacional, Currículo, Ficha Médica e LGPD. O cabeçalho mostra foto ou iniciais, nome, cargo, departamento, unidade e data de admissão.

**Fase:** 1 · **Atores:** Colaborador, Gestor, RH, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-PER-01 | Exibir o **cabeçalho do perfil** com foto (ou iniciais em cor própria), nome, cargo, departamento, unidade e admissão. | Essencial | Tela 2.1 |
| RF-PER-02 | Permitir editar **informações pessoais**: gênero, aniversário, naturalidade, estado civil, filhos, tamanhos de camiseta, calça e calçado, e etnia. | Essencial | Tela 2.1 |
| RF-PER-03 | Permitir editar os dados de **contato**. | Essencial | Tela 2.1 |
| RF-PER-04 | Permitir cadastrar **habilidades** como etiquetas e sugerir as mais usadas no departamento. | Importante | Tela 2.1.1 |
| RF-PER-05 | Permitir cadastrar **interesses** como etiquetas e sugerir os mais usados na empresa. | Importante | Tela 2.1.2 |
| RF-PER-06 | Exibir a **linha do tempo** da pessoa e permitir publicar nela. | Essencial | Tela 2.2 |
| RF-PER-07 | Exibir o **quadro organizacional** com superior imediato, a pessoa e seus subordinados diretos, com a contagem acima e abaixo de cada um. | Essencial | Tela 2.3 |
| RF-PER-08 | Permitir navegar pelo quadro, buscar pessoas e gerar o quadro em **PDF**. | Importante | Tela 2.3 |
| RF-PER-09 | Alertar quando a pessoa não tiver superior imediato cadastrado. | Essencial | Tela 2.3 |
| RF-PER-10 | Manter **currículo** com formação, experiências, cursos e palestras, projetos e informações adicionais. | Importante | Telas 2.4, 2.4.1, 2.4.2, 2.4.4, 2.4.5 |
| RF-PER-11 | Permitir anexar o certificado de cada curso ou palestra. | Importante | Tela 2.4.3 |
| RF-PER-12 | Permitir ao RH buscar pessoas por habilidade, formação ou experiência e lançar campanhas de atualização de dados. | Importante | Site |
| RF-PER-13 | Manter **ficha médica** com peso, altura e grupo sanguíneo. | Importante | Telas 2.5, 2.5.1, 2.5.2 |
| RF-PER-14 | Manter até dois **contatos de emergência**, com nome e telefone. | Importante | Tela 2.5.3 |
| RF-PER-15 | Permitir ao titular **ocultar informações** do perfil para os colegas, mantendo-as visíveis só aos administradores. | Essencial | Tela 2.6 |
| RF-PER-16 | Permitir enviar **pedido de remoção** de informações pessoais (tratado no módulo LGP). | Essencial | Tela 2.6 |
| RF-PER-17 | Exibir o percentual de preenchimento do perfil e o que falta. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Escolaridade (formação) | Lista | Sim | Fundamental a doutorado |
| Curso / Instituição | Texto | Sim | – |
| Conclusão | Lista (ano) | Não | Aceita "em andamento" |
| Localidade | Texto | Não | Cidade / Estado |
| Empresa e cargo (experiência) | Texto | Sim | – |
| Admissão e saída | Data | Admissão sim | Saída posterior à admissão; vazia no emprego atual |
| Atribuições e realizações | Texto longo | Não | – |
| Curso, data, local e certificado | Texto, data, texto, arquivo | Curso e data | PDF ou imagem |
| Projeto, início, fim e descrição | Texto, ano, ano, texto | Nome | Fim posterior ao início |
| Peso, altura, grupo sanguíneo | Número, número, lista | Não | Dado sensível: consentimento e criptografia |

**Regras de negócio**

- **RN-PER-01:** Nome, e-mail principal, unidade, departamento, cargo e admissão só podem ser alterados pelo RH ou pela integração.
- **RN-PER-02:** A ficha médica só é visível ao titular e aos perfis expressamente autorizados (por exemplo, brigada e medicina do trabalho). Todo acesso de terceiro é registrado.
- **RN-PER-03:** Etnia, gênero e dados de saúde são opcionais e têm finalidade informada ao lado do campo.
- **RN-PER-04:** O quadro organizacional é gerado a partir do campo superior imediato e não aceita ciclos.

**Diagrama: Manutenção do perfil**

```mermaid
flowchart TD
    A[Colaborador abre Meu Perfil] --> B{Qual área?}
    B --> S[Sobre Mim]
    B --> C[Currículo]
    B --> F[Ficha Médica]
    B --> Q[Quadro Organizacional]
    B --> L[LGPD]
    S --> E[Edita campos permitidos]
    C --> E
    F --> K{Consentimento registrado?}
    K -- Não --> T[Exibe finalidade e solicita consentimento]
    T --> E
    K -- Sim --> E
    E --> V{Dados válidos?}
    V -- Não --> E
    V -- Sim --> G[Salva e registra em auditoria]
    Q --> P[Navega na hierarquia ou gera PDF]
    L --> O[Edita privacidade ou pede remoção]
```

---

### 5.2 Comunicação

#### 5.2.1 Avisos (AVI)

Recados curtos e datados, como lembretes de prazo. O usuário lê e marca "vistar". Difere do Comunicado Interno por não exigir resposta formal.

**Fase:** 1 · **Atores:** Colaborador, Gestor de comunicação

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-AVI-01 | Listar avisos com data em formato de calendário, título, autor e caixa **Vistar**. | Essencial | Tela 4 |
| RF-AVI-02 | Separar avisos em **Não vistos** e **Vistos**. | Essencial | Tela 4 |
| RF-AVI-03 | Filtrar por período, assunto e criador. | Essencial | Tela 4 |
| RF-AVI-04 | Abrir o detalhe em janela com autor, título e texto. | Essencial | Tela 4.1 |
| RF-AVI-05 | Registrar data e hora em que o usuário vistou o aviso e movê-lo para Vistos. | Essencial | Tela 4 |
| RF-AVI-06 | Exibir no cabeçalho a quantidade de avisos não vistos. | Essencial | Tela 1 |
| RF-AVI-07 | Permitir ao gestor criar, editar, agendar e encerrar avisos, com público-alvo. | Essencial | Proposta |
| RF-AVI-08 | Exibir ao autor quem viu e quem não viu, com percentual de alcance. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título | Texto | Sim | Até 150 caracteres |
| Mensagem | Texto rico | Sim | – |
| Publicação e expiração | Data e hora | Publicação sim | Expiração posterior à publicação |
| Público-alvo | Visibilidade | Sim | Padrão: todos |

**Regras de negócio**

- **RN-AVI-01:** Aviso expirado sai de Não vistos e do contador, mas continua consultável.
- **RN-AVI-02:** Abrir o detalhe não marca como visto; é preciso acionar Vistar.

**Diagrama: Ciclo de um aviso**

```mermaid
flowchart LR
    A[Gestor cria o aviso] --> B{Agendado?}
    B -- Sim --> C[Aguarda a data]
    C --> D[Publicado]
    B -- Não --> D
    D --> E[Aparece em Não vistos]
    E --> F[Colaborador lê]
    F --> G[Marca Vistar]
    G --> H[Vai para Vistos]
    D --> I[Expira]
    I --> J[Sai do contador]
```

#### 5.2.2 Comunicado Interno (COM)

Comunicação oficial, numerada e rastreável, com destinatário responsável, cópias, prazo de retorno e registro de posicionamento. Funciona como memorando eletrônico, com caixa de entrada e de saída.

**Fase:** 1 · **Atores:** Emissor, Responsável direto, Destinatário em cópia, Gestor do módulo

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-COM-01 | Criar comunicado com assunto, data de envio, descrição, anexo, finalidade, data limite de retorno, responsável direto e cópias. | Essencial | Telas 3.3, 3.4 |
| RF-COM-02 | Atribuir **número sequencial** único a cada comunicado. | Essencial | Tela 3 |
| RF-COM-03 | Agendar o envio para data e hora futuras. | Essencial | Tela 3.3 |
| RF-COM-04 | Selecionar cópias manualmente ou por **segmento**. | Essencial | Tela 3.4 |
| RF-COM-05 | Permitir **cópias ocultas**. | Importante | Tela 3.4 |
| RF-COM-06 | Permitir **bloquear comentários**. | Essencial | Tela 3.3 |
| RF-COM-07 | Permitir exigir que o destinatário **confirme posicionamento**. | Essencial | Tela 3.3 |
| RF-COM-08 | Permitir concluir apenas quando o responsável inserir um comentário. | Importante | Tela 3.3 |
| RF-COM-09 | Permitir **respostas rápidas** personalizadas (ex.: Entendido, Não entendido). | Importante | Tela 3.3 |
| RF-COM-10 | Exibir **caixa de entrada** com número, assunto, situação, início, limite de retorno, finalidade, criador e ações. | Essencial | Tela 3.5 |
| RF-COM-11 | Filtrar entre Não respondidos, Respondidos e Todos. | Essencial | Tela 3.5 |
| RF-COM-12 | Exibir **caixa de saída** com os comunicados enviados pelo usuário. | Essencial | Tela 3.5 |
| RF-COM-13 | Exibir o detalhe em formato de documento, com número, data, finalidade, texto e assinatura do emissor. | Essencial | Tela 3 |
| RF-COM-14 | Exibir painel com status, data de envio, limite, responsável e cópias, destacando em **vermelho quem ainda não respondeu**. | Essencial | Tela 3 |
| RF-COM-15 | Registrar o posicionamento do destinatário ("Marcar como lida", resposta rápida ou comentário) com data e hora. | Essencial | Tela 3.2 |
| RF-COM-16 | Exibir o histórico de posicionamentos. | Essencial | Tela 3.2 |
| RF-COM-17 | Exibir ao emissor o controle de leitura e o alcance do comunicado. | Essencial | Site |
| RF-COM-18 | Permitir ao gestor configurar finalidades e consultar o arquivo. | Importante | Tela 3.5 |
| RF-COM-19 | Enviar lembrete automático aos pendentes 3 dias e 1 dia antes do limite. | Importante | Proposta |
| RF-COM-20 | Gerar PDF do comunicado com a lista de confirmações, para uso como evidência. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Assunto | Texto | Sim | Até 500 caracteres (limite exibido na tela) |
| Data do envio | Data e hora | Não | Vazia: envio imediato |
| Descrição | Texto rico completo | Sim | – |
| Anexo | Arquivo | Não | – |
| Finalidade | Lista configurável | Sim | Ex.: Comunicado, Sistema de Gestão da Qualidade |
| Data limite de retorno | Data e hora | Sim | Posterior ao envio |
| Responsável direto | Usuário | Sim | – |
| Tipo de cópia | Opção | Sim | Manual ou segmento |
| Respostas rápidas | Etiquetas | Não | Até 5 opções |

**Regras de negócio**

- **RN-COM-01:** Há dois controles independentes: o **status do comunicado** (agendado, em andamento, concluída) e a **situação de cada destinatário** (pendente, respondido).
- **RN-COM-02:** Nas telas, todos os comunicados com limite vencido aparecem como concluídos, mesmo com destinatários pendentes, e um comunicado no prazo segue em andamento mesmo após a resposta do responsável. Por isso adota-se: o comunicado é concluído quando o prazo vence ou quando todos respondem. É uma inferência a validar.
- **RN-COM-03:** Quem não respondeu pode responder após a conclusão. A resposta é marcada como fora do prazo.
- **RN-COM-04:** Depois de enviado, o texto não pode ser alterado. Correções geram novo comunicado que referencia o anterior.
- **RN-COM-05:** Destinatários em cópia oculta são visíveis só ao emissor e ao gestor do módulo.
- **RN-COM-06:** Se a opção "concluir apenas com comentário" estiver ativa, o comunicado não é concluído sem comentário do responsável e passa a constar como vencido após o limite.

**Diagrama: Emissão e resposta de comunicado interno**

```mermaid
flowchart TD
    A[Emissor clica em Adicionar] --> B[Preenche assunto, texto, finalidade e limite]
    B --> C[Define responsável direto]
    C --> D{Tipo de cópia}
    D -- Manual --> E[Seleciona usuários]
    D -- Segmento --> F[Seleciona segmento]
    E --> G{Dados válidos?}
    F --> G
    G -- Não --> B
    G -- Sim --> H[Gera o número]
    H --> I{Envio agendado?}
    I -- Sim --> J[Aguarda a data]
    J --> K[Envia e notifica]
    I -- Não --> K
    K --> L[Janela de pendências do destinatário]
    L --> M[Destinatário lê o comunicado]
    M --> N{Como responde?}
    N -- Marcar como lida --> O[Registra posicionamento]
    N -- Resposta rápida --> O
    N -- Comentário --> O
    O --> P{Todos responderam<br/>ou prazo venceu?}
    P -- Não --> Q[Envia lembretes]
    Q --> M
    P -- Sim --> R[Comunicado concluído]
```

**Diagrama: Estados do comunicado**

```mermaid
stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> Agendado: envio futuro
    Rascunho --> EmAndamento: envio imediato
    Agendado --> EmAndamento: chegou a data
    Agendado --> Rascunho: cancelar agendamento
    EmAndamento --> Concluido: todos responderam
    EmAndamento --> Concluido: prazo venceu
    EmAndamento --> Vencido: prazo venceu sem comentário obrigatório
    Vencido --> Concluido: responsável comentou
    Concluido --> Arquivado: arquivar
    Arquivado --> [*]
    EmAndamento: Em andamento
    Concluido: Concluída
```

#### 5.2.3 Contatos e Ramais (CTT)

Catálogo de pessoas com duas visões: **Contatos**, alimentada pelos perfis dos colaboradores, e **Agenda da empresa**, com contatos externos (clientes, fornecedores e outros).

**Fase:** 1 · **Atores:** Colaborador, Gestor do módulo

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-CTT-01 | Listar colaboradores com foto, nome, cargo, departamento, telefone ou ramal, unidade, e-mail e superior imediato. | Essencial | Tela 5 |
| RF-CTT-02 | Navegar por **índice alfabético**, desabilitando letras sem registros. | Essencial | Tela 5 |
| RF-CTT-03 | Filtrar por Meu Departamento, Minha Unidade ou Todos. | Essencial | Tela 5 |
| RF-CTT-04 | Filtrar por nome, cargo, departamento, unidade, e-mail e palavras-chave. | Essencial | Tela 5.1 |
| RF-CTT-05 | Exibir **painel lateral** com o resumo do contato e botão Acessar Perfil. | Essencial | Tela 5.2 |
| RF-CTT-06 | Listar a agenda da empresa e filtrar por Cliente, Fornecedor, Outros ou Todos. | Essencial | Tela 5.3 |
| RF-CTT-07 | Cadastrar, detalhar e editar contatos externos. | Essencial | Tela 5.3.1 |
| RF-CTT-08 | Registrar dados complementares do contato externo (tamanhos, aniversário, gerente, cônjuge e filhos), usados em ações de relacionamento. | Importante | Tela 5.3.2 |
| RF-CTT-09 | Importar e exportar contatos externos por planilha. | Importante | Proposta |
| RF-CTT-10 | Iniciar chat, e-mail ou ligação a partir do contato. | Desejável | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Tipo | Lista | Sim | Cliente, Fornecedor, Outros |
| Nome | Texto | Sim | – |
| Telefone / Celular | Telefone | Um meio de contato | – |
| E-mail | E-mail | Um meio de contato | Alertar se já existir |
| Empresa / Cargo | Texto | Não | – |
| Endereço, Estado, Cidade | Texto | Não | – |
| Redes sociais | Lista de links | Não | – |
| Observação | Texto longo | Não | – |
| Filhos (nome, gênero, idade) | Lista | Não | Dados de menores: evitar ou justificar |

**Regras de negócio**

- **RN-CTT-01:** Dados ocultados pelo titular em LGPD não aparecem na lista nem no painel.
- **RN-CTT-02:** A tela mostra registros repetidos de um mesmo e-mail. O MasterIntra deve alertar sobre duplicidade e permitir mesclar.
- **RN-CTT-03:** Dados de cônjuge e filhos exigem finalidade registrada. Recomenda-se mantê-los desativados por padrão.

**Diagrama: Localizar e cadastrar contato**

```mermaid
flowchart TD
    A[Abre Contatos e Ramais] --> B{Colaborador ou externo?}
    B -- Colaborador --> C[Lista de contatos]
    B -- Externo --> D[Agenda da empresa]
    C --> E[Filtra ou usa o índice]
    E --> F[Abre o painel do contato]
    F --> G[Acessa o perfil]
    D --> H{Existe?}
    H -- Sim --> I[Detalha ou edita]
    H -- Não --> J[Adicionar contato]
    J --> K{E-mail já cadastrado?}
    K -- Sim --> L[Alerta e oferece abrir o existente]
    K -- Não --> M[Salva o contato]
```

#### 5.2.4 Enquetes e Quiz (ENQ)

Consultas rápidas de opinião, com ou sem anonimato, e questionários de perguntas e respostas (quiz). A tela de quiz foi vista vazia, por isso seu detalhamento é proposta.

**Fase:** 1 · **Atores:** Colaborador, Criador da enquete

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-ENQ-01 | Criar enquete com data de início, validade, pergunta e várias respostas. | Essencial | Tela 6.1 |
| RF-ENQ-02 | Permitir marcar **voto anônimo**. | Essencial | Tela 6.1 |
| RF-ENQ-03 | Definir visibilidade pública ou privada, por unidade, departamento, cargo e segmento. | Essencial | Tela 6.2 |
| RF-ENQ-04 | Listar enquetes com situação, total de votos, período e indicação de anônima. | Essencial | Tela 6 |
| RF-ENQ-05 | Filtrar entre Abertas, Fechadas e Todas. | Essencial | Tela 6 |
| RF-ENQ-06 | Permitir votar uma única vez em enquete aberta. | Essencial | Proposta |
| RF-ENQ-07 | Exibir o resultado por opção, com total e percentual. | Essencial | Proposta |
| RF-ENQ-08 | Permitir criar enquete pelo compositor da Linha do Tempo. | Importante | Tela 1 |
| RF-ENQ-09 | Criar **quiz** com várias perguntas, alternativa correta e filtro por Abertos e Fechados. | Importante | Tela 6.3 |
| RF-ENQ-10 | Exibir pontuação do quiz ao participante e classificação ao criador. | Importante | Proposta |
| RF-ENQ-11 | Exportar os resultados, sem identificar votantes nas anônimas. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Data de início | Data e hora | Sim | – |
| Data da validade | Data e hora | Sim | Posterior ao início |
| Pergunta | Texto | Sim | Até 500 caracteres |
| Respostas | Lista de textos | Sim | Mínimo de 2 |
| Voto anônimo | Sim/Não | Sim | Padrão: Não |

**Regras de negócio**

- **RN-ENQ-01:** Em enquete anônima, o sistema guarda quem votou separado do voto, sem ligação entre os dois.
- **RN-ENQ-02:** O anonimato não pode ser alterado depois do primeiro voto.
- **RN-ENQ-03:** Enquete anônima com menos de 5 votos não exibe resultado segmentado, para evitar identificação.
- **RN-ENQ-04:** Pergunta e respostas não podem ser alteradas após o primeiro voto.

**Diagrama: Enquete, da criação ao resultado**

```mermaid
flowchart TD
    A[Cria a enquete] --> B[Define período, respostas e público]
    B --> C{Anônima?}
    C -- Sim --> D[Voto guardado sem identificação]
    C -- Não --> E[Voto ligado ao usuário]
    D --> F[Publicada na data de início]
    E --> F
    F --> G{Usuário já votou?}
    G -- Sim --> H[Exibe resultado parcial]
    G -- Não --> I[Vota]
    I --> H
    F --> J[Validade atingida]
    J --> K[Fechada, com resultado final]
```

#### 5.2.5 Eventos e Sorteios (EVE)

Divulgação de eventos internos com confirmação de presença, e sorteios de prêmios com inscrição. A lista de eventos estava vazia nas telas; a de sorteios tinha exemplos.

**Fase:** 2 · **Atores:** Colaborador, Organizador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-EVE-01 | Listar eventos separados em Próximos, Em Andamento e Realizados. | Essencial | Tela 7 |
| RF-EVE-02 | Filtrar por hoje, últimos 7 dias, este mês, mês específico e categoria. | Essencial | Tela 7 |
| RF-EVE-03 | Criar evento e convidar o público. | Essencial | Site |
| RF-EVE-04 | Permitir confirmar ou recusar presença e exibir as confirmações. | Essencial | Site |
| RF-EVE-05 | Permitir que participantes enviem fotos e interajam no evento. | Importante | Site |
| RF-EVE-06 | Limitar vagas e manter lista de espera. | Importante | Proposta |
| RF-EVE-07 | Adicionar o evento à Agenda do participante. | Importante | Proposta |
| RF-EVE-08 | Listar sorteios com prazo de inscrição, data do sorteio e quantidade de prêmios. | Importante | Tela 7.1 |
| RF-EVE-09 | Permitir inscrever-se em um sorteio até a data limite. | Importante | Tela 7.1 |
| RF-EVE-10 | Realizar o sorteio e publicar os ganhadores. | Importante | Tela 7.1 |
| RF-EVE-11 | Exibir **Minhas Participações**, em eventos e em sorteios. | Importante | Tela 7.2 |
| RF-EVE-12 | Divulgar sorteios no feed com imagem, data e horário. | Importante | Tela 20 |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título, descrição, imagem | Texto, texto rico, imagem | Título | – |
| Início e término | Data e hora | Sim | Término posterior ao início |
| Local | Texto ou link | Sim | Presencial ou online |
| Vagas | Número | Não | Vazio: sem limite |
| Inscrições até (sorteio) | Data e hora | Sim | Anterior ao sorteio |
| Quantidade de prêmios | Número | Sim | Mínimo 1 |

**Regras de negócio**

- **RN-EVE-01:** O sorteio usa gerador aleatório criptográfico e guarda lista de inscritos, data, responsável e resultado.
- **RN-EVE-02:** Cada pessoa tem uma inscrição por sorteio e ganha no máximo um prêmio em cada um.
- **RN-EVE-03:** Se houver menos inscritos do que prêmios, todos são contemplados e o restante fica registrado como não entregue.

**Diagrama: Sorteio**

```mermaid
flowchart TD
    A[Organizador cria o sorteio] --> B[Divulgação no feed]
    B --> C[Colaborador se inscreve]
    C --> D{Prazo encerrado?}
    D -- Não --> C
    D -- Sim --> E[Lista de inscritos congelada]
    E --> F[Data do sorteio]
    F --> G[Sorteia conforme a quantidade de prêmios]
    G --> H[Registra em auditoria]
    H --> I[Publica e notifica os ganhadores]
```

**Diagrama: Participação em evento**

```mermaid
flowchart LR
    A[Convite recebido] --> B{Resposta}
    B -- Recusa --> C[Registra ausência]
    B -- Confirma --> D{Há vagas?}
    D -- Sim --> E[Presença confirmada]
    D -- Não --> F[Lista de espera]
    F -- Vaga liberada --> E
    E --> G[Incluído na Agenda]
    G --> H[Evento realizado]
    H --> I[Fotos e comentários]
```

#### 5.2.6 Galerias (GAL)

Acervo de fotos e vídeos dos eventos e campanhas da empresa, organizado por categorias.

**Fase:** 2 · **Atores:** Colaborador, Gestor do módulo

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-GAL-01 | Exibir álbuns de fotos com capa, título, quantidade de fotos e de visualizações. | Essencial | Tela 8 |
| RF-GAL-02 | Exibir vídeos com player, título, categoria, data, descrição e visualizações. | Essencial | Tela 8.1 |
| RF-GAL-03 | Filtrar por categoria e entre Meus álbuns (ou Meus vídeos) e Todos. | Essencial | Tela 8 |
| RF-GAL-04 | Criar álbum com título, categoria, data de publicação, descrição, fotos e visibilidade. | Essencial | Tela 8.2 |
| RF-GAL-05 | Restringir o álbum por unidade, cargo, departamento e segmento. | Essencial | Tela 8.3 |
| RF-GAL-06 | Cadastrar vídeo por envio de arquivo ou link. | Essencial | Tela 8.1 |
| RF-GAL-07 | Criar categorias com ícone, separadas para fotos e vídeos. | Importante | Tela 8 |
| RF-GAL-08 | Enviar várias fotos de uma vez, com progresso e reprocessamento das que falharem. | Importante | Proposta |
| RF-GAL-09 | Permitir que uma pessoa peça a remoção de uma foto em que aparece. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título | Texto | Sim | – |
| Categoria | Lista | Sim | – |
| Data da publicação | Data | Sim | Padrão: hoje |
| Fotos | Arquivos de imagem | Sim | JPG, PNG ou WEBP |

**Regras de negócio**

- **RN-GAL-01:** O sistema gera miniaturas e remove metadados de localização das fotos.
- **RN-GAL-02:** O uso de imagem deve ter base legal registrada. O pedido de remoção segue o fluxo do módulo LGP.

**Diagrama: Publicação de álbum**

```mermaid
flowchart LR
    A[Adicionar] --> B{Fotos ou vídeo?}
    B -- Fotos --> C[Título, categoria e fotos]
    B -- Vídeo --> D[Título, categoria e arquivo ou link]
    C --> E[Define visibilidade]
    D --> E
    E --> F[Processa mídia e miniaturas]
    F --> G[Publica]
    G --> H[Conta visualizações]
```

#### 5.2.7 Institucional (INS)

Página da empresa: quem é, missão, visão, valores, fotos e unidades.

**Fase:** 1 · **Atores:** Colaborador, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-INS-01 | Exibir capa, logotipo, razão social, CNPJ, endereço, ramo de atividade e data de fundação. | Essencial | Tela 9 |
| RF-INS-02 | Exibir missão, visão e valores. | Essencial | Tela 9.1 |
| RF-INS-03 | Exibir fotos institucionais, com paginação. | Importante | Tela 9.2 |
| RF-INS-04 | Listar **unidades** com foto, responsável, CNPJ, e-mail, endereço, cidade, estado e telefone. | Essencial | Tela 9.3 |
| RF-INS-05 | Oferecer link para o site oficial. | Desejável | Tela 9 |
| RF-INS-06 | Publicar políticas internas, organograma, calendário de ações e documentos institucionais. | Importante | Site |
| RF-INS-07 | Permitir ao administrador editar todo o conteúdo sem apoio técnico. | Essencial | Proposta |
| RF-INS-08 | Exibir as unidades em mapa. | Importante | Proposta |

**Regras de negócio**

- **RN-INS-01:** O cadastro de unidades é único e reaproveitado nos perfis, filtros e relatórios.

**Diagrama: Manutenção do conteúdo institucional**

```mermaid
flowchart LR
    A[Administrador edita a seção] --> B[Pré-visualiza]
    B --> C{Aprova?}
    C -- Não --> A
    C -- Sim --> D[Publica nova versão]
    D --> E[Versão anterior fica no histórico]
```

#### 5.2.8 Notícias (NTC)

Portal de notícias corporativas, com categorias, interação e conteúdo sugerido.

**Fase:** 1 · **Atores:** Colaborador, Redator, Aprovador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-NTC-01 | Listar notícias com imagem, autor, data, título, resumo, categoria e número de comentários. | Essencial | Tela 10 |
| RF-NTC-02 | Filtrar por período, categoria e assunto. | Essencial | Tela 10 |
| RF-NTC-03 | Exibir a notícia com autor, data, categoria, imagem e texto completo. | Essencial | Tela 10.1 |
| RF-NTC-04 | Permitir imprimir e enviar por e-mail. | Importante | Tela 10.1 |
| RF-NTC-05 | Permitir escolher o idioma da notícia. | Desejável | Tela 10.1 |
| RF-NTC-06 | Permitir reagir, comentar e avaliar se o conteúdo foi útil (sim ou não). | Essencial | Tela 10.2 |
| RF-NTC-07 | Exibir **conteúdo sugerido** ao lado da notícia. | Importante | Tela 10.1 |
| RF-NTC-08 | Criar, agendar, destacar e despublicar notícias, com visibilidade definida. | Essencial | Proposta |
| RF-NTC-09 | Permitir aprovação antes da publicação, configurável por categoria. | Importante | Proposta |
| RF-NTC-10 | Publicar notícias para o público externo (ver módulo EXT). | Importante | Site |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título | Texto | Sim | Até 150 caracteres |
| Resumo | Texto | Não | Gerado do início do texto se vazio |
| Categoria | Lista | Sim | Ex.: Endomarketing, Produtividade |
| Imagem de capa | Imagem | Não | Exige texto alternativo |
| Publicação / Expiração | Data e hora | Publicação sim | – |

**Regras de negócio**

- **RN-NTC-01:** Editar uma notícia publicada guarda a versão anterior e exibe a data da última alteração.
- **RN-NTC-02:** O envio por e-mail só alcança pessoas com acesso à notícia.

**Diagrama: Publicação de notícia**

```mermaid
flowchart TD
    A[Redator escreve] --> B[Define categoria e público]
    B --> C{Categoria exige aprovação?}
    C -- Sim --> D[Aprovador analisa]
    D -- Devolve --> A
    D -- Aprova --> E{Agendada?}
    C -- Não --> E
    E -- Sim --> F[Aguarda a data]
    F --> G[Publicada]
    E -- Não --> G
    G --> H[Reações, comentários e avaliação]
    G --> I[Expira ou é despublicada]
```

#### 5.2.9 Chat e reuniões online (CHT)

Conversa em tempo real e videoconferência. Não há telas; o site do VivaIntra os apresenta como recursos em destaque.

**Fase:** 3 · **Atores:** Colaborador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-CHT-01 | Conversar individualmente e em grupo. | Importante | Site |
| RF-CHT-02 | Enviar arquivos na conversa. | Importante | Site |
| RF-CHT-03 | Responder a uma mensagem específica. | Importante | Site |
| RF-CHT-04 | Indicar presença, entrega e leitura. | Importante | Proposta |
| RF-CHT-05 | Criar grupos, com administradores e entrada e saída de participantes. | Importante | Proposta |
| RF-CHT-06 | Buscar no histórico de conversas. | Importante | Proposta |
| RF-CHT-07 | Realizar videoconferência individual ou em grupo. | Importante | Site |
| RF-CHT-08 | Agendar reunião online pela Agenda e gerar o link automaticamente. | Desejável | Proposta |

**Regras de negócio**

- **RN-CHT-01:** Só participantes acessam a conversa. Acesso por auditoria exige motivo, dupla autorização e registro.
- **RN-CHT-02:** Mensagem apagada deixa a marca "mensagem removida".
- **RN-CHT-03:** Recomenda-se integrar uma solução de vídeo existente em vez de construir uma própria.

**Diagrama: Envio de mensagem**

```mermaid
sequenceDiagram
    actor A as Remetente
    participant S as Serviço de chat
    participant N as Notificações
    actor B as Destinatário
    A->>S: Envia mensagem
    S->>S: Valida participação e grava
    S-->>A: Confirma envio
    alt Destinatário conectado
        S-->>B: Entrega em tempo real
        B-->>S: Confirma leitura
        S-->>A: Atualiza para lida
    else Desconectado
        S->>N: Solicita push
        N-->>B: Notifica
    end
```

#### 5.2.10 Canais editoriais: blog, banners, hotsite, newsletter e TV corporativa (CAN)

Canais adicionais que reaproveitam o mesmo conteúdo. Só os banners aparecem nas telas; os demais constam no site. **O requisito de gestão de banners deve ser entregue já na Fase 1**, porque a página inicial depende dele; o restante fica na Fase 3.

**Fase:** 3 · **Atores:** Gestor de comunicação, Colaborador, Visitante (TV)

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-CAN-01 | Gerenciar **banners** da página inicial e do login, com imagem, título, categoria, link, período e ordem. | Essencial | Tela 1 + Site |
| RF-CAN-02 | Criar **blogs** por tema ou público, com autores definidos. | Importante | Site |
| RF-CAN-03 | Criar **hotsite** de campanha, com página própria montada por blocos. | Desejável | Site |
| RF-CAN-04 | Criar e enviar **newsletters** por e-mail, manuais ou programadas. | Importante | Site |
| RF-CAN-05 | Medir envio, abertura e cliques das newsletters. | Importante | Proposta |
| RF-CAN-06 | Transmitir conteúdo na **TV corporativa** em recepção, espera e refeitório. | Desejável | Site |
| RF-CAN-07 | Montar a programação da TV com ordem, duração e período de cada item, por local. | Desejável | Proposta |
| RF-CAN-08 | Manter a TV exibindo o último conteúdo quando faltar conexão. | Desejável | Proposta |

**Regras de negócio**

- **RN-CAN-01:** Conteúdo privado ou com dados pessoais não pode ser incluído na TV corporativa.
- **RN-CAN-02:** Banner fora do período deixa de ser exibido automaticamente.

**Diagrama: Reaproveitamento de conteúdo entre canais**

```mermaid
flowchart LR
    A[Conteúdo aprovado] --> B[Banner]
    A --> C[Blog ou notícia]
    A --> D[Hotsite]
    A --> E[Newsletter]
    A --> F{É público e<br/>sem dados pessoais?}
    F -- Sim --> G[TV corporativa]
    F -- Não --> H[Bloqueado na TV]
    B --> I[Indicadores]
    C --> I
    D --> I
    E --> I
```

---

### 5.3 Produtividade

#### 5.3.1 Agenda (AGE)

Calendário pessoal com eventos, anotações, feriados e consulta à disponibilidade dos colegas.

**Fase:** 2 · **Atores:** Colaborador, Gestor do módulo

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-AGE-01 | Exibir calendário semanal por hora, com área para eventos de dia inteiro e marcador da hora atual. | Essencial | Tela 11 |
| RF-AGE-02 | Alternar a visualização, navegar entre períodos e voltar para hoje. | Importante | Tela 11 |
| RF-AGE-03 | Exibir os próximos compromissos (30 dias). | Essencial | Tela 11 |
| RF-AGE-04 | Criar evento com título, data e hora de início e de término. | Essencial | Telas 11.1, 11.2 |
| RF-AGE-05 | Convidar participantes e controlar aceite ou recusa. | Essencial | Site |
| RF-AGE-06 | Consultar a **disponibilidade** de um colega. | Essencial | Tela 11 |
| RF-AGE-07 | Criar **anotações** com título, etiquetas e texto rico. | Importante | Tela 11.3 |
| RF-AGE-08 | Exibir feriados. | Importante | Tela 11 |
| RF-AGE-09 | Criar eventos recorrentes, com local, descrição e lembrete. | Importante | Proposta |
| RF-AGE-10 | Oferecer relatórios e configurações do módulo. | Importante | Tela 11 |
| RF-AGE-11 | Sincronizar com Google Agenda e Microsoft 365. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título | Texto | Sim | – |
| Início / Término | Data e hora | Sim | Término posterior; padrão de 1 hora |
| Participantes | Usuários | Não | – |
| Etiquetas (anotação) | Etiquetas | Não | Separadas por vírgula |

**Regras de negócio**

- **RN-AGE-01:** A consulta de disponibilidade mostra só livre ou ocupado, sem revelar o assunto.
- **RN-AGE-02:** Anotações são privadas do autor.
- **RN-AGE-03:** Reservas de recursos confirmadas geram evento na agenda do solicitante.

**Diagrama: Agendar compromisso com colegas**

```mermaid
flowchart TD
    A[Adicionar evento] --> B[Informa título e horário]
    B --> C{Tem convidados?}
    C -- Não --> S[Salva na própria agenda]
    C -- Sim --> D[Consulta disponibilidade]
    D --> E{Há conflito?}
    E -- Sim --> F[Alerta e sugere horário]
    F --> B
    E -- Não --> G[Envia convites]
    G --> H{Resposta}
    H -- Aceita --> I[Entra na agenda do convidado]
    H -- Recusa --> J[Avisa o organizador]
```

#### 5.3.2 Base de Conhecimento (BAS)

Repositório de conhecimento com cinco tipos de conteúdo: **perguntas, artigos, manuais, vídeos e fluxos**. Tem busca com sugestões, assuntos, pontuação de quem contribui e controle de vencimento dos documentos.

**Fase:** 2 · **Atores:** Colaborador, Autor, Especialista, Gestor do módulo

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-BAS-01 | Exibir página inicial com busca em destaque, tópicos populares, totais por tipo, perguntas e artigos recentes. | Essencial | Tela 12 |
| RF-BAS-02 | Ao digitar uma pergunta, **sugerir conteúdos** que já a respondam, antes de permitir publicá-la. | Essencial | Tela 12.2 |
| RF-BAS-03 | Criar pergunta em duas etapas: texto e depois até 3 palavras relacionadas ou etiquetas próprias. | Essencial | Telas 12.4, 12.5 |
| RF-BAS-04 | Definir a visibilidade da pergunta. | Essencial | Tela 12.5 |
| RF-BAS-05 | Responder perguntas e listar Minhas perguntas, Perguntas que respondi e Não respondidas. | Essencial | Tela 12.3 |
| RF-BAS-06 | Permitir ao autor marcar a melhor resposta. | Importante | Proposta |
| RF-BAS-07 | Criar **artigo** com título, assunto, área, texto rico, vários anexos e vencimento. | Essencial | Telas 12.1, 12.6 |
| RF-BAS-08 | Criar **manual** com título, descrição, assunto, área, um anexo, compartilhamento e vencimento. | Essencial | Tela 12.3 |
| RF-BAS-09 | Organizar o manual em **tópicos**, cada um com seus arquivos. | Importante | Tela 12.3 |
| RF-BAS-10 | Cadastrar **vídeo** por link do YouTube ou outro tipo configurado. | Importante | Tela 12.8 |
| RF-BAS-11 | Criar **fluxo** com imagem de capa e anexo ou URL externa. | Importante | Tela 12.9 |
| RF-BAS-12 | Organizar o conteúdo por **assuntos** com ícone. | Essencial | Tela 12 |
| RF-BAS-13 | Listar conteúdo por tipo e exibir os mais acessados. | Essencial | Tela 12.10 |
| RF-BAS-14 | Exibir **Pendências** do usuário no módulo. | Essencial | Tela 12 |
| RF-BAS-15 | Pontuar contribuições e exibir a pontuação do usuário. | Importante | Tela 12.3 |
| RF-BAS-16 | Avisar o autor quando o documento se aproximar do **vencimento**. | Importante | Tela 12.3 |
| RF-BAS-17 | Controlar versões, com histórico e comparação. | Importante | Proposta |
| RF-BAS-18 | Exigir aprovação para publicar manuais e fluxos. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Pergunta | Texto | Sim | Até 500 caracteres; a tela mostra contador |
| Palavras relacionadas | Seleção | Sim | Até 3; etiqueta própria com no mínimo 5 caracteres |
| Título, Assunto, Área | Texto, lista, lista | Sim | – |
| Anexo do manual | Arquivo | Sim | Somente um; vários exigem tópicos |
| Compartilhar | Usuários | Não | – |
| Imagem do fluxo | Imagem | Não | JPEG, JPG ou PNG, até 2048x2048 pixels |
| Data de vencimento | Data | Não | Posterior à publicação |

**Regras de negócio**

- **RN-BAS-01:** Conteúdo vencido continua acessível, com aviso visível de "vencido", e vira pendência do autor até ser revisado.
- **RN-BAS-02:** Se nenhuma sugestão servir, o usuário confirma "nenhuma solução resolveu" e segue para publicar a pergunta.
- **RN-BAS-03:** A referência aceita arquivos de até 525 MB. Propõe-se 100 MB por padrão, configurável, e vídeos grandes por link.
- **RN-BAS-04:** Pontuação proposta: pergunta 1, resposta 3, melhor resposta 10, artigo ou manual 5. Valores configuráveis.

**Diagrama: Perguntar à base de conhecimento**

```mermaid
flowchart TD
    A[Usuário digita a dúvida] --> B[Busca conteúdos semelhantes]
    B --> C{Alguma sugestão resolve?}
    C -- Sim --> D[Abre o conteúdo]
    D --> Z[Fim]
    C -- Não --> E[Nenhuma solução resolveu]
    E --> F[Etapa 1: escreve a pergunta]
    F --> G[Etapa 2: escolhe até 3 palavras]
    G --> H[Define visibilidade e envia]
    H --> I[Notifica especialistas do assunto]
    I --> J[Colega responde]
    J --> K{Resolve?}
    K -- Não --> J
    K -- Sim --> L[Marca a melhor resposta]
    L --> M[Soma pontos]
    M --> N[Disponível para próximas buscas]
```

**Diagrama: Ciclo de vida de artigo, manual ou fluxo**

```mermaid
stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> EmAprovacao: enviar
    EmAprovacao --> Rascunho: devolver
    EmAprovacao --> Publicado: aprovar
    Publicado --> AVencer: 30 dias antes
    AVencer --> Vencido: chegou a data
    AVencer --> Publicado: revisado
    Vencido --> EmAprovacao: nova versão
    Publicado --> Arquivado: arquivar
    Vencido --> Arquivado: arquivar
    Arquivado --> [*]
    EmAprovacao: Em aprovação
    AVencer: A vencer
```

#### 5.3.3 Capacitação e Universidade Corporativa (CAP)

Treinamentos da empresa. As telas mostram os **Cursos Rápidos** e o painel de situação; o site descreve a Universidade Corporativa. Trilhas e avaliações são proposta para completar o ciclo.

**Fase:** 2 · **Atores:** Colaborador, Instrutor, RH, Gestor

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-CAP-01 | Exibir painel com quantidade de cursos Pendentes, Iniciados, Obrigatórios, Concluídos e Rápidos. | Essencial | Tela 13 |
| RF-CAP-02 | Organizar cursos por **área de conhecimento**. | Essencial | Tela 13 |
| RF-CAP-03 | Filtrar por Concluídos, Em Andamento e Todos, em grade ou lista. | Essencial | Tela 13 |
| RF-CAP-04 | Cadastrar **curso rápido** com nome, área, início, carga horária, local, link, descrição, capa e visibilidade. | Essencial | Tela 13.1 |
| RF-CAP-05 | Oferecer visibilidade Pública, Privada ou por **Convidados**. | Essencial | Tela 13.1 |
| RF-CAP-06 | Inscrever-se, iniciar, retomar e concluir cursos, com registro de progresso. | Essencial | Proposta |
| RF-CAP-07 | Emitir **certificado**, com segunda página opcional para a descrição. | Essencial | Tela 13.1 |
| RF-CAP-08 | Validar a autenticidade do certificado por código ou QR Code. | Importante | Proposta |
| RF-CAP-09 | Criar cursos completos, com módulos, aulas em vídeo, documentos e links. | Importante | Site |
| RF-CAP-10 | Criar **trilhas** que agrupam cursos em sequência. | Importante | Proposta |
| RF-CAP-11 | Aplicar avaliação com nota mínima e número de tentativas. | Importante | Proposta |
| RF-CAP-12 | Definir cursos **obrigatórios** por cargo ou departamento, com prazo. | Essencial | Tela 13 |
| RF-CAP-13 | Exibir ao gestor a situação de treinamento da equipe e exportar o relatório. | Importante | Proposta |
| RF-CAP-14 | Incluir automaticamente no currículo os cursos concluídos. | Desejável | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Nome do curso | Texto | Sim (\*) | – |
| Área de conhecimento | Lista | Sim (\*) | – |
| Data de início | Data e hora | Sim (\*) | – |
| Carga horária | Horas, minutos, segundos | Não | Exigida para emitir certificado |
| Local | Lista | Sim (\*) | Online ou presencial |
| Link do curso | URL | Sim (\*) se online | Somente HTTPS |
| Segunda página do certificado | Sim/Não | Não | Exibe campo de descrição |
| Imagem de capa | Imagem | Não | – |

**Regras de negócio**

- **RN-CAP-01:** O certificado só é emitido após 100% do conteúdo e aprovação na avaliação, quando houver.
- **RN-CAP-02:** Curso obrigatório vencido é comunicado ao colaborador e ao superior imediato.
- **RN-CAP-03:** Alterar um curso não muda certificados já emitidos.

**Diagrama: Realização de curso**

```mermaid
flowchart TD
    A[Colaborador abre Capacitação] --> B{Obrigatório ou livre?}
    B -- Obrigatório --> C[Lista de pendentes com prazo]
    B -- Livre --> D[Catálogo por área]
    C --> E[Inicia o curso]
    D --> E
    E --> F[Consome o conteúdo]
    F --> G{Concluiu 100%?}
    G -- Não --> H[Progresso salvo]
    H --> F
    G -- Sim --> I{Tem avaliação?}
    I -- Não --> L[Curso concluído]
    I -- Sim --> J[Faz a avaliação]
    J --> K{Atingiu a nota?}
    K -- Sim --> L
    K -- Não --> M{Restam tentativas?}
    M -- Sim --> F
    M -- Não --> N[Reprovado; gestor avisado]
    L --> O[Certificado emitido]
```

#### 5.3.4 Requisições (fluxos de trabalho) (REQ)

Motor de processos internos. Cada **fluxo** pertence a uma área e tem formulário e etapas próprios. As telas mostram exemplos como desligamento e movimentação de pessoal, solicitação de materiais, reembolso e demandas de marketing. É o módulo mais complexo do sistema.

**Fase:** 2 · **Atores:** Solicitante, Responsável pela etapa, Aprovador, Gestor do fluxo, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-REQ-01 | Abrir requisição escolhendo primeiro a **área** e depois o **fluxo**. | Essencial | Telas 14.2, 14.3 |
| RF-REQ-02 | Montar o **formulário dinamicamente** conforme o fluxo, com texto de ajuda por campo, observações e anexos. | Essencial | Telas 14.4, 14.5 |
| RF-REQ-03 | Oferecer "Saber mais sobre o fluxo", com etapas, responsáveis e prazos. | Importante | Tela 14.4 |
| RF-REQ-04 | Exibir caixa de entrada, caixa de saída, pendentes e todas, com quantidades. | Essencial | Tela 14 |
| RF-REQ-05 | Listar requisições com número, título, fluxo, situação, abertura, última alteração, criador, responsável e ações. | Essencial | Tela 14.1 |
| RF-REQ-06 | Exibir o **progresso por etapas** em cada requisição, com ícones das concluídas e da atual. | Essencial | Tela 14.1 |
| RF-REQ-07 | Sinalizar requisições **sem atualização** e há quantos dias. | Essencial | Tela 14.1 |
| RF-REQ-08 | Listar **Meus fluxos** com a quantidade de requisições em cada um. | Essencial | Tela 14 |
| RF-REQ-09 | Exibir indicadores com gráfico por fluxo e totais atribuídos a mim, pendentes e todos. | Importante | Tela 14 |
| RF-REQ-10 | Oferecer, por fluxo, as abas **Relatório, Indicadores e Produtividade**. | Importante | Tela 14.1 |
| RF-REQ-11 | Exportar o relatório com as respostas do formulário. | Importante | Tela 14.1 |
| RF-REQ-12 | Filtrar entre Em andamento, Arquivados e Todos. | Essencial | Tela 14.1 |
| RF-REQ-13 | Criar **etiquetas** pessoais para organizar requisições. | Importante | Tela 14 |
| RF-REQ-14 | Permitir **criar fluxos** com etapas, responsáveis e prazos conforme os processos da empresa. | Essencial | Site |
| RF-REQ-15 | Construir o formulário em editor visual, com tipos de campo, obrigatoriedade e ajuda. | Essencial | Proposta |
| RF-REQ-16 | Permitir **campos condicionais**. Na tela, o motivo da urgência só se aplica à criticidade Alta, mas o campo aparece sempre. | Essencial | Tela 14.4 + Proposta |
| RF-REQ-17 | Tratar cada etapa com aprovar, reprovar, devolver para ajuste, encaminhar e comentar. | Essencial | Proposta |
| RF-REQ-18 | Definir o responsável da etapa por pessoa, grupo, cargo ou superior imediato do solicitante. | Essencial | Proposta |
| RF-REQ-19 | Desviar o caminho conforme respostas (ex.: valor acima de um limite exige diretoria). | Importante | Proposta |
| RF-REQ-20 | Controlar prazos e pendências automaticamente, com alerta e escalonamento. | Essencial | Site |
| RF-REQ-21 | Registrar o histórico completo da requisição. | Essencial | Proposta |
| RF-REQ-22 | Permitir delegar aprovações durante férias ou ausência. | Importante | Proposta |
| RF-REQ-23 | Versionar fluxos: requisições abertas seguem a versão em que nasceram. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Área | Lista | Sim | Ex.: Financeiro, Jurídico, Marketing, RH |
| Fluxo | Lista | Sim | Só os liberados ao usuário |
| Título | Texto | Sim | Sugerido: fluxo e nome do solicitante |
| Campos do fluxo | Dinâmico | Por campo | Texto, texto longo, número, moeda, data, lista, múltipla escolha, usuário, arquivo |
| Observações | Texto rico | Não | – |
| Anexos | Arquivos | Por fluxo | Extensões da referência: pdf, doc, docx, xls, xlsx, xlsm, ppt, pptx, ppsx, jpg, jpeg, png, zip, 7z, rar, txt, csv, xml, eml, msg, mp3, mp4, wav, dwg e outras |

**Regras de negócio**

- **RN-REQ-01:** Cada requisição tem um único número e uma única etapa ativa, exceto em etapas paralelas.
- **RN-REQ-02:** O solicitante não aprova a própria requisição.
- **RN-REQ-03:** Devolver exige justificativa e suspende a contagem do prazo até o reenvio.
- **RN-REQ-04:** Fluxos com dados de saúde ou de desligamento, como os vistos nas telas, têm acesso restrito aos participantes e mascaramento nos relatórios.
- **RN-REQ-05:** Prazos contam em horas úteis, conforme o calendário da unidade.
- **RN-REQ-06:** Se a hierarquia não tiver superior imediato, a etapa vai para o gestor do fluxo, que é avisado.

**Diagrama: Tramitação de requisição**

```mermaid
flowchart TD
    A[Solicitante clica em Adicionar] --> B[Escolhe a área]
    B --> C[Escolhe o fluxo]
    C --> D[Preenche o formulário]
    D --> E{Válido?}
    E -- Não --> D
    E -- Sim --> F[Gera o número e inicia a etapa 1]
    F --> G[Notifica o responsável]
    G --> H{Decisão}
    H -- Devolve --> I[Solicitante ajusta]
    I --> G
    H -- Reprova --> J[Encerrada como reprovada]
    H -- Encaminha --> G
    H -- Aprova --> K{Há próxima etapa?}
    K -- Sim --> L[Avalia condições e avança]
    L --> G
    K -- Não --> M[Concluída]
    G -. prazo vencido .-> N[Alerta e escalona ao gestor]
    N -.-> H
    M --> O[Arquivo]
    J --> O
```

**Diagrama: Configuração de um novo fluxo**

```mermaid
flowchart LR
    A[Gestor cria o fluxo] --> B[Associa área e público]
    B --> C[Monta o formulário]
    C --> D[Define etapas e responsáveis]
    D --> E[Define prazos e condições]
    E --> F[Testa em simulação]
    F --> G{Aprovado?}
    G -- Não --> C
    G -- Sim --> H[Publica a versão]
```

**Diagrama: Estados da requisição**

```mermaid
stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> EmAndamento: enviar
    EmAndamento --> EmAndamento: avançar etapa
    EmAndamento --> Devolvida: devolver
    Devolvida --> EmAndamento: reenviar
    Devolvida --> Cancelada: cancelar
    EmAndamento --> Cancelada: cancelar
    EmAndamento --> Reprovada: reprovar
    EmAndamento --> Concluida: última etapa aprovada
    Concluida --> Arquivada
    Reprovada --> Arquivada
    Cancelada --> Arquivada
    Arquivada --> [*]
    EmAndamento: Em andamento
    Concluida: Concluída
```

#### 5.3.5 Reserva de Recursos (RES)

Reserva de salas, veículos, notebooks e periféricos por horário, em quatro passos: Recurso, Disponibilidade, Confirmar e Autorização.

**Fase:** 2 · **Atores:** Solicitante, Responsável pelo recurso, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-RES-01 | Listar recursos com foto, nome, responsáveis e ações (Visualizar, Reservar, Relatório). | Essencial | Tela 15 |
| RF-RES-02 | Filtrar por nome, data e horários e mostrar só os recursos livres no período. | Essencial | Tela 15 |
| RF-RES-03 | Agrupar recursos por tipo e exibir a quantidade de reservas do usuário em cada um. | Essencial | Tela 15 |
| RF-RES-04 | Exibir o detalhe com foto, descrição, regras de uso e **calendário colorido**: disponível, parcialmente disponível e indisponível. | Essencial | Telas 15.2, 15.3 |
| RF-RES-05 | Exibir os horários do dia com usuário, situação, finalidade e observação. | Essencial | Tela 15.3 |
| RF-RES-06 | Selecionar um ou mais horários do dia. | Essencial | Tela 15.4 |
| RF-RES-07 | Permitir **repetir** a reserva. | Importante | Tela 15.5 |
| RF-RES-08 | Informar finalidade, observações e anexo. | Essencial | Tela 15.5 |
| RF-RES-09 | Revisar e confirmar a reserva antes de enviar. | Essencial | Tela 15.6 |
| RF-RES-10 | Encaminhar para **autorização** quando o recurso tiver responsável. | Essencial | Tela 15.2 |
| RF-RES-11 | Exibir Minhas Reservas em Aprovadas, Aguardando, Rejeitadas e Pendentes. | Essencial | Tela 15.7 |
| RF-RES-12 | Cancelar reserva futura e liberar o horário. | Essencial | Proposta |
| RF-RES-13 | Exibir dashboard e relatório de uso por recurso. | Importante | Telas 15, 15.1 |
| RF-RES-14 | Cadastrar recursos com tipo, foto, descrição, horários, dias, responsáveis e antecedência. | Essencial | Proposta |
| RF-RES-15 | Registrar retirada e devolução de equipamentos e veículos, com estado e quilometragem. | Desejável | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Horários | Seleção múltipla | Sim (\*) | Blocos definidos no recurso |
| Repetir | Opção | Não | Diária, semanal ou mensal, com data final |
| Finalidade | Texto | Sim (\*) | – |
| Observações | Texto | Não | Ex.: número de pessoas |
| Anexo | Arquivo | Não | – |

**Regras de negócio**

- **RN-RES-01:** Duas reservas não podem ocupar o mesmo recurso e horário. A checagem é repetida na confirmação, em transação.
- **RN-RES-02:** Recurso sem responsável é aprovado automaticamente. Nas telas, salas sem responsável convivem com veículos e notebooks que o têm.
- **RN-RES-03:** Na referência, os blocos alternam entre 07:30 às 08:00 e 08:01 às 08:29. O MasterIntra usa blocos contínuos (07:30 às 08:00, 08:00 às 08:30), em que o fim não conflita com o início seguinte.
- **RN-RES-04:** Pedido aguardando bloqueia o horário por até 24 horas úteis; depois expira e é liberado.
- **RN-RES-05:** Em reserva recorrente, os conflitos são listados e o usuário decide seguir só com as datas livres.
- **RN-RES-06:** Sábados e domingos aparecem indisponíveis na referência. Os dias de uso são configuráveis por recurso.

**Diagrama: Reserva de recurso**

```mermaid
flowchart TD
    A[1. Recurso: filtra e escolhe] --> B[Consulta o calendário]
    B --> C{Dia disponível?}
    C -- Não --> B
    C -- Sim --> D[2. Disponibilidade: escolhe horários]
    D --> E[Informa finalidade e observações]
    E --> F{Repetir?}
    F -- Sim --> G[Define a recorrência e vê conflitos]
    G --> H[3. Confirmar: revisa]
    F -- Não --> H
    H --> I{Horário ainda livre?}
    I -- Não --> D
    I -- Sim --> J{Recurso tem responsável?}
    J -- Não --> K[Aprovada]
    J -- Sim --> L[4. Autorização: aguardando]
    L --> M{Decisão do responsável}
    M -- Aprova --> K
    M -- Rejeita --> N[Rejeitada com motivo]
    M -- Sem resposta --> O[Expira e libera]
    K --> P[Evento na Agenda]
```

**Diagrama: Estados da reserva**

```mermaid
stateDiagram-v2
    [*] --> Pendente: horários escolhidos
    Pendente --> Aguardando: exige autorização
    Pendente --> Aprovada: sem responsável
    Aguardando --> Aprovada: autorizar
    Aguardando --> Rejeitada: rejeitar
    Aguardando --> Expirada: sem resposta
    Aprovada --> Cancelada: cancelar
    Aprovada --> Utilizada: horário encerrado
    Rejeitada --> [*]
    Expirada --> [*]
    Cancelada --> [*]
    Utilizada --> [*]
```

#### 5.3.6 Softwares e links úteis (SOF)

Catálogo de atalhos para os sistemas da empresa e links externos, por categoria.

**Fase:** 1 · **Atores:** Colaborador, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-SOF-01 | Listar softwares por categoria, com ícone, nome e quantidade, em blocos que expandem. | Essencial | Tela 16 |
| RF-SOF-02 | Abrir o sistema em nova aba. | Essencial | Tela 16.1 |
| RF-SOF-03 | Marcar e desmarcar **favoritos** e exibi-los no menu. | Essencial | Tela 16.1 |
| RF-SOF-04 | Exibir os mais acessados. | Importante | Tela 16 |
| RF-SOF-05 | Buscar softwares. | Essencial | Tela 16 |
| RF-SOF-06 | Cadastrar categorias e softwares com nome, ícone, URL, descrição e visibilidade. | Essencial | Proposta |
| RF-SOF-07 | Reunir links úteis por categoria. | Importante | Site |
| RF-SOF-08 | Verificar periodicamente se os links respondem e avisar o administrador. | Desejável | Proposta |

**Regras de negócio**

- **RN-SOF-01:** Só URLs HTTPS ou endereços internos autorizados podem ser cadastrados.
- **RN-SOF-02:** O usuário vê apenas os softwares liberados para seu perfil.

**Diagrama: Acesso a software**

```mermaid
flowchart LR
    A[Abre Softwares] --> B{Está nos favoritos<br/>ou mais acessados?}
    B -- Sim --> D[Clica no atalho]
    B -- Não --> C[Busca ou expande a categoria]
    C --> D
    D --> E[Registra o acesso]
    E --> F[Abre em nova aba]
```

#### 5.3.7 Tarefas (TAR)

Gestão de atividades por área ou projeto, com responsáveis, prazos e horas.

**Fase:** 2 · **Atores:** Colaborador, Responsável pela área, Participante

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-TAR-01 | Exibir caixa de entrada, caixa de saída, vencidas e todas as áreas. | Essencial | Tela 17 |
| RF-TAR-02 | Criar tarefa com título, área, pessoa, prioridade, estimativa, entrega, anexos, etiquetas e descrição. | Essencial | Tela 17.2 |
| RF-TAR-03 | Permitir bloquear novos anexos após a criação. | Importante | Tela 17.2 |
| RF-TAR-04 | Filtrar entre Hoje, Esta semana e Todas, em grade ou lista. | Essencial | Tela 17 |
| RF-TAR-05 | Exibir gráfico por área e totais a fazer, vencidas e áreas. | Essencial | Tela 17 |
| RF-TAR-06 | Exibir a página da **área ou projeto** com abas Home, Tarefas e Relatório. | Essencial | Tela 17.1 |
| RF-TAR-07 | Exibir totais da área: a fazer, em andamento, vencidas, não atribuídas e arquivadas. | Essencial | Tela 17.1 |
| RF-TAR-08 | Exibir as **últimas atividades** da área. | Essencial | Tela 17.1 |
| RF-TAR-09 | Exibir detalhes da área: descrição, horas estimadas e executadas, status, período, responsável e participantes. | Essencial | Tela 17.1 |
| RF-TAR-10 | Alterar o status, comentar e registrar horas. | Essencial | Proposta |
| RF-TAR-11 | Exibir quadro **Kanban** com arrastar e soltar. | Importante | Proposta |
| RF-TAR-12 | Criar subtarefas e listas de verificação. | Importante | Proposta |
| RF-TAR-13 | Criar tarefas recorrentes. | Desejável | Proposta |
| RF-TAR-14 | Exportar tarefas. | Importante | Tela 17 |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título | Texto | Sim | – |
| Área / Projeto | Lista | Não | Vazio: tarefa pessoal |
| Pessoa | Usuário | Não | Vazio: não atribuída |
| Prioridade | Lista | Sim | Baixa, Média, Alta, Urgente |
| Estimativa | Lista (horas) | Não | – |
| Data de entrega | Data | Não | Alerta se for passada |

**Regras de negócio**

- **RN-TAR-01:** Tarefa com entrega passada e não concluída é marcada como vencida.
- **RN-TAR-02:** Só participantes veem as tarefas da área. O status Ativo da área permite novas tarefas.
- **RN-TAR-03:** Horas executadas da área são a soma dos registros das suas tarefas.

**Diagrama: Ciclo de uma tarefa**

```mermaid
flowchart TD
    A[Cria a tarefa] --> B{Tem responsável?}
    B -- Não --> C[Não atribuída]
    C --> D[Participante assume ou gestor atribui]
    B -- Sim --> E[A fazer]
    D --> E
    E --> F[Em andamento]
    F --> G[Registra horas e comentários]
    G --> H{Concluída?}
    H -- Não --> F
    H -- Sim --> I[Avisa o criador]
    I --> J{Criador aceita?}
    J -- Reabre --> F
    J -- Aceita --> K[Concluída e arquivada]
    E -. passou da entrega .-> V[Vencida, com alerta]
    F -. passou da entrega .-> V
```

#### 5.3.8 Diretório de arquivos (ARQ)

Armazenamento de documentos com controle de acesso por pasta e arquivo. Sem tela; consta como destaque no site.

**Fase:** 2 · **Atores:** Colaborador, Gestor de pasta

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-ARQ-01 | Organizar arquivos em pastas e subpastas. | Importante | Site |
| RF-ARQ-02 | Definir permissões por pasta e **individuais por arquivo**: ver, baixar, enviar e gerenciar. | Essencial | Site |
| RF-ARQ-03 | Enviar vários arquivos por arrastar e soltar. | Importante | Proposta |
| RF-ARQ-04 | Visualizar PDF, imagem e vídeo sem baixar. | Importante | Proposta |
| RF-ARQ-05 | Manter versões e restaurar uma anterior. | Importante | Proposta |
| RF-ARQ-06 | Buscar por nome, tipo, autor, data e conteúdo do texto. | Importante | Proposta |
| RF-ARQ-07 | Registrar downloads. | Importante | Site |
| RF-ARQ-08 | Enviar excluídos para lixeira por 30 dias. | Importante | Proposta |

**Regras de negócio**

- **RN-ARQ-01:** A subpasta herda as permissões da pasta, salvo quando redefinidas.
- **RN-ARQ-02:** Todo arquivo passa por antivírus antes de ficar disponível.
- **RN-ARQ-03:** Links de download expiram e são ligados ao usuário.

**Diagrama: Envio e acesso a arquivo**

```mermaid
flowchart TD
    A[Envia arquivo] --> B{Pode enviar na pasta?}
    B -- Não --> X[Recusa]
    B -- Sim --> C[Valida tipo e tamanho]
    C --> D[Verifica antivírus]
    D -- Ameaça --> Q[Quarentena e alerta]
    D -- Limpo --> E{Mesmo nome?}
    E -- Sim --> F[Cria nova versão]
    E -- Não --> G[Cria arquivo]
    F --> H[Disponível conforme permissão]
    G --> H
    H --> I[Visualização e download registrados]
```

#### 5.3.9 Help Desk (HLP)

Canal de chamados internos com grupos de atendimento e SLA. Sem tela; consta no site.

**Fase:** 3 · **Atores:** Solicitante, Atendente, Coordenador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-HLP-01 | Abrir chamado para um **grupo de atendimento**. | Importante | Site |
| RF-HLP-02 | Classificar por categoria, impacto e urgência e calcular a prioridade. | Importante | Proposta |
| RF-HLP-03 | Acompanhar o **SLA** de primeira resposta e de solução. | Importante | Site |
| RF-HLP-04 | Assumir, transferir, pausar, resolver e reabrir chamados. | Importante | Proposta |
| RF-HLP-05 | Conversar no chamado, com notas internas visíveis só à equipe. | Importante | Proposta |
| RF-HLP-06 | Sugerir artigos da Base de Conhecimento antes da abertura. | Importante | Proposta |
| RF-HLP-07 | Coletar avaliação de satisfação. | Importante | Proposta |
| RF-HLP-08 | Exibir painel com volume, cumprimento de SLA e tempo médio. | Importante | Proposta |

**Regras de negócio**

- **RN-HLP-01:** O SLA pausa enquanto o chamado aguarda o solicitante.
- **RN-HLP-02:** Chamado resolvido sem retorno em 3 dias úteis é encerrado. Pode ser reaberto em até 7 dias.
- **RN-HLP-03:** Nas telas, a empresa já usa um sistema de chamados externo, acessado por Softwares. Decidir entre construir este módulo ou integrar.

**Diagrama: Atendimento de chamado**

```mermaid
flowchart TD
    A[Descreve o problema] --> B{Artigo sugerido resolve?}
    B -- Sim --> Z[Fim sem chamado]
    B -- Não --> C[Abre chamado para o grupo]
    C --> D[Calcula prioridade e SLA]
    D --> E[Atendente assume]
    E --> F{Falta informação?}
    F -- Sim --> G[Aguarda solicitante; SLA pausado]
    G --> E
    F -- Não --> H[Resolve]
    H --> I{Solicitante confirma?}
    I -- Não --> E
    I -- Sim ou sem retorno --> J[Encerrado]
    J --> K[Avaliação]
    E -. perto do limite .-> L[Alerta o coordenador]
```

#### 5.3.10 Biblioteca (BIB)

Acervo de livros e materiais físicos e digitais. Sem tela; consta no site.

**Fase:** 3 · **Atores:** Leitor, Bibliotecário

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-BIB-01 | Cadastrar materiais físicos e digitais. | Desejável | Site |
| RF-BIB-02 | Buscar por título, autor, assunto e disponibilidade. | Desejável | Proposta |
| RF-BIB-03 | Solicitar empréstimo, renovar e devolver. | Desejável | Proposta |
| RF-BIB-04 | Reservar item emprestado e entrar na fila. | Desejável | Proposta |
| RF-BIB-05 | Ler ou baixar materiais digitais. | Desejável | Proposta |
| RF-BIB-06 | Avaliar e comentar obras. | Desejável | Proposta |
| RF-BIB-07 | Avisar sobre vencimento e atraso. | Desejável | Proposta |

**Regras de negócio**

- **RN-BIB-01:** Limite proposto: 2 itens por pessoa, por 15 dias, com uma renovação se não houver fila.
- **RN-BIB-02:** Leitor com item atrasado não faz novo empréstimo.

**Diagrama: Empréstimo**

```mermaid
flowchart LR
    A[Busca a obra] --> B{Tipo}
    B -- Digital --> C[Lê ou baixa]
    B -- Física --> D{Disponível?}
    D -- Não --> E[Entra na fila]
    E --> F[Avisado quando devolvida]
    F --> G[Empréstimo]
    D -- Sim --> G
    G --> H{Renova?}
    H -- Sim --> G
    H -- Não --> I[Devolução]
```

#### 5.3.11 Auditoria de processos (AUD)

Verificação de processos internos com listas de verificação e planos de ação. O site só cita o recurso; o detalhamento é proposta. Não confundir com a trilha de auditoria técnica, tratada em ADM e nos requisitos não funcionais.

**Fase:** 3 · **Atores:** Auditor, Auditado, Gestor da qualidade

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-AUD-01 | Planejar auditorias de processos internos. | Desejável | Site |
| RF-AUD-02 | Criar modelos de lista de verificação com perguntas e peso. | Desejável | Proposta |
| RF-AUD-03 | Executar a auditoria registrando conformidade, evidência e observação. | Desejável | Proposta |
| RF-AUD-04 | Registrar não conformidades com responsável e prazo. | Desejável | Proposta |
| RF-AUD-05 | Acompanhar o plano de ação e verificar a eficácia. | Desejável | Proposta |
| RF-AUD-06 | Emitir relatório com nota e histórico comparativo. | Desejável | Proposta |

**Regras de negócio**

- **RN-AUD-01:** O auditor não audita o próprio departamento.
- **RN-AUD-02:** Não conformidade só é encerrada após verificação por alguém diferente do executor.

**Diagrama: Auditoria e plano de ação**

```mermaid
flowchart TD
    A[Planeja] --> B[Aplica a lista de verificação]
    B --> C{Conforme?}
    C -- Sim --> D[Registra evidência]
    C -- Não --> E[Abre não conformidade]
    E --> F[Plano de ação]
    F --> G[Executa]
    G --> H{Eficaz?}
    H -- Não --> F
    H -- Sim --> I[Encerra]
    D --> J[Relatório]
    I --> J
```

---

### 5.4 Colaboração

#### 5.4.1 Social (Linha do Tempo) (SOC)

Rede social interna. O feed mistura publicações das pessoas com cartões gerados pelo sistema, como tempo de casa e sorteios.

**Fase:** 1 · **Atores:** Colaborador, Moderador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-SOC-01 | Publicar texto com vídeo, foto, marcação de pessoas, emoji e agendamento, conforme os ícones do compositor. | Essencial | Tela 20 |
| RF-SOC-02 | Definir a visibilidade da publicação. | Essencial | Tela 20 |
| RF-SOC-03 | Criar enquete pelo compositor. | Importante | Tela 20 |
| RF-SOC-04 | Exibir o feed em ordem cronológica, com carregamento contínuo. | Essencial | Tela 20 |
| RF-SOC-05 | Reagir e comentar. | Essencial | Tela 20 |
| RF-SOC-06 | Exibir **cartões automáticos** de tempo de casa, sorteios e outros módulos. | Essencial | Tela 20 |
| RF-SOC-07 | Baixar a imagem do cartão automático. | Desejável | Tela 20 |
| RF-SOC-08 | Publicar na linha do tempo de um colega. | Essencial | Tela 1 |
| RF-SOC-09 | Editar e excluir a própria publicação. | Essencial | Proposta |
| RF-SOC-10 | Denunciar publicação ou comentário. | Essencial | Proposta |
| RF-SOC-11 | Permitir ao moderador ocultar ou remover conteúdo, com motivo. | Essencial | Proposta |
| RF-SOC-12 | Fixar publicação no topo por período definido. | Importante | Proposta |

**Regras de negócio**

- **RN-SOC-01:** Publicação denunciada continua visível até análise, salvo se atingir o número de denúncias configurado (padrão: 5).
- **RN-SOC-02:** O autor é avisado da remoção e do motivo.
- **RN-SOC-03:** Publicação editada exibe a marca "editado".

**Diagrama: Publicação e moderação**

```mermaid
flowchart TD
    A[Escreve a publicação] --> B[Adiciona mídia, marcações e público]
    B --> C{Agendar?}
    C -- Sim --> D[Aguarda horário]
    D --> E[Publicada no feed]
    C -- Não --> E
    E --> F[Colegas reagem e comentam]
    E --> G{Denunciada?}
    G -- Sim --> H[Moderador analisa]
    H -- Procede --> I[Remove e avisa o autor]
    H -- Não procede --> E
```

#### 5.4.2 Aniversariantes e tempo de casa (ANI)

Lista de aniversários de nascimento e de empresa, com envio de felicitações.

**Fase:** 1 · **Atores:** Colaborador, Sistema

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-ANI-01 | Listar aniversariantes com foto, nome, unidade, departamento, cargo e dia. | Essencial | Tela 18 |
| RF-ANI-02 | Filtrar por hoje, semana, últimos 7 dias, este mês, próximos, próximos 15 e 30 dias, e por mês. | Essencial | Tela 18 |
| RF-ANI-03 | Enviar mensagem de parabéns, publicada na linha do tempo da pessoa. | Essencial | Tela 18.1 |
| RF-ANI-04 | Listar **tempo de casa**. | Essencial | Tela 18 |
| RF-ANI-05 | Listar aniversários dos contatos externos da empresa. | Desejável | Tela 18 |
| RF-ANI-06 | Publicar automaticamente no feed os aniversários e marcos de tempo de casa. | Essencial | Tela 20 + Site |
| RF-ANI-07 | Avisar o gestor sobre aniversários da equipe. | Importante | Proposta |

**Regras de negócio**

- **RN-ANI-01:** O ano de nascimento e a idade nunca são exibidos.
- **RN-ANI-02:** Quem ocultou o aniversário na privacidade não aparece nem gera publicação.
- **RN-ANI-03:** Pessoas do mesmo dia são agrupadas em um único cartão de tempo de casa, como na tela.

**Diagrama: Rotina diária de comemorações**

```mermaid
flowchart TD
    A[Rotina da madrugada] --> B[Busca aniversários e tempo de casa do dia]
    B --> C{Pessoa permite exibir?}
    C -- Não --> D[Ignora]
    C -- Sim --> E[Gera cartão no feed]
    E --> F[Notifica colegas do departamento]
    F --> G[Colega envia mensagem]
    G --> H[Publica na linha do tempo da pessoa]
```

#### 5.4.3 Caixa de Ideias (IDE)

Campanhas para coletar sugestões, com avaliação e premiação.

**Fase:** 2 · **Atores:** Colaborador, Responsável pela campanha, Avaliador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-IDE-01 | Listar **campanhas** com título, período, quantidade de ideias, situação, responsável e descrição. | Essencial | Tela 19 |
| RF-IDE-02 | Enviar ideia para campanha aberta e desabilitar o envio na encerrada. | Essencial | Tela 19 |
| RF-IDE-03 | Listar **ideias** enviadas. | Essencial | Tela 19 |
| RF-IDE-04 | Criar campanha com período, público, critérios e premiação. | Essencial | Proposta |
| RF-IDE-05 | Votar e comentar ideias. | Importante | Proposta |
| RF-IDE-06 | Avaliar ideias por critérios e atribuir situação. | Importante | Proposta |
| RF-IDE-07 | Premiar as melhores ideias. | Importante | Site |
| RF-IDE-08 | Transformar ideia aprovada em tarefa. | Importante | Proposta |
| RF-IDE-09 | Permitir envio anônimo, se a campanha aceitar. | Desejável | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Título e descrição da ideia | Texto, texto rico | Sim | – |
| Anexo | Arquivo | Não | – |
| Início e término (campanha) | Data | Sim | Término posterior ao início |

**Regras de negócio**

- **RN-IDE-01:** Fora do período da campanha não se envia nem vota.
- **RN-IDE-02:** Toda ideia recebe retorno ao autor, mesmo quando recusada.

**Diagrama: Da campanha à implantação**

```mermaid
flowchart TD
    A[Cria a campanha] --> B[Publica e notifica]
    B --> C[Colaboradores enviam ideias]
    C --> D[Votos e comentários]
    D --> E{Prazo encerrado?}
    E -- Não --> C
    E -- Sim --> F[Avaliação por critérios]
    F --> G{Aprovada?}
    G -- Não --> H[Retorno ao autor]
    G -- Sim --> I[Premiação]
    I --> J[Vira tarefa de implantação]
    J --> K[Divulga o resultado]
```

#### 5.4.4 Stories, reconhecimento, classificados e comunidades (ENG)

Recursos adicionais de engajamento citados no site e sem tela.

**Fase:** 3 · **Atores:** Colaborador, Moderador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-ENG-01 | Publicar **stories** em foto ou vídeo. | Desejável | Site |
| RF-ENG-02 | **Reconhecer** um colega e compartilhar na linha do tempo. | Importante | Site |
| RF-ENG-03 | Associar o reconhecimento a um valor da empresa e exibir selos no perfil. | Desejável | Proposta |
| RF-ENG-04 | Publicar **classificados** com título, categoria, fotos, preço e contato. | Desejável | Site |
| RF-ENG-05 | Criar **comunidades** por tema, abertas ou por convite. | Desejável | Site |
| RF-ENG-06 | Moderar os quatro recursos com as mesmas regras do módulo SOC. | Desejável | Proposta |

**Regras de negócio**

- **RN-ENG-01:** Story expira após 24 horas.
- **RN-ENG-02:** Ninguém reconhece a si mesmo. Limite proposto: 5 reconhecimentos por mês, por pessoa.
- **RN-ENG-03:** Classificado expira em 30 dias. A empresa não intermedeia a negociação.

**Diagrama: Reconhecimento**

```mermaid
flowchart LR
    A[Escolhe o colega] --> B[Escolhe o valor e escreve]
    B --> C{Dentro do limite mensal?}
    C -- Não --> D[Informa o limite]
    C -- Sim --> E[Selo no perfil]
    E --> F{Compartilhar?}
    F -- Sim --> G[Linha do tempo]
    F -- Não --> H[Só o colega e o gestor veem]
```

---

### 5.5 Recursos Humanos

#### 5.5.1 Holerite Online (HOL)

Consulta individual dos demonstrativos de pagamento. Os requisitos vêm do site e da documentação da API.

**Fase:** 3 · **Atores:** Colaborador, RH, Sistema de folha

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-HOL-01 | Consultar o próprio holerite por competência e tipo. | Importante | Site |
| RF-HOL-02 | Baixar em PDF. | Importante | Proposta |
| RF-HOL-03 | Importar holerites em **lote** por competência e tipo. | Importante | Site |
| RF-HOL-04 | Atualizar os dados ao reimportar a mesma competência e tipo. | Importante | Site |
| RF-HOL-05 | Configurar tipos (mensal, adiantamento, 13º, férias). | Importante | Site |
| RF-HOL-06 | Conferir a importação antes de publicar, com totais e inconsistências. | Importante | Proposta |
| RF-HOL-07 | Registrar ciência e apontar divergência ao RH. | Importante | Proposta |
| RF-HOL-08 | Notificar quando o holerite estiver disponível. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Tipo de holerite | Lista | Sim | – |
| Competência | Mês e ano | Sim | Não futura |
| Arquivo do lote | XML ou CSV | Sim | Validado pelo esquema definido |

**Regras de negócio**

- **RN-HOL-01:** Só o titular vê seu holerite. O RH acessa mediante permissão específica, com registro.
- **RN-HOL-02:** Abrir um holerite exige nova confirmação de identidade se o login tiver mais de 15 minutos.
- **RN-HOL-03:** Reimportar cria nova versão e preserva a anterior para auditoria.

**Diagrama: Importação de lote de holerites**

```mermaid
sequenceDiagram
    participant F as Sistema de folha
    participant A as API MasterIntra
    participant V as Processamento
    actor R as RH
    participant N as Notificações
    actor C as Colaborador
    F->>A: Envia lote (tipo, competência, arquivo)
    A-->>F: Recebido, com protocolo
    A->>V: Enfileira
    V->>V: Valida estrutura e associa colaboradores
    V-->>R: Relatório de conferência
    alt Há inconsistências
        R->>F: Solicita correção
    else Tudo certo
        R->>A: Publica a competência
        A->>N: Evento de publicação
        N-->>C: Holerite disponível
    end
```

#### 5.5.2 Documentos eletrônicos (DOC)

Documentos para leitura e assinatura, como políticas e termos. O manual do VivaIntra descreve este recurso.

**Fase:** 2 · **Atores:** Colaborador, Gestor de documentos

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-DOC-01 | Cadastrar documento em texto ou PDF, com categoria. | Essencial | Site |
| RF-DOC-02 | Definir quem assina: todos, departamentos ou cargos. | Essencial | Site |
| RF-DOC-03 | Publicar **nova versão** de documento existente. | Essencial | Site |
| RF-DOC-04 | Listar documentos do colaborador por status: Assinado, Não assinado e Assinatura desatualizada. | Essencial | Site |
| RF-DOC-05 | Assinar eletronicamente pelo perfil. | Essencial | Site |
| RF-DOC-06 | Emitir relatório de assinaturas. | Importante | Site |
| RF-DOC-07 | Gerar comprovante com data, hora, IP, versão e código de verificação. | Importante | Proposta |
| RF-DOC-08 | Cobrar automaticamente os pendentes. | Importante | Proposta |

**Regras de negócio**

- **RN-DOC-01:** Publicar nova versão torna **desatualizada** a assinatura da versão anterior e exige nova assinatura.
- **RN-DOC-02:** O botão Assinar só é liberado após a abertura do documento.
- **RN-DOC-03:** Guarda-se o resumo criptográfico (hash) do arquivo assinado, para provar a integridade.
- **RN-DOC-04:** A assinatura simples serve para ciência e políticas internas. Contratos que exijam assinatura avançada ou qualificada devem usar provedor especializado. Validar com o jurídico.

**Diagrama: Situação da assinatura por colaborador**

```mermaid
stateDiagram-v2
    [*] --> NaoAssinado: documento publicado
    NaoAssinado --> Assinado: assinar
    Assinado --> Desatualizada: nova versão
    Desatualizada --> Assinado: assinar a nova versão
    NaoAssinado --> Dispensado: saiu do público-alvo
    Dispensado --> [*]
    NaoAssinado: Não assinado
    Desatualizada: Assinatura desatualizada
```

#### 5.5.3 Recrutamento e Seleção (REC)

Vagas internas e externas e base de currículos. Sem tela; consta no site.

**Fase:** 3 · **Atores:** RH, Gestor da vaga, Candidato interno, Candidato externo

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-REC-01 | Divulgar vagas internamente. | Importante | Site |
| RF-REC-02 | Divulgar vagas externas no **Trabalhe Conosco**. | Importante | Site |
| RF-REC-03 | Candidatar-se usando o currículo do perfil. | Importante | Site |
| RF-REC-04 | Manter base única de currículos, com busca. | Importante | Site |
| RF-REC-05 | Acompanhar candidatos por etapas em quadro visual. | Importante | Proposta |
| RF-REC-06 | Registrar indicações de colaboradores. | Desejável | Proposta |
| RF-REC-07 | Avaliar e comentar candidatos. | Importante | Proposta |
| RF-REC-08 | Informar o candidato sobre cada mudança de etapa. | Importante | Proposta |

**Regras de negócio**

- **RN-REC-01:** A candidatura interna é sigilosa para o gestor atual até a etapa definida pelo RH.
- **RN-REC-02:** Currículo externo exige aceite da política de privacidade e é eliminado após 12 meses, salvo renovação.

**Diagrama: Processo seletivo**

```mermaid
flowchart TD
    A[Gestor solicita a vaga] --> B[RH aprova e publica]
    B --> C{Divulgação}
    C -- Interna --> D[Candidato usa currículo do perfil]
    C -- Externa --> E[Candidato se cadastra]
    D --> F[Triagem]
    E --> F
    F --> G[Entrevistas]
    G --> H{Selecionado?}
    H -- Não --> I[Retorno e banco de talentos]
    H -- Sim --> J[Proposta]
    J --> K{Aceita?}
    K -- Não --> G
    K -- Sim --> L[Admissão ou movimentação]
    L --> M[Vaga encerrada]
```

#### 5.5.4 Estrutura organizacional: cargos, departamentos e competências (EST)

Cadastros que sustentam perfis, filtros, visibilidade e fluxos. Devem ser construídos primeiro.

**Fase:** 1 · **Atores:** RH, Administrador, Colaborador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-EST-01 | Manter **unidades**. | Essencial | Tela 9.3 |
| RF-EST-02 | Manter **departamentos**, com responsável e hierarquia. | Essencial | Site |
| RF-EST-03 | Manter **cargos**, com descrição, responsabilidades e requisitos. | Essencial | Site |
| RF-EST-04 | Associar **competências** a cargos. | Importante | Site |
| RF-EST-05 | Definir o superior imediato de cada colaborador. | Essencial | Tela 5 |
| RF-EST-06 | Manter **segmentos**: grupos de pessoas usados em envios e visibilidade. | Essencial | Telas 3.4, 6.2 |
| RF-EST-07 | Criar segmentos dinâmicos por regra (ex.: admitidos nos últimos 90 dias). | Importante | Proposta |
| RF-EST-08 | Permitir ao colaborador consultar as informações do seu cargo e departamento. | Importante | Site |

**Regras de negócio**

- **RN-EST-01:** Unidade, departamento ou cargo com pessoas ativas não pode ser excluído, apenas inativado.
- **RN-EST-02:** Mudança de cargo ou departamento guarda histórico com data de vigência.

**Diagrama: Movimentação de colaborador**

```mermaid
flowchart LR
    A[RH ou integração altera cargo,<br/>departamento ou superior] --> B[Grava histórico]
    B --> C[Recalcula segmentos e permissões]
    C --> D[Atualiza quadro organizacional]
    D --> E{Mudança divulgável?}
    E -- Sim --> F[Publicação automática no feed]
    E -- Não --> G[Fim]
    F --> G
```

#### 5.5.5 Campanhas e publicações automáticas (CPA)

Automação do endomarketing: publicações por evento da vida do colaborador e campanhas de calendário.

**Fase:** 2 · **Atores:** Gestor de comunicação, Sistema

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-CPA-01 | Publicar automaticamente **boas-vindas** a novos colaboradores. | Importante | Site |
| RF-CPA-02 | Publicar mudanças de função e marcos de tempo de casa. | Importante | Site |
| RF-CPA-03 | Manter campanhas de endomarketing e conscientização prontas para uso. | Importante | Site |
| RF-CPA-04 | Exibir calendário anual de datas (ex.: Outubro Rosa, Setembro Amarelo). | Importante | Proposta |
| RF-CPA-05 | Editar o modelo de cada publicação, com nome, foto, cargo e anos. | Importante | Proposta |
| RF-CPA-06 | Ativar ou desativar cada automação e definir público e horário. | Importante | Proposta |
| RF-CPA-07 | Pré-visualizar e adiar publicações previstas. | Importante | Proposta |

**Regras de negócio**

- **RN-CPA-01:** Desligamentos e rebaixamentos nunca geram publicação automática.
- **RN-CPA-02:** A mesma automação não publica duas vezes para a mesma pessoa e evento.

**Diagrama: Motor de publicações automáticas**

```mermaid
flowchart TD
    A[Evento: admissão, mudança,<br/>marco ou data de campanha] --> B{Automação ativa?}
    B -- Não --> X[Ignora]
    B -- Sim --> C{Pessoa permite divulgação?}
    C -- Não --> X
    C -- Sim --> D{Já publicado?}
    D -- Sim --> X
    D -- Não --> E[Aplica o modelo]
    E --> F[Agenda no horário definido]
    F --> G[Publica no feed]
```

---

### 5.6 Extranet

#### 5.6.1 Extranet (EXT)

Área para clientes, fornecedores, candidatos e outros públicos externos, separada do ambiente interno.

**Fase:** 3 · **Atores:** Usuário externo, Gestor da extranet, Visitante

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-EXT-01 | Manter **usuários externos** com perfis de acesso próprios. | Importante | Site |
| RF-EXT-02 | Compartilhar **arquivos para download**, com controle de acesso e de downloads. | Importante | Site |
| RF-EXT-03 | Publicar **notícias externas** segmentadas por perfil. | Importante | Site |
| RF-EXT-04 | Criar **formulários** e pesquisas para público externo. | Importante | Site |
| RF-EXT-05 | Oferecer página **Trabalhe Conosco**. | Importante | Site |
| RF-EXT-06 | Convidar usuário externo por e-mail, com validade do acesso. | Importante | Proposta |
| RF-EXT-07 | Proteger formulários públicos contra envio automatizado. | Importante | Proposta |
| RF-EXT-08 | Divulgar o canal de denúncias. Na tela ele é um banner que leva a um canal com anonimato. | Desejável | Tela 1 |

**Regras de negócio**

- **RN-EXT-01:** Usuário externo não acessa feed, contatos, perfis nem qualquer módulo interno.
- **RN-EXT-02:** Todo conteúdo é interno por padrão; torná-lo externo é uma ação explícita e registrada.
- **RN-EXT-03:** Acesso externo expira em 12 meses sem uso.
- **RN-EXT-04:** O canal de denúncias deve ficar fora da intranet autenticada, para preservar o anonimato.

**Diagrama: Acesso externo**

```mermaid
flowchart TD
    A[Gestor convida] --> B[Externo aceita termos e cria senha]
    B --> C[Acessa a extranet]
    C --> D{Perfil permite?}
    D -- Sim --> E[Notícias, arquivos e formulários]
    D -- Não --> F[Acesso negado]
    E --> G[Downloads e respostas registrados]
    V[Visitante sem login] --> T[Trabalhe Conosco<br/>e formulários públicos]
```

---

### 5.7 Administração

#### 5.7.1 Painel administrativo (ADM)

Configuração do sistema e gestão de usuários e permissões. Não há telas; o site cita política de acesso, menu e layout customizáveis, relatórios e integração com AD.

**Fase:** 1 · **Atores:** Administrador geral, Administrador de módulo, RH

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-ADM-01 | Cadastrar, editar, inativar e reativar usuários. | Essencial | Site |
| RF-ADM-02 | Importar usuários por **CSV**, comparando por e-mail, CPF ou matrícula, com opção de inativar os ausentes. | Essencial | Site |
| RF-ADM-03 | Simular a importação e mostrar inclusões, alterações e inativações antes de gravar. | Essencial | Proposta |
| RF-ADM-04 | Definir a **política de acesso** por perfil, módulo e ação. | Essencial | Site |
| RF-ADM-05 | Criar perfis personalizados e designar administradores por módulo. | Essencial | Proposta |
| RF-ADM-06 | Ativar ou desativar módulos e **personalizar o menu**: ordem, nome, ícone e grupos. | Essencial | Site |
| RF-ADM-07 | Personalizar logotipo, cores e imagens. | Essencial | Site |
| RF-ADM-08 | Configurar segurança: senha, MFA, tempo de sessão e tipos de arquivo. | Essencial | Proposta |
| RF-ADM-09 | Consultar a **trilha de auditoria** de usuários e administradores. | Essencial | Site |
| RF-ADM-10 | Transferir as atividades de um usuário excluído para outro. | Importante | Site |
| RF-ADM-11 | Configurar servidor de e-mail, modelos de mensagem e calendário de feriados. | Importante | Proposta |
| RF-ADM-12 | Acompanhar o espaço usado por módulo. | Importante | Proposta |

**Campos**

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| Nome e e-mail | Texto, e-mail | Sim | Únicos dados obrigatórios na referência |
| CPF / Matrícula | Texto | Conforme integração | CPF validado e mascarado |
| Unidade, departamento, cargo | Listas | Sim | – |
| Superior imediato | Usuário | Não | Alertar se vazio |
| Nascimento / Admissão | Data | Não | Usados nas comemorações |
| Perfil de acesso | Lista | Sim | Padrão: Colaborador |

**Regras de negócio**

- **RN-ADM-01:** O sistema mantém ao menos um administrador geral ativo.
- **RN-ADM-02:** Ninguém concede permissão que não possui.
- **RN-ADM-03:** Inativação em lote acima de 10% dos usuários exige confirmação de um segundo administrador.
- **RN-ADM-04:** A trilha de auditoria não pode ser alterada nem apagada pela aplicação.

**Diagrama: Importação de usuários por CSV**

```mermaid
flowchart TD
    A[Envia o CSV] --> B{Estrutura válida?}
    B -- Não --> C[Relatório de erros por linha]
    C --> A
    B -- Sim --> D[Compara por e-mail, CPF ou matrícula]
    D --> E[Exibe a simulação]
    E --> F{Confirma?}
    F -- Não --> G[Cancela sem alterar]
    F -- Sim --> H{Inativa mais de 10%?}
    H -- Sim --> I[Segunda aprovação]
    I --> J[Processa]
    H -- Não --> J
    J --> K[Convites, auditoria e relatório final]
```

#### 5.7.2 LGPD e privacidade (LGP)

Atendimento aos direitos do titular e governança dos dados pessoais, conforme a Lei 13.709/2018.

**Fase:** 1 · **Atores:** Titular, Encarregado (DPO), Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-LGP-01 | Explicar a LGPD ao usuário e dar acesso à política de privacidade. | Essencial | Tela 2.6 |
| RF-LGP-02 | Editar a privacidade do próprio perfil. | Essencial | Tela 2.6 |
| RF-LGP-03 | Solicitar remoção de informações, com descrição opcional e endereços onde aparecem. | Essencial | Tela 2.6 |
| RF-LGP-04 | Solicitar confirmação de tratamento, acesso, correção, portabilidade e revogação de consentimento. | Essencial | Proposta |
| RF-LGP-05 | Gerenciar solicitações com protocolo, prazo, responsável e resposta. | Essencial | Proposta |
| RF-LGP-06 | Registrar consentimentos com finalidade, versão do texto e data. | Essencial | Proposta |
| RF-LGP-07 | Excluir ou anonimizar definitivamente um usuário. | Essencial | Site |
| RF-LGP-08 | Exportar os dados do titular em formato legível e estruturado. | Importante | Proposta |
| RF-LGP-09 | Manter registro das operações de tratamento por módulo. | Importante | Proposta |
| RF-LGP-10 | Definir prazo de guarda por tipo de dado e descartar automaticamente. | Importante | Proposta |
| RF-LGP-11 | Registrar e acompanhar incidentes com dados pessoais. | Importante | Proposta |

**Regras de negócio**

- **RN-LGP-01:** O pedido de acesso completo tem prazo de 15 dias. Validar prazos e modelos de resposta com o encarregado.
- **RN-LGP-02:** Dados com guarda obrigatória por lei não são eliminados; o titular recebe a justificativa.
- **RN-LGP-03:** Na exclusão comum, os dados pessoais são removidos e as publicações ficam como "Usuário removido" ou são transferidas.
- **RN-LGP-04:** Dados sensíveis (saúde, etnia) têm permissão própria, criptografia por campo e registro de cada leitura.

**Diagrama: Atendimento a pedido do titular**

```mermaid
flowchart TD
    A[Titular envia o pedido] --> B[Gera protocolo e prazo]
    B --> C[Encarregado analisa]
    C --> D{Tipo}
    D -- Acesso ou portabilidade --> E[Gera pacote de dados]
    D -- Correção --> F[Corrige]
    D -- Remoção --> G{Há guarda legal?}
    G -- Sim --> H[Nega em parte, com justificativa]
    G -- Não --> I[Elimina ou anonimiza]
    E --> J[Responde ao titular]
    F --> J
    H --> J
    I --> J
    J --> K[Registra evidência e encerra]
```

#### 5.7.3 Indicadores e relatórios (IND)

Medição de uso e efetividade da intranet, para diretoria e gestores.

**Fase:** 2 · **Atores:** Diretoria, Gestor, RH, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-IND-01 | Exibir **acessos** por período, unidade, departamento e módulo. | Importante | Site |
| RF-IND-02 | Exibir métricas de engajamento e identificar pontos de melhoria. | Importante | Site |
| RF-IND-03 | Exibir alcance e leitura de comunicados. | Importante | Site |
| RF-IND-04 | Exibir usuários ativos por dia e por mês e taxa de adesão. | Importante | Proposta |
| RF-IND-05 | Exibir painel consolidado de prazos: requisições, tarefas e chamados. | Importante | Proposta |
| RF-IND-06 | Gerar indicadores do perfil para o RH, como preenchimento e distribuição por área. | Importante | Site |
| RF-IND-07 | Exportar relatórios em planilha e PDF. | Importante | Tela 14.1 |
| RF-IND-08 | Agendar o envio de relatórios por e-mail. | Desejável | Proposta |

**Regras de negócio**

- **RN-IND-01:** Indicadores de engajamento são agregados. Grupos com menos de 5 pessoas não são detalhados.
- **RN-IND-02:** O gestor vê apenas sua equipe; a diretoria vê o consolidado.
- **RN-IND-03:** Dados do painel têm atraso máximo de 1 hora, com a hora da última atualização visível.

**Diagrama: Da ação ao indicador**

```mermaid
flowchart LR
    A[Ações nos módulos] --> B[Eventos de uso]
    B --> C[Agregação periódica]
    C --> D[Base de indicadores]
    D --> E{Perfil}
    E -- Diretoria --> F[Consolidado]
    E -- Gestor --> G[Equipe]
    E -- RH --> H[Pessoas e treinamento]
    F --> I[Exportação]
    G --> I
    H --> I
```

#### 5.7.4 Integrações e API (API)

Troca de dados com folha, ERP, diretório corporativo e outros sistemas. A documentação pública do VivaIntra lista autenticação, importação de usuários, avatar e holerites.

**Fase:** 2 · **Atores:** Sistema externo, Administrador

**Requisitos funcionais**

| ID | Requisito | Prioridade | Origem |
|---|---|---|---|
| RF-API-01 | Expor API para autenticar integrações por credencial exclusiva. | Importante | Site |
| RF-API-02 | Importar colaboradores em lote. | Importante | Site |
| RF-API-03 | Atualizar a foto de um usuário, em PNG ou JPEG. | Importante | Site |
| RF-API-04 | Importar holerites por competência e tipo. | Importante | Site |
| RF-API-05 | Consultar e atualizar usuários, departamentos, cargos e unidades individualmente. | Importante | Proposta |
| RF-API-06 | Enviar **webhooks** de eventos (ex.: requisição concluída). | Importante | Site |
| RF-API-07 | Emitir, limitar por escopo, renovar e revogar credenciais. | Importante | Proposta |
| RF-API-08 | Exibir registro de chamadas, erros e reenvio de webhooks. | Importante | Proposta |
| RF-API-09 | Integrar com Active Directory e SSO. | Importante | Site |
| RF-API-10 | Publicar documentação OpenAPI navegável. | Importante | Proposta |

**Regras de negócio**

- **RN-API-01:** A API usa OAuth 2.0 (client credentials) com tokens curtos. A referência envia senha em MD5, prática insegura que **não** deve ser copiada.
- **RN-API-02:** Requisições de escrita aceitam chave de idempotência, para evitar duplicidade.
- **RN-API-03:** Webhooks são assinados, para que o destino confirme a origem.
- **RN-API-04:** Limite padrão de 100 chamadas por minuto por credencial.

**Diagrama: Chamada de API com processamento em lote**

```mermaid
sequenceDiagram
    participant S as Sistema externo
    participant A as Autorização
    participant P as API
    participant Q as Fila
    S->>A: Identificador e segredo
    A-->>S: Token de curta duração
    S->>P: POST /v1/importacoes/usuarios
    P->>P: Valida token, escopo e limite
    P->>Q: Enfileira o lote
    P-->>S: 202 Aceito, com protocolo
    Q->>Q: Processa
    Q-->>S: Webhook importacao.concluida
    S->>P: GET /v1/importacoes/{protocolo}
    P-->>S: Resultado por linha
```

---

## 6. Requisitos não funcionais

Os valores são metas propostas, para ajuste conforme o orçamento e a infraestrutura. As fontes não informam metas de desempenho nem de disponibilidade do VivaIntra. O site cita certificações ISO 27001 e 27701, criptografia de dados sensíveis, trilhas de auditoria e uso por empresas de 10 a 10.000 colaboradores, que serviram de orientação.

### 6.1 Desempenho

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-DES-01 | Páginas principais | Carregam em até 2,5 s (LCP) no percentil 75, em conexão 4G |
| RNF-DES-02 | Respostas da API | Até 300 ms em leituras e 800 ms em gravações, no percentil 95 |
| RNF-DES-03 | Busca | Resultados em até 1 s, no percentil 95 |
| RNF-DES-04 | Primeira página do feed | Até 1 s, com 100 mil publicações na base |
| RNF-DES-05 | Tarefas longas (importação, PDF, envio em massa) | Executadas em segundo plano, com andamento visível |
| RNF-DES-06 | Imagens | Entregues em tamanho adequado à tela, com carregamento sob demanda |

### 6.2 Capacidade e escalabilidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-ESC-01 | Usuários | Suporta 10.000 cadastrados e 1.000 simultâneos sem perder as metas de desempenho |
| RNF-ESC-02 | Crescimento | A aplicação aumenta de capacidade com novas instâncias, sem estado em memória local |
| RNF-ESC-03 | Envio em massa | Comunicado para 10.000 pessoas processado em até 10 minutos |
| RNF-ESC-04 | Armazenamento | Espaço expansível sem parada, com cota por módulo |

### 6.3 Disponibilidade e continuidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-DIS-01 | Disponibilidade | 99,5% ao mês, fora das manutenções programadas |
| RNF-DIS-02 | Manutenção | Programada fora do horário comercial e avisada com 48 h |
| RNF-DIS-03 | Cópias de segurança | Diárias completas e incrementais por hora, guardadas por 30 dias em local separado |
| RNF-DIS-04 | Recuperação | RPO de 1 hora e RTO de 4 horas |
| RNF-DIS-05 | Teste de restauração | A cada três meses, com registro |
| RNF-DIS-06 | Falha de serviço externo (e-mail, AD, vídeo) | Não derruba o sistema; a função afetada avisa e tenta novamente |

### 6.4 Segurança

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-SEG-01 | Tráfego | TLS 1.2 ou superior em todas as conexões, com HSTS |
| RNF-SEG-02 | Senhas | Guardadas com Argon2id ou bcrypt. MD5 e SHA-1 são proibidos |
| RNF-SEG-03 | Autorização | Verificada no servidor em toda requisição e em cada objeto, nunca só na tela |
| RNF-SEG-04 | Vulnerabilidades | Proteção contra o OWASP Top 10, incluindo sanitização do HTML vindo do editor de texto |
| RNF-SEG-05 | Dados em repouso | Disco cifrado e cifra adicional por campo em CPF, ficha médica e holerite |
| RNF-SEG-06 | Sessão | Expira após 30 min sem uso para administradores e 8 h para os demais; cookies Secure, HttpOnly e SameSite |
| RNF-SEG-07 | Anexos | Checados por tipo real do conteúdo e antivírus, e servidos em domínio separado |
| RNF-SEG-08 | Limitação de abuso | Limite de tentativas em login, recuperação de senha e formulários públicos |
| RNF-SEG-09 | Segredos | Fora do código-fonte, em cofre próprio, com troca periódica |
| RNF-SEG-10 | Testes | Análise de dependências a cada versão e teste de invasão anual e antes da produção |

### 6.5 Privacidade e conformidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-PRI-01 | LGPD | Atendimento à Lei 13.709/2018, com base legal registrada por tratamento |
| RNF-PRI-02 | Minimização | Só nome e e-mail obrigatórios para criar a conta; demais campos exigem finalidade |
| RNF-PRI-03 | Auditoria | Acesso a dado sensível e toda ação administrativa registrados por 5 anos |
| RNF-PRI-04 | Registros de acesso | Guarda mínima de 6 meses (Marco Civil da Internet, art. 15); aplicabilidade a validar com o jurídico |
| RNF-PRI-05 | Ambientes de teste | Usam dados fictícios ou anonimizados |
| RNF-PRI-06 | Fornecedores | Contrato com cláusulas de proteção de dados e lista de suboperadores |

### 6.6 Usabilidade e acessibilidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-USA-01 | Acessibilidade | WCAG 2.2 nível AA |
| RNF-USA-02 | Aprendizado | Novo usuário lê e responde um comunicado em até 2 minutos, sem treinamento |
| RNF-USA-03 | Consistência | Biblioteca única de componentes e padrões de tela |
| RNF-USA-04 | Responsividade | Todas as funções de colaborador utilizáveis a partir de 360 px de largura |
| RNF-USA-05 | Mensagens de erro | Informam o que houve e como resolver, sem termos técnicos |
| RNF-USA-06 | Tema | Cores configuráveis, com validação de contraste |

### 6.7 Compatibilidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-COM-01 | Navegadores | Duas últimas versões de Chrome, Edge, Firefox e Safari |
| RNF-COM-02 | Aplicativo móvel | Duas últimas versões principais de Android e iOS, quando houver |
| RNF-COM-03 | Idiomas | Textos separados do código; português do Brasil na primeira versão |
| RNF-COM-04 | Formatos | Datas, números, moeda e telefone no padrão brasileiro |

### 6.8 Manutenção e qualidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-MAN-01 | Modularidade | Módulo pode ser desativado sem afetar os demais |
| RNF-MAN-02 | Testes automatizados | Cobertura mínima de 80% nas regras de negócio e testes de ponta a ponta nos fluxos da seção 10 |
| RNF-MAN-03 | Entrega contínua | Verificação automática a cada alteração, com implantação reversível em até 10 minutos |
| RNF-MAN-04 | Ambientes | Desenvolvimento, homologação e produção separados |
| RNF-MAN-05 | Documentação | API em OpenAPI, decisões de arquitetura e manual do usuário por módulo |

### 6.9 Monitoramento

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-OBS-01 | Registros | Estruturados e centralizados, sem dados pessoais ou senhas |
| RNF-OBS-02 | Métricas e alertas | Aviso à equipe em até 5 minutos quando houver queda ou lentidão |
| RNF-OBS-03 | Rastreamento | Identificador único por requisição, exibido ao usuário nas mensagens de erro |
| RNF-OBS-04 | Situação do serviço | Página simples de estado para os usuários |

### 6.10 Interoperabilidade

| ID | Aspecto | Requisito |
|---|---|---|
| RNF-INT-01 | Padrões | REST com JSON, OAuth 2.0, OpenID Connect ou SAML 2.0 e iCalendar |
| RNF-INT-02 | Versionamento | Mudança incompatível gera nova versão; a anterior é mantida por 12 meses |
| RNF-INT-03 | Exportação | Dados exportáveis em formatos abertos (CSV, XLSX, PDF, JSON) |

---

## 7. Modelo de dados conceitual

Visão das entidades principais. Os atributos são os essenciais ao entendimento; o modelo físico será detalhado no projeto técnico.

### 7.1 Pessoas, estrutura e acesso

```mermaid
erDiagram
    UNIDADE ||--o{ USUARIO : lota
    DEPARTAMENTO ||--o{ USUARIO : agrupa
    DEPARTAMENTO |o--o{ DEPARTAMENTO : subordina
    CARGO ||--o{ USUARIO : define
    USUARIO |o--o{ USUARIO : supervisiona
    USUARIO }o--o{ SEGMENTO : participa
    USUARIO }o--o{ PERFIL_ACESSO : recebe
    PERFIL_ACESSO ||--o{ PERMISSAO : contem
    CARGO }o--o{ COMPETENCIA : exige
    USUARIO ||--o| FICHA_MEDICA : possui
    USUARIO ||--o{ ITEM_CURRICULO : registra
    USUARIO }o--o{ ETIQUETA : declara
    USUARIO ||--o{ CONSENTIMENTO : concede
    USUARIO ||--o{ SOLICITACAO_LGPD : abre
    USUARIO {
        uuid id PK
        string nome
        string email UK
        string cpf_cifrado
        string matricula
        date nascimento
        date admissao
        string situacao
        uuid superior_id FK
    }
    FICHA_MEDICA {
        uuid usuario_id PK
        bytes dados_cifrados
        datetime atualizado_em
    }
    SEGMENTO {
        uuid id PK
        string nome
        string tipo
        json regra
    }
```

### 7.2 Comunicação e colaboração

`CONTEUDO` representa a estrutura comum a avisos, notícias, enquetes, álbuns, eventos e publicações.

```mermaid
erDiagram
    USUARIO ||--o{ CONTEUDO : cria
    CATEGORIA |o--o{ CONTEUDO : classifica
    CONTEUDO ||--o{ REGRA_VISIBILIDADE : restringe
    CONTEUDO ||--o{ COMENTARIO : recebe
    CONTEUDO ||--o{ REACAO : recebe
    CONTEUDO ||--o{ VISUALIZACAO : registra
    CONTEUDO ||--o{ ANEXO : possui
    CONTEUDO ||--o| ENQUETE : especializa
    ENQUETE ||--|{ OPCAO : oferece
    OPCAO ||--o{ VOTO : recebe
    ENQUETE ||--o{ PARTICIPACAO : controla
    COMUNICADO ||--|{ DESTINATARIO : enderecado
    COMUNICADO ||--o{ ANEXO : possui
    USUARIO ||--o{ DESTINATARIO : recebe
    DESTINATARIO ||--o{ POSICIONAMENTO : responde
    CAMPANHA_IDEIA ||--o{ IDEIA : coleta
    IDEIA ||--o{ AVALIACAO : recebe
    SORTEIO ||--o{ INSCRICAO : recebe
    CONTEUDO {
        uuid id PK
        string tipo
        string titulo
        text corpo
        datetime publicado_em
        datetime expira_em
        string visibilidade
    }
    COMUNICADO {
        uuid id PK
        int numero UK
        string assunto
        string finalidade
        datetime enviado_em
        datetime limite_retorno
        string status
    }
    DESTINATARIO {
        uuid comunicado_id FK
        uuid usuario_id FK
        string papel
        boolean oculto
        string situacao
    }
    PARTICIPACAO {
        uuid enquete_id FK
        uuid usuario_id FK
    }
    VOTO {
        uuid opcao_id FK
        uuid usuario_id "nulo se anônima"
    }
```

### 7.3 Produtividade

```mermaid
erDiagram
    AREA ||--o{ FLUXO : possui
    FLUXO ||--|{ VERSAO_FLUXO : versiona
    VERSAO_FLUXO ||--|{ ETAPA : define
    VERSAO_FLUXO ||--|{ CAMPO : define
    VERSAO_FLUXO ||--o{ REQUISICAO : origina
    USUARIO ||--o{ REQUISICAO : solicita
    REQUISICAO ||--o{ RESPOSTA_CAMPO : contem
    CAMPO ||--o{ RESPOSTA_CAMPO : preenche
    REQUISICAO ||--|{ TRAMITE : percorre
    ETAPA ||--o{ TRAMITE : ocorre
    TIPO_RECURSO ||--o{ RECURSO : agrupa
    RECURSO ||--o{ RESERVA : recebe
    USUARIO ||--o{ RESERVA : solicita
    PROJETO ||--o{ TAREFA : agrupa
    USUARIO |o--o{ TAREFA : executa
    TAREFA ||--o{ APONTAMENTO : acumula
    ASSUNTO ||--o{ ITEM_CONHECIMENTO : classifica
    ITEM_CONHECIMENTO ||--|{ VERSAO_ITEM : versiona
    CURSO ||--o{ MATRICULA : recebe
    MATRICULA ||--o| CERTIFICADO : gera
    USUARIO ||--o{ COMPROMISSO : agenda
    REQUISICAO {
        uuid id PK
        int numero UK
        string titulo
        string status
        uuid etapa_atual FK
        datetime prazo
    }
    TRAMITE {
        uuid id PK
        uuid responsavel_id FK
        string decisao
        text justificativa
        datetime ocorrido_em
    }
    RESERVA {
        uuid id PK
        datetime inicio
        datetime fim
        string finalidade
        string status
    }
```

### 7.4 RH, documentos e auditoria

```mermaid
erDiagram
    USUARIO ||--o{ HOLERITE : recebe
    TIPO_HOLERITE ||--o{ HOLERITE : classifica
    LOTE_IMPORTACAO ||--o{ HOLERITE : carrega
    DOCUMENTO ||--|{ VERSAO_DOCUMENTO : versiona
    VERSAO_DOCUMENTO ||--o{ ASSINATURA : recebe
    USUARIO ||--o{ ASSINATURA : assina
    VAGA ||--o{ CANDIDATURA : recebe
    CANDIDATO ||--o{ CANDIDATURA : envia
    USUARIO |o--o| CANDIDATO : corresponde
    USUARIO ||--o{ LOG_AUDITORIA : gera
    USUARIO ||--o{ NOTIFICACAO : recebe
    CREDENCIAL_API ||--o{ LOG_AUDITORIA : gera
    ASSINATURA {
        uuid id PK
        datetime assinada_em
        string ip
        string hash_documento
        string codigo_verificacao
    }
    LOG_AUDITORIA {
        uuid id PK
        datetime ocorrido_em
        string acao
        string entidade
        uuid entidade_id
        json antes_depois
    }
```

---

## 8. Fluxos entre módulos

### 8.1 Entrada de um novo colaborador

```mermaid
flowchart TD
    A[Admissão na folha ou cadastro pelo RH] --> B[Usuário criado: API]
    B --> C[Estrutura e permissões aplicadas: EST e ADM]
    C --> D[Convite por e-mail e primeiro acesso: AUT]
    D --> E[Aceite dos termos: LGP]
    E --> F[Completa o perfil: PER]
    F --> G[Assina políticas: DOC]
    F --> H[Cursos obrigatórios: CAP]
    C --> I[Boas-vindas no feed: CPA e SOC]
    G --> J[Integração concluída]
    H --> J
```

### 8.2 Desligamento

```mermaid
flowchart TD
    A[Requisição de desligamento: REQ] --> B[Aprovações]
    B --> C[RH confirma a data]
    C --> D[Usuário inativado e sessões encerradas]
    D --> E[Pendências transferidas ao gestor]
    D --> F[Reservas futuras canceladas]
    D --> G[Sai de contatos, aniversariantes e quadro]
    E --> H[Dados guardados pelo prazo legal]
    H --> I[Eliminação ou anonimização: LGP]
```

### 8.3 Central de pendências

```mermaid
flowchart LR
    COM[Comunicados sem resposta] --> P[Minhas pendências]
    AVI[Avisos não vistos] --> P
    REQ[Etapas para decidir] --> P
    RES[Reservas a autorizar] --> P
    TAR[Tarefas a fazer e vencidas] --> P
    DOC[Documentos a assinar] --> P
    CAP[Cursos obrigatórios] --> P
    BAS[Conteúdos a revisar] --> P
    P --> N[Notificações e lembretes]
    P --> I[Página inicial]
```

---

## 9. Diretrizes de interface

Padrões observados nas telas que funcionam bem e podem ser adotados com identidade própria:

- **Cor e ícone por módulo**, no menu e no cabeçalho interno.
- **Estrutura fixa** das páginas internas: menu global, menu do módulo com botão Adicionar no topo, área de conteúdo e Configurações no rodapé do menu.
- **Contadores** ao lado dos itens de menu.
- **Janela sobreposta** para cadastros curtos e página própria para os longos.
- **Assistente em etapas** para ações com várias decisões, como a reserva.
- **Ajuda contextual** (ícone "?") ao lado dos campos que geram dúvida.

Pontos a melhorar em relação à referência:

| Observado | Diretriz para o MasterIntra |
|---|---|
| Padrões diferentes entre módulos: alguns com menu lateral, outros com barra superior | Um único padrão de página |
| Campos obrigatórios sem marca na maioria dos formulários | Marcar sempre e validar durante o preenchimento |
| Formulários de requisição longos, em janela sobreposta | Página própria, com seções e salvamento de rascunho |
| Situação indicada só por ícone (ampulheta, visto) | Ícone acompanhado de texto |
| Contadores altos, que deixam de alertar | Contar só o que exige ação |
| Contatos externos duplicados | Alerta de duplicidade e mesclagem |

---

## 10. Critérios de aceite dos fluxos críticos

**CA-01: Comunicado com prazo (RF-COM)**
- **Dado** um comunicado enviado com limite para amanhã, **quando** o destinatário entra no sistema, **então** a janela de pendências o exibe com o limite de retorno.
- **Dado** que o destinatário marcou como lida, **quando** o emissor abre o detalhe, **então** o nome deixa de aparecer em vermelho e o histórico mostra data e hora.
- **Dado** um destinatário em cópia oculta, **quando** outro destinatário abre o comunicado, **então** o nome oculto não aparece.

**CA-02: Requisição com devolução (RF-REQ)**
- **Dado** uma requisição na etapa 2, **quando** o aprovador devolve sem justificativa, **então** o sistema impede a ação.
- **Dado** que devolveu com justificativa, **quando** o solicitante reenvia, **então** a requisição volta à etapa 2 e o prazo retoma de onde parou.
- **Dado** um fluxo alterado após a abertura, **quando** a requisição avança, **então** ela segue a versão original.

**CA-03: Conflito de reserva (RF-RES)**
- **Dado** dois usuários na tela de confirmação do mesmo horário, **quando** ambos confirmam, **então** apenas a primeira reserva é aceita e o segundo volta à escolha de horários com aviso.
- **Dado** um recurso com responsável, **quando** a reserva é confirmada, **então** ela fica em Aguardando até a decisão.

**CA-04: Visibilidade (RF-GER)**
- **Dado** um álbum restrito ao departamento A, **quando** alguém do departamento B usa a busca ou o endereço direto, **então** recebe "não encontrado".

**CA-05: Enquete anônima (RF-ENQ)**
- **Dado** uma enquete anônima com votos, **quando** o administrador exporta os dados ou consulta o banco, **então** não há como ligar pessoa e voto.

**CA-06: Assinatura desatualizada (RF-DOC)**
- **Dado** um documento assinado na versão 1, **quando** a versão 2 é publicada, **então** a situação muda para Assinatura desatualizada e o colaborador é notificado.

**CA-07: Holerite (RF-HOL)**
- **Dado** um colaborador autenticado, **quando** altera o identificador no endereço para o de outra pessoa, **então** o acesso é negado e registrado.

**CA-08: Pedido LGPD (RF-LGP)**
- **Dado** um pedido de remoção enviado, **quando** é registrado, **então** o titular recebe protocolo e o encarregado vê o prazo no painel.

---

## 11. Roteiro de construção

A ordem segue as dependências técnicas e o valor para o usuário. Não há estimativa de prazo, que depende do tamanho da equipe.

```mermaid
flowchart LR
    F1[Fase 1<br/>Base e comunicação oficial] --> F2[Fase 2<br/>Produtividade e pessoas]
    F2 --> F3[Fase 3<br/>Expansão]
```

| Fase | Módulos | Requisitos |
|:-:|---|:-:|
| **1** | Padrões comuns a todos os módulos (GER), Autenticação e acesso (AUT), Página inicial e navegação (INI), Notificações (NOT), Meu Perfil (PER), Avisos (AVI), Comunicado Interno (COM), Contatos e Ramais (CTT), Enquetes e Quiz (ENQ), Institucional (INS), Notícias (NTC), Softwares e links úteis (SOF), Social (Linha do Tempo) (SOC), Aniversariantes e tempo de casa (ANI), Estrutura organizacional: cargos, departamentos e competências (EST), Painel administrativo (ADM), LGPD e privacidade (LGP) | 192 |
| **2** | Eventos e Sorteios (EVE), Galerias (GAL), Agenda (AGE), Base de Conhecimento (BAS), Capacitação e Universidade Corporativa (CAP), Requisições (fluxos de trabalho) (REQ), Reserva de Recursos (RES), Tarefas (TAR), Diretório de arquivos (ARQ), Caixa de Ideias (IDE), Documentos eletrônicos (DOC), Campanhas e publicações automáticas (CPA), Indicadores e relatórios (IND), Integrações e API (API) | 166 |
| **3** | Chat e reuniões online (CHT), Canais editoriais: blog, banners, hotsite, newsletter e TV corporativa (CAN), Help Desk (HLP), Biblioteca (BIB), Auditoria de processos (AUD), Stories, reconhecimento, classificados e comunidades (ENG), Holerite Online (HOL), Recrutamento e Seleção (REC), Extranet (EXT) | 67 |

A gestão de banners (RF-CAN-01) é antecipada para a Fase 1, porque a página inicial depende dela.

Dentro da Fase 1, a ordem recomendada é: EST, ADM, AUT, GER, NOT, INI, PER e LGP; depois COM, AVI, NTC, SOC e os demais.

### 11.1 Riscos principais

| Risco | Impacto | Resposta |
|---|---|---|
| Escopo amplo demais para a primeira entrega | Atraso | Seguir as fases e entregar primeiro os requisitos Essenciais |
| Construtor de fluxos (REQ) subestimado | Atraso e retrabalho | Protótipo antes da Fase 2, com um fluxo real |
| Dados sensíveis expostos | Sanção e perda de confiança | Requisitos SEG e PRI desde o início, com teste de invasão antes da produção |
| Baixa adesão dos usuários | Sistema sem uso | Piloto com uma área e conteúdo publicado antes do lançamento |
| Semelhança excessiva com o produto de referência | Questão jurídica | Identidade, textos e código próprios |
| Migração de dados da intranet atual | Perda de histórico | Definir cedo o que será migrado |

---

## 12. Rastreabilidade

### 12.1 Das telas para os requisitos

| Tela | Arquivo | Requisitos |
|:-:|---|---|
| 1 | 1 - Pagina Inicial.png | RF-INI-01, RF-INI-04, RF-INI-05, RF-INI-06, RF-INI-07, RF-INI-08, RF-INI-09, RF-NOT-01, RF-AVI-06, RF-ENQ-08, RF-CAN-01, RF-SOC-08, RF-EXT-08 |
| 2 | 2 - Pagina Inicial - Comunicados Internos Pendentes.png | RF-INI-10 |
| 2.1 | 2.1 - Meu Perfil - Sobre Mim.png | RF-INI-02, RF-PER-01, RF-PER-02, RF-PER-03 |
| 2.1.1 | 2.1.1 - Meu Perfil - Sobre Mim - Habilidades (Modal).png | RF-PER-04 |
| 2.1.2 | 2.1.2 - Meu Perfil - Sobre Mim - Interesses (Modal).png | RF-PER-05 |
| 2.2 | 2.2 - Meu Perfil - Linha do Tempo.png | RF-PER-06 |
| 2.3 | 2.3 - Meu Perfil - Quadro Organizacional.png | RF-PER-07, RF-PER-08, RF-PER-09 |
| 2.4 | 2.4 - Meu Perfil - Curriculo.png | RF-PER-10 |
| 2.4.1 | 2.4.1 - Meu Perfil - Curriculo - Cadastro Formacao.png | RF-PER-10 |
| 2.4.2 | 2.4.2 - Meu Perfil - Curriculo - Cadastro Experiencia.png | RF-PER-10 |
| 2.4.3 | 2.4.3 - Meu Perfil - Curriculo - Cadastro Curso e Palestra.png | RF-PER-11 |
| 2.4.4 | 2.4.4 - Meu Perfil - Curriculo - Cadastro Projeto.png | RF-PER-10 |
| 2.4.5 | 2.4.5 - Meu Perfil - Curriculo - Cadastro Informacoes Adicionais.png | RF-PER-10 |
| 2.5 | 2.5 - Meu Perfil - Ficha Medica.png | RF-PER-13 |
| 2.5.1 | 2.5.1 - Meu Perfil - Ficha Medica - Menu Editar.png | RF-PER-13 |
| 2.5.2 | 2.5.2 - Meu Perfil - Ficha Medica - Editar Informacoes.png | RF-PER-13 |
| 2.5.3 | 2.5.3 - Meu Perfil - Ficha Medica - Editar Contatos Emergencia.png | RF-PER-14 |
| 2.6 | 2.6 - Meu Perfil - LGPD Intranet.png | RF-PER-15, RF-PER-16, RF-LGP-01, RF-LGP-02, RF-LGP-03 |
| 3 | 3 - Pagina de detalhe do comunicado.png | RF-GER-13, RF-COM-02, RF-COM-13, RF-COM-14 |
| 3.2 | 3.2 - Comunicado Interno - Detalhes (Continuacao).jpg | RF-COM-15, RF-COM-16 |
| 3.3 | 3.3 - Comunicado Interno - Adicionar (Parte 1).png | RF-GER-03, RF-GER-17, RF-NOT-04, RF-COM-01, RF-COM-03, RF-COM-06, RF-COM-07, RF-COM-08, RF-COM-09 |
| 3.4 | 3.4 - Comunicado Interno - Adicionar (Parte 2).png | RF-COM-01, RF-COM-04, RF-COM-05, RF-EST-06 |
| 3.5 | 3.5 - Comunicado Interno - Caixa de Entrada.png | RF-GER-05, RF-GER-07, RF-GER-15, RF-GER-16, RF-COM-10, RF-COM-11, RF-COM-12, RF-COM-18 |
| 3.6 | 3.6 - Comunicado Interno - Detalhe Concluida.png | Comprova status Concluída com destinatário pendente (RN-COM) |
| 4 | 4 - Avisos - Lista Nao Vistos.png | RF-GER-06, RF-AVI-01, RF-AVI-02, RF-AVI-03, RF-AVI-05 |
| 4.1 | 4.1 - Avisos - Detalhe (Modal).png | RF-AVI-04 |
| 5 | 5 - Contatos e Ramais - Contatos.png | RF-CTT-01, RF-CTT-02, RF-CTT-03, RF-EST-05 |
| 5.1 | 5.1 - Contatos e Ramais - Filtro Avancado.png | RF-GER-05, RF-CTT-04 |
| 5.2 | 5.2 - Contatos e Ramais - Detalhe Contato (Painel).png | RF-CTT-05 |
| 5.3 | 5.3 - Contatos e Ramais - Agenda da Empresa.png | RF-CTT-06 |
| 5.3.1 | 5.3.1 - Contatos e Ramais - Cadastrar Contato - Dados.png | RF-CTT-07 |
| 5.3.2 | 5.3.2 - Contatos e Ramais - Cadastrar Contato - Informacoes Gerais.png | RF-CTT-08 |
| 6 | 6 - Enquetes - Lista.png | RF-ENQ-04, RF-ENQ-05 |
| 6.1 | 6.1 - Enquetes - Criar Enquete (Publico).png | RF-ENQ-01, RF-ENQ-02 |
| 6.2 | 6.2 - Enquetes - Criar Enquete (Privado).png | RF-GER-01, RF-ENQ-03, RF-EST-06 |
| 6.3 | 6.3 - Enquetes - Quiz.png | RF-GER-12, RF-ENQ-09 |
| 7 | 7 - Eventos - Lista.png | RF-GER-12, RF-GER-14, RF-EVE-01, RF-EVE-02 |
| 7.1 | 7.1 - Eventos - Sorteios.png | RF-EVE-08, RF-EVE-09, RF-EVE-10 |
| 7.2 | 7.2 - Eventos - Minhas Participacoes.png | RF-EVE-11 |
| 8 | 8 - Galerias - Fotos.png | RF-GER-14, RF-GER-16, RF-GAL-01, RF-GAL-03, RF-GAL-07 |
| 8.1 | 8.1 - Galerias - Videos.png | RF-GAL-02, RF-GAL-06 |
| 8.2 | 8.2 - Galerias - Adicionar Album de Fotos.png | RF-GAL-04 |
| 8.3 | 8.3 - Galerias - Adicionar Album de Fotos (Privado).png | RF-GER-01, RF-GAL-05 |
| 9 | 9 - Institucional - Sobre.png | RF-INS-01, RF-INS-05 |
| 9.1 | 9.1 - Institucional - Missao Visao Valores.png | RF-INS-02 |
| 9.2 | 9.2 - Institucional - Fotos.png | RF-INS-03 |
| 9.3 | 9.3 - Institucional - Unidades.png | RF-GER-06, RF-INS-04, RF-EST-01 |
| 10 | 10 - Noticias - Lista.png | RF-NTC-01, RF-NTC-02 |
| 10.1 | 10.1 - Noticias - Detalhe.png | RF-NTC-03, RF-NTC-04, RF-NTC-05, RF-NTC-07 |
| 10.2 | 10.2 - Noticias - Detalhe (Continuacao).png | RF-GER-10, RF-GER-11, RF-AUT-10, RF-NTC-06 |
| 11 | 11 - Agenda - Calendario.png | RF-GER-16, RF-AGE-01, RF-AGE-02, RF-AGE-03, RF-AGE-06, RF-AGE-08, RF-AGE-10 |
| 11.1 | 11.1 - Agenda - Menu Adicionar.png | RF-AGE-04 |
| 11.2 | 11.2 - Agenda - Adicionar Evento (Modal).png | RF-AGE-04 |
| 11.3 | 11.3 - Agenda - Adicionar Anotacao (Modal).png | RF-GER-03, RF-AGE-07 |
| 12 | 12 - Base de Conhecimento - Home.png | RF-GER-14, RF-GER-16, RF-BAS-01, RF-BAS-12, RF-BAS-14 |
| 12.1 | 12.1 - Base de Conhecimento - Menu Adicionar.png | RF-BAS-07 |
| 12.2 | 12.2 - Base de Conhecimento - Perguntar Sugestoes (Modal).png | RF-BAS-02 |
| 12.3 | 12.3 - Base de Conhecimento - Criar Manual.png | RF-GER-13, RF-BAS-05, RF-BAS-08, RF-BAS-09, RF-BAS-15, RF-BAS-16 |
| 12.4 | 12.4 - Base de Conhecimento - Perguntar (Etapa 1).png | RF-BAS-03 |
| 12.5 | 12.5 - Base de Conhecimento - Perguntar (Etapa 2).png | RF-BAS-03, RF-BAS-04 |
| 12.6 | 12.6 - Base de Conhecimento - Criar Artigo.png | RF-GER-03, RF-BAS-07 |
| 12.7 | 12.7 - Base de Conhecimento - Criar Manual (Duplicata).png | Repetição da tela 12.3 |
| 12.8 | 12.8 - Base de Conhecimento - Cadastrar Video.png | RF-BAS-10 |
| 12.9 | 12.9 - Base de Conhecimento - Criar Fluxo.png | RF-GER-04, RF-BAS-11 |
| 12.10 | 12.10 - Base de Conhecimento - Mais Acessados.png | RF-BAS-13 |
| 13 | 13 - Capacitacao 2 - Cursos Rapidos.png | RF-GER-08, RF-GER-12, RF-GER-16, RF-CAP-01, RF-CAP-02, RF-CAP-03, RF-CAP-12 |
| 13.1 | 13.1 - Capacitacao 2 - Cadastrar Curso Rapido (Modal).png | RF-CAP-04, RF-CAP-05, RF-CAP-07 |
| 14 | 14 - Requisicoes - Caixa de Entrada (Indicadores).png | RF-GER-15, RF-REQ-04, RF-REQ-08, RF-REQ-09, RF-REQ-13 |
| 14.1 | 14.1 - Requisicoes - Lista Fluxo (Relatorio).png | RF-GER-06, RF-GER-07, RF-GER-09, RF-REQ-05, RF-REQ-06, RF-REQ-07, RF-REQ-10, RF-REQ-11, RF-REQ-12, RF-IND-07 |
| 14.2 | 14.2 - Requisicoes - Menu Adicionar.png | RF-REQ-01 |
| 14.3 | 14.3 - Requisicoes - Adicionar Marketing (Selecao Fluxo).png | RF-REQ-01 |
| 14.4 | 14.4 - Requisicoes - Adicionar Marketing (Formulario).png | RF-GER-04, RF-REQ-02, RF-REQ-03, RF-REQ-16 |
| 14.5 | 14.5 - Requisicoes - Adicionar Financeiro (Reembolso).png | RF-REQ-02 |
| 15 | 15 - Reserva de Recursos - Lista (Parte 1).png | RF-RES-01, RF-RES-02, RF-RES-03, RF-RES-13 |
| 15.1 | 15.1 - Reserva de Recursos - Lista (Parte 2).png | RF-AUT-10, RF-INI-12, RF-RES-13 |
| 15.2 | 15.2 - Reserva de Recursos - Detalhe do Recurso (Parte 1).png | RF-GER-13, RF-RES-04, RF-RES-10 |
| 15.3 | 15.3 - Reserva de Recursos - Detalhe do Recurso (Parte 2).png | RF-RES-04, RF-RES-05 |
| 15.4 | 15.4 - Reserva de Recursos - Reservar Horarios (Parte 1).png | RF-RES-06 |
| 15.5 | 15.5 - Reserva de Recursos - Reservar Horarios (Parte 2).png | RF-RES-07, RF-RES-08 |
| 15.6 | 15.6 - Reserva de Recursos - Confirmar Reserva.png | RF-RES-09 |
| 15.7 | 15.7 - Reserva de Recursos - Minhas Reservas.png | RF-RES-11 |
| 16 | 16 - Softwares - Todos.png | RF-SOF-01, RF-SOF-04, RF-SOF-05 |
| 16.1 | 16.1 - Softwares - Categorias Expandidas.png | RF-SOF-02, RF-SOF-03 |
| 17 | 17 - Tarefas - Caixa de Entrada.png | RF-GER-08, RF-GER-09, RF-GER-15, RF-TAR-01, RF-TAR-04, RF-TAR-05, RF-TAR-14 |
| 17.1 | 17.1 - Tarefas - Area (Desenvolvimento de Sistemas).png | RF-TAR-06, RF-TAR-07, RF-TAR-08, RF-TAR-09 |
| 17.2 | 17.2 - Tarefas - Adicionar Tarefa (Modal).png | RF-GER-17, RF-NOT-04, RF-TAR-02, RF-TAR-03 |
| 18 | 18 - Aniversariantes - Lista do Mes.png | RF-ANI-01, RF-ANI-02, RF-ANI-04, RF-ANI-05 |
| 18.1 | 18.1 - Aniversariantes - Enviar Mensagem.png | RF-ANI-03 |
| 19 | 19 - Caixa de Ideias - Campanhas.png | RF-IDE-01, RF-IDE-02, RF-IDE-03 |
| 20 | 20 - Social - Feed (Continuacao).png | RF-GER-10, RF-GER-11, RF-INI-08, RF-EVE-12, RF-SOC-01, RF-SOC-02, RF-SOC-03, RF-SOC-04, RF-SOC-05, RF-SOC-06, RF-SOC-07, RF-ANI-06 |
| 21 | 21 - Site Oficial Vivaintra (Landing Page).png | Página pública do VivaIntra; usada como contexto |

### 12.2 Do site para os módulos

| Página do site | Recursos citados | Módulos |
|---|---|---|
| [Comunicação](https://vivaintra.com/recursos/para-comunicacao) | Chat, Comunicado Interno, Reuniões, Avisos, Banners, Blog, Contatos, Enquetes, Eventos, Galerias, Hotsite, Institucional, Newsletters, Notícias, TV Corporativa | CHT, COM, AVI, CAN, CTT, ENQ, EVE, GAL, INS, NTC |
| [Engajamento](https://vivaintra.com/recursos/para-engajamento) | Aniversariantes, Publicações Automáticas, Linha do Tempo, Caixa de Ideias, Classificados, Notificações, Indicadores, Stories, Reconhecimento | ANI, CPA, SOC, IDE, ENG, NOT, IND |
| [Produtividade](https://vivaintra.com/recursos/para-produtividade) | Requisições, Tarefas, Arquivos, Agenda, Base de Conhecimento, Links Úteis, Help Desk, Biblioteca, Reserva, Auditoria | REQ, TAR, ARQ, AGE, BAS, SOF, HLP, BIB, RES, AUD |
| [Recursos Humanos](https://vivaintra.com/recursos/para-recursos-humanos) | Universidade, Holerite, Campanhas, Cargos e Competências, Currículo, Perfil, Tempo de casa, Quadro Organizacional, Recrutamento, Documentos | CAP, HOL, CPA, EST, PER, ANI, REC, DOC |
| [Extranet](https://vivaintra.com/recursos/para-extranet) | Arquivos, Usuários Externos, Notícias Externas, Formulários, Trabalhe Conosco | EXT, REC |
| [Planos](https://www.vivaworks.com.br/softwares/vivaintra/planos) | Política de acesso, menu e layout customizáveis, relatórios, AD e SSO, comunidades, aplicativos | ADM, IND, API, ENG |
| [LGPD](https://vivaintra.com/empresa/lgpd) | Direitos do titular, exclusão, auditoria | LGP, ADM |
| [API](https://vivaintra.com/docs/api/integracao.html) | Token, usuários por CSV, avatar, holerites por XML | API, HOL, ADM |

---

## 13. Decisões pendentes

Estas respostas mudam o projeto. A coluna Adotado mostra o que este documento assumiu até haver definição.

| Nº | Decisão | Adotado aqui |
|:-:|---|---|
| 1 | O MasterIntra atenderá só uma empresa ou será vendido a várias? | Uma empresa, com várias unidades |
| 2 | Quantos usuários no lançamento e em três anos? | Até 1.000 no lançamento e 10.000 como teto |
| 3 | Qual a tecnologia e a hospedagem (nuvem ou servidor próprio)? | Em aberto |
| 4 | Haverá migração dos dados da intranet atual? | Não incluída |
| 5 | O módulo Help Desk será construído ou integrado ao sistema de chamados existente? | Fase 3, a decidir |
| 6 | Quando o comunicado é considerado concluído? | No fim do prazo ou quando todos respondem |
| 7 | Quem pode ver a ficha médica? | Só o titular, até autorização nominal |
| 8 | O aplicativo móvel será nativo, híbrido ou web instalável? | Web responsiva primeiro |
| 9 | Qual sistema de folha enviará os holerites e em que formato? | XML ou CSV |
| 10 | Quais as cores, a marca e o nome definitivo? | Configuráveis |

---

## 14. Glossário

| Termo | Significado |
|---|---|
| **Comunicado Interno** | Comunicação oficial numerada, com prazo e registro de resposta |
| **Responsável direto** | Destinatário principal de um comunicado |
| **Finalidade** | Classificação do comunicado, como Comunicado ou Sistema de Gestão da Qualidade |
| **Segmento** | Grupo de pessoas usado para envio ou visibilidade |
| **Vistar** | Marcar um aviso como visto |
| **Fluxo** | Em Requisições, processo com formulário e etapas. Na Base de Conhecimento, documento que descreve um processo |
| **Etapa** | Passo de um fluxo, com responsável e prazo |
| **Trâmite** | Registro de uma decisão em uma etapa |
| **Feed ou Linha do Tempo** | Lista cronológica de publicações |
| **Endomarketing** | Comunicação e ações voltadas ao público interno |
| **Hotsite** | Página temporária de campanha |
| **SLA** | Prazo acordado de atendimento |
| **SSO** | Autenticação única com a conta corporativa |
| **MFA** | Autenticação com mais de um fator |
| **RBAC** | Controle de acesso por perfil |
| **RPO / RTO** | Perda máxima de dados aceitável / tempo máximo de recuperação |
| **Titular** | Pessoa a quem os dados pessoais se referem |
| **Encarregado (DPO)** | Responsável pela comunicação sobre proteção de dados |
