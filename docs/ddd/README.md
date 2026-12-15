# Documentação DDD

Modelagem de domínio do **Sistema Integrado de Atendimento e Execução de Serviços** da oficina mecânica.

| Artefato | Arquivo |
|---|---|
| Event Storming dos 3 fluxos (PDF) | [event-storming.pdf](event-storming.pdf) |
| Diagramas: contextos, modelo de domínio, máquina de estados e C4 (PDF) | [diagramas.pdf](diagramas.pdf) |
| Linguagem ubíqua e glossário | [linguagem-ubiqua.md](linguagem-ubiqua.md) |
| Fontes editáveis no Excalidraw | [excalidraw/](excalidraw/) (abrir em https://excalidraw.com → *Open*) |
| Imagens SVG | [img/](img/) |
| Decisões de arquitetura (ADRs) | [../adr/](../adr/) |

Os arquivos `.excalidraw` são a fonte dos diagramas e os PDFs são a exportação deles. Para regenerar tudo depois de mudar o modelo, rode `node tools/diagrams/diagrams.mjs docs/ddd` e imprima os HTML gerados em PDF.

## 1. Domínio e subdomínios

| Subdomínio | Tipo | Por quê |
|---|---|---|
| Ordem de Serviço (atendimento e execução) | **Core** | É o diferencial do negócio: o fluxo da OS, o orçamento, a aprovação e o acompanhamento pelo cliente. |
| Catálogo e Estoque | Supporting | É necessário para orçar e executar, mas não diferencia a oficina. |
| Cadastro de clientes e veículos | Supporting | São os dados de referência da OS. |
| Identidade e Acesso | Generic | É um problema resolvido com padrões de mercado (JWT, bcrypt). |

## 2. Event Storming

[event-storming.pdf](event-storming.pdf) traz um quadro para cada fluxo pedido. A legenda de cores segue a convenção do Event Storming: ator, comando, agregado, evento, política, read model e hotspot.

1. **Criação da OS.** Identificar o cliente pelo CPF/CNPJ → cadastrar o veículo se for novo → abrir a OS → diagnóstico → incluir serviços, peças e insumos → gerar o orçamento automaticamente.
2. **Acompanhamento da OS.** O cliente consulta o andamento → aprova (com baixa de estoque) ou rejeita → execução → finalização (tempo de execução) → entrega. O hotspot registra as transições inválidas.
3. **Gestão de peças e insumos.** Cadastro → entrada de estoque → baixa disparada pela aprovação do orçamento → alerta de estoque mínimo. Os hotspots tratam a concorrência (lock otimista) e a falta de estoque (rollback).

Os comandos, eventos, políticas e atores, com os nomes usados no código, estão na seção 3 da [linguagem ubíqua](linguagem-ubiqua.md#3-comandos-eventos-e-políticas).

## 3. Bounded contexts e mapa de contextos

| Contexto | Módulo | Responsabilidade |
|---|---|---|
| Ordem de Serviço | `src/modules/service-order` | Ciclo de vida da OS, orçamento, status, histórico, acompanhamento e tempo de execução. |
| Cadastro | `src/modules/registry` | Clientes (CPF/CNPJ) e veículos (placa). |
| Catálogo e Estoque | `src/modules/catalog` | Serviços, peças/insumos e controle de estoque. |
| Identidade e Acesso | `src/modules/identity` | Usuários administrativos, login e JWT. |
| Kernel compartilhado | `src/shared` | `Document`, `LicensePlate`, `Money`, `AggregateRoot`, erros de domínio e portas de transação e eventos. |

Relações (página 1 de [diagramas.pdf](diagramas.pdf)):

- **Cadastro → Ordem de Serviço (Cliente-Fornecedor).** A OS usa `CustomerService` e `VehicleService`, os serviços de aplicação do contexto de Cadastro, e guarda apenas `customerId` e `vehicleId`.
- **Catálogo → Ordem de Serviço (Cliente-Fornecedor + ACL).** O `OrderItemResolver` traduz serviços e peças do catálogo para itens da OS (`ServiceItem`/`PartItem`), congelando nome e preço. Uma mudança de preço no catálogo não altera orçamentos já emitidos.
- **Ordem de Serviço → Estoque.** Na aprovação, o caso de uso `DecideBudgetUseCase` chama `PartService.withdrawForServiceOrder` dentro da mesma transação.
- **Open Host Service.** A API pública `/api/public/service-orders` é a linguagem publicada para o cliente; os dados internos não são expostos.

Como é um monólito modular, os contextos se comunicam por chamadas em processo entre serviços de aplicação, nunca acessando o repositório de outro contexto. Isso permite extrair um contexto para um serviço separado no futuro.

## 4. Agregados, entidades e objetos de valor

Página 2 de [diagramas.pdf](diagramas.pdf).

| Agregado (raiz) | Entidades / VOs internos | Invariantes protegidas |
|---|---|---|
| `ServiceOrder` | `ServiceItem`, `PartItem`, `Budget`, `StatusChange` (VOs) | Transições válidas de status; itens só em *Recebida*/*Em diagnóstico*; orçamento com ao menos um item; decisão só em *Aguardando aprovação*. |
| `Part` | — | Estoque nunca negativo; quantidades positivas; alerta ao atingir o mínimo. |
| `Customer` | `Document` (VO) | CPF/CNPJ válido e único. |
| `Vehicle` | `LicensePlate` (VO) | Placa válida e única; ano entre 1886 e o próximo ano. |
| `RepairService` | `Money` (VO) | Nome único; preço não negativo; só serviços ativos entram em uma OS. |
| `User` | — | E-mail único; senha guardada como hash. |

Regras de modelagem aplicadas:

- Agregados se referenciam apenas por id. A OS não carrega objetos `Customer` ou `Part`.
- Cada transação altera os agregados de um caso de uso, com consistência garantida por transação ACID e lock otimista (`version`) em `ServiceOrder` e `Part`.
- Os objetos de valor são imutáveis e validados na criação (`Document.create`, `LicensePlate.create`, `Money.fromReais`).

## 5. Relação entre documentação e código

| Conceito da modelagem | Onde está no código |
|---|---|
| Agregado Ordem de Serviço e máquina de estados | `src/modules/service-order/domain/service-order.ts`, `service-order-status.ts` |
| Itens, orçamento e histórico (VOs) | `src/modules/service-order/domain/order-items.ts` |
| Comandos do fluxo da OS (casos de uso) | `src/modules/service-order/application/open-service-order.use-case.ts`, `workflow.use-cases.ts` |
| Read models (acompanhamento, listagem, tempo médio) | `src/modules/service-order/application/service-order.queries.ts` |
| ACL Catálogo → OS | `src/modules/service-order/application/order-item-resolver.ts` |
| Política "aprovar ⇒ baixar estoque" | `DecideBudgetUseCase` em `workflow.use-cases.ts` + `Part.withdraw()` em `src/modules/catalog/domain/part.ts` |
| Política "estoque mínimo" | `Part.withdraw()` emite `PartStockBelowMinimum`; consulta `GET /admin/parts?belowMinimum=true` |
| Eventos de domínio | `src/shared/domain/domain-event.ts` (`AggregateRoot`), publicados por `EventPublisher` após o commit |
| Objetos de valor compartilhados | `src/shared/domain/value-objects/` |
| Unidade de trabalho / transação | `src/shared/infrastructure/database/prisma.service.ts`, `ServiceOrderUnitOfWork` |
| API pública (OHS) | `src/modules/service-order/interfaces/http/public-service-orders.controller.ts` |
| Testes das regras de domínio | `*.spec.ts` ao lado de cada arquivo; fluxo completo em `test/service-order-flow.e2e-spec.ts` |
