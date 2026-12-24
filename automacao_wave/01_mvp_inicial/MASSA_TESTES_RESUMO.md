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

CA-02, CA-03, CA-06 e CA-07 são de fases futuras e não têm massa de testes.

## Salvaguardas

- `NODE_ENV=production` aborta antes de qualquer gravação.
- Sem `--confirm-local`, o seed aborta.
- `SEED_TEST_PASSWORD` ausente ou com menos de 12 caracteres aborta.
- O seed não apaga dados.
- Os testes de integração criam empresas próprias e não dependem desta massa.
