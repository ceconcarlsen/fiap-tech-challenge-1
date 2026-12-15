# Oficina Mecânica — Sistema Integrado de Atendimento e Execução de Serviços

Back-end (MVP) para a gestão de uma oficina mecânica: ordens de serviço, orçamento, acompanhamento pelo cliente, cadastros e estoque de peças e insumos.

Projeto do **Tech Challenge — Fase 1** da Pós Tech em Arquitetura de Software (SOAT) da FIAP.

| | |
|---|---|
| Documentação DDD | [docs/ddd](docs/ddd/README.md) · Excalidraw: _link público a preencher_ |
| Vídeo de demonstração | _link do YouTube a preencher_ |
| Relatório de vulnerabilidades | [docs/security/relatorio-vulnerabilidades.md](docs/security/relatorio-vulnerabilidades.md) |
| Decisões de arquitetura | [docs/adr](docs/adr) |

---

## 1. Objetivo

Uma oficina de médio porte precisa sair de um processo manual e sujeito a erros. A solução precisa:

- organizar o atendimento ao cliente em **Ordens de Serviço (OS)**;
- gerar **orçamentos automáticos** e registrar a aprovação do cliente;
- **controlar o estoque** de peças e insumos, baixando o que cada OS usa;
- permitir que o cliente **acompanhe o andamento** da OS pela API;
- dar ao gestor a visão de **tempo médio de execução** dos serviços.

## 2. Solução

**Fluxo principal**

1. O atendente identifica o cliente pelo **CPF/CNPJ** e abre a OS. O veículo é cadastrado na hora se a placa for nova.
2. A OS passa pelo diagnóstico, quando o mecânico inclui serviços, peças e insumos. Os preços ficam congelados na OS.
3. O orçamento é **gerado automaticamente** (soma de serviços, peças e insumos) e a OS fica *Aguardando aprovação*.
4. O cliente consulta e **aprova ou rejeita** o orçamento pela API pública, informando o CPF/CNPJ.
   - Na aprovação, as peças são **baixadas do estoque na mesma transação**; se faltar peça, nada é gravado.
   - Na rejeição, a OS é encerrada sem execução.
5. A OS é finalizada e o veículo entregue. O histórico de status gera o **tempo de execução**.

**Status e transições** (qualquer outra transição responde HTTP 422):

```
Recebida → Em diagnóstico → Aguardando aprovação ─(aprova)→ Em execução → Finalizada → Entregue
                                                └─(rejeita)────────────────→ Finalizada
```

**Também incluído**

- CRUD de clientes, veículos, serviços e peças/insumos.
- Entrada de estoque e alerta de estoque mínimo.
- Listagem e detalhe de OS.
- Métrica de tempo médio de execução, no geral e por serviço.
- Validação de CPF/CNPJ (incluindo o CNPJ alfanumérico) e de placa (padrão antigo e Mercosul).

## 3. Arquitetura

**Monólito modular** organizado por **bounded context** e em **camadas** (DDD). Detalhes nas [ADRs](docs/adr) e nos [diagramas C4](docs/ddd/diagramas.pdf).

```
interfaces/http  →  application  →  domain  ←  infrastructure
(controllers,       (casos de uso,   (agregados,   (Prisma, bcrypt,
 DTOs, Swagger)      portas)          VOs, regras)  JWT)
```

| Bounded context | Módulo | Papel |
|---|---|---|
| Ordem de Serviço (core) | `service-order` | Ciclo de vida da OS, orçamento, acompanhamento, métricas |
| Cadastro | `registry` | Clientes e veículos |
| Catálogo e Estoque | `catalog` | Serviços, peças/insumos, estoque |
| Identidade e Acesso | `identity` | Login e JWT |

**Decisões técnicas**

- **Domínio isolado do framework.** O domínio não importa NestJS nem Prisma, e as regras são testadas sem banco.
- **Transações.** Uma transação ambiente (`AsyncLocalStorage`) é compartilhada por todos os repositórios de um caso de uso. Os eventos de domínio são publicados só após o commit.
- **Concorrência.** Lock otimista (`version`) nos agregados `ServiceOrder` e `Part`.
- **Valores monetários.** Guardados em centavos inteiros; a API recebe e devolve reais.

## 4. Tecnologias

Node.js 22 · TypeScript 5 · NestJS 11 · Prisma 6 · PostgreSQL 17 · JWT · bcrypt · class-validator · Swagger (OpenAPI) · Jest · Supertest · Testcontainers · Docker / Docker Compose · GitHub Actions · Trivy

## 5. Pré-requisitos

- Para rodar a aplicação: **Docker** e **Docker Compose**.
- Para desenvolver e rodar os testes: **Node.js 22+** e npm. Os testes de integração também usam o Docker.

## 6. Como executar

```bash
docker compose up -d --build
```

- **API:** http://localhost:3000/api
- **Swagger:** http://localhost:3000/docs
- **Health check:** http://localhost:3000/api/health

Ao subir, o container aplica as migrations e carrega os **dados de demonstração** (`SEED_DEMO_DATA=true`).

Se a porta 3000 ou 5432 já estiver em uso, troque as portas do host:

```bash
API_PORT=3001 DB_PORT=5433 docker compose up -d --build
```

Para parar e apagar os dados:

```bash
docker compose down -v
```

**Rodar sem Docker** (com um PostgreSQL acessível):

```bash
cp .env.example .env     # ajuste DATABASE_URL e JWT_SECRET
npm ci
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

## 7. Testes

```bash
npm test             # testes unitários (domínio + aplicação)
npm run test:cov     # com cobertura; falha abaixo de 80%
npm run test:e2e     # integração: sobe PostgreSQL via Testcontainers (requer Docker)
npm run lint
```

| Suíte | Conteúdo | Resultado |
|---|---|---|
| Unitários | 119 testes: objetos de valor, agregados, máquina de estados, casos de uso | Cobertura de domínio e aplicação: **99,4%** linhas · **96,4%** branches |
| Integração | 13 testes com PostgreSQL real, migrations reais e HTTP | JWT, validações, conflitos, estoque, fluxo completo da OS, API pública e rollback da transação |

O pipeline do GitHub Actions ([ci.yml](.github/workflows/ci.yml)) roda lint, build, os testes com a meta de cobertura, os testes de integração, o `npm audit` e o Trivy.

## 8. Documentação da API (Swagger)

O Swagger fica em **`/docs`**. Para usar as rotas administrativas, faça login em `POST /api/auth/login`, clique em **Authorize** e cole o `accessToken`.

| Grupo | Rotas principais |
|---|---|
| Autenticação | `POST /api/auth/login` |
| Clientes | `GET/POST /api/admin/customers` · `GET/PUT/DELETE /api/admin/customers/:id` · `GET /api/admin/customers/by-document/:document` |
| Veículos | `GET/POST /api/admin/vehicles` · `GET/PUT/DELETE /api/admin/vehicles/:id` |
| Serviços | `GET/POST /api/admin/services` · `GET/PUT/DELETE /api/admin/services/:id` |
| Peças e insumos | `GET/POST /api/admin/parts` (`?belowMinimum=true`) · `GET/PUT/DELETE /api/admin/parts/:id` · `POST /api/admin/parts/:id/stock-entries` |
| Ordens de serviço | `POST/GET /api/admin/service-orders` (`?status=&customerId=`) · `GET /api/admin/service-orders/:id` |
| Fluxo da OS | `POST /api/admin/service-orders/:id/` + `diagnosis`, `items`, `budget`, `budget/approval`, `budget/rejection`, `completion`, `delivery` |
| Métricas | `GET /api/admin/service-orders/metrics/execution-time` |
| Cliente (público) | `GET /api/public/service-orders/:id?document=` · `POST /api/public/service-orders/:id/budget/approval` · `POST .../budget/rejection` |

Os erros seguem um formato único (`statusCode`, `error`, `message`):

- 400: validação
- 401: autenticação
- 404: recurso não encontrado
- 409: conflito
- 422: regra de negócio

## 9. Banco de dados

**PostgreSQL 17**, pelos motivos abaixo (detalhes na [ADR 0002](docs/adr/0002-banco-de-dados-postgresql.md)):

- **Dados relacionais.** Cliente → veículos → OS → itens → serviços/peças, com chaves estrangeiras e índices únicos (CPF/CNPJ, placa, SKU).
- **Transações ACID.** Aprovar o orçamento e baixar o estoque é uma operação atômica.
- **Concorrência.** O lock otimista com a coluna `version` impede que duas aprovações consumam a mesma peça.
- **Consultas agregadas.** O tempo médio de execução e as peças abaixo do mínimo são resolvidos em SQL.
- **Operação simples.** É open source e tem imagem oficial leve.

O schema está em [prisma/schema.prisma](prisma/schema.prisma) e as migrations em [prisma/migrations](prisma/migrations).

## 10. Credenciais e dados de demonstração

| Item | Valor |
|---|---|
| Usuário administrador | `admin@oficina.com` |
| Senha | `Admin@123` |
| Cliente PF | Maria Souza — CPF `529.982.247-25` — veículo `BRA2E19` |
| Cliente PJ | Transportes Rápidos Ltda — CNPJ `11.222.333/0001-81` |
| Serviços | Troca de óleo, Alinhamento, Balanceamento, Revisão de freios, Diagnóstico eletrônico |
| Peças/insumos | `OLEO-5W30-1L`, `FILTRO-OLEO`, `PASTILHA-DIANT`, `FLUIDO-FREIO` (este no estoque mínimo) |

Os documentos e as credenciais são fictícios e servem **apenas para demonstração**. Em um ambiente compartilhado, defina `JWT_SECRET`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` em um arquivo `.env`.

**Exemplo rápido**

```bash
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@oficina.com","password":"Admin@123"}' | jq -r .accessToken)

curl -s -X POST localhost:3000/api/admin/service-orders \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"customerDocument":"529.982.247-25",
       "vehicle":{"licensePlate":"BRA2E19","brand":"VW","model":"Gol","year":2019}}'
```

## 11. Estrutura de diretórios

```
.
├── src/
│   ├── main.ts / app.setup.ts / app.module.ts   # bootstrap, pipes, filtro de erros, Swagger
│   ├── seed.ts                                  # dados de demonstração (idempotente)
│   ├── shared/                                  # kernel compartilhado
│   │   ├── domain/            # Document, LicensePlate, Money, AggregateRoot, erros
│   │   ├── application/       # portas: TransactionManager, EventPublisher
│   │   └── infrastructure/    # PrismaService, filtro HTTP, health check
│   └── modules/
│       ├── identity/          # login e JWT
│       ├── registry/          # clientes e veículos
│       ├── catalog/           # serviços, peças/insumos e estoque
│       └── service-order/     # ordem de serviço (core domain)
│           ├── domain/            # agregado, status, itens, repositório (porta)
│           ├── application/       # casos de uso e consultas
│           ├── infrastructure/    # repositório Prisma
│           ├── interfaces/http/   # controllers admin e público, DTOs
│           └── testing/           # repositório em memória para testes
├── prisma/                    # schema e migrations
├── test/                      # testes de integração (Testcontainers)
├── docs/
│   ├── ddd/                   # Event Storming, diagramas, linguagem ubíqua (PDF + Excalidraw)
│   ├── adr/                   # decisões de arquitetura
│   └── security/              # relatório de vulnerabilidades e saídas dos scanners
├── tools/diagrams/            # gerador dos diagramas Excalidraw/SVG
├── .github/workflows/ci.yml   # pipeline de CI
├── Dockerfile · docker-entrypoint.sh · docker-compose.yml
└── .env.example
```

## 12. Fluxo de trabalho no repositório

- A branch `main` é protegida e só recebe alterações por **pull request** com o CI verde.
- O desenvolvimento acontece em `develop` e em branches de feature.
- Os commits seguem o [Conventional Commits](https://www.conventionalcommits.org/).

## 13. Links da entrega

- **Documentação DDD (Excalidraw):** _link público a preencher_ — cópia exportada em [docs/ddd](docs/ddd/README.md)
- **Vídeo de demonstração (YouTube):** _link a preencher_
