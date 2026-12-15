# Linguagem Ubíqua e Glossário

A linguagem ubíqua é o vocabulário que a oficina usa no dia a dia. Os mesmos termos aparecem na documentação, nos diagramas, na API e no código.

O código segue o padrão internacional de nomes em inglês. Por isso cada termo tem uma tradução fixa: a coluna **No código** mostra o nome exato da classe, enum, campo ou rota. Um termo nunca muda de nome entre contextos.

## 1. Termos do domínio

| Termo (negócio) | No código | Contexto | Definição |
|---|---|---|---|
| Ordem de Serviço (OS) | `ServiceOrder` | Ordem de Serviço | Registro de um atendimento: cliente, veículo, serviços, peças/insumos, orçamento, status e histórico. É a raiz do agregado principal. |
| Número da OS | `ServiceOrder.number` | Ordem de Serviço | Número sequencial e legível da OS (o `id` é um UUID técnico). |
| Cliente | `Customer` | Cadastro | Pessoa física ou jurídica dona do veículo, identificada por CPF ou CNPJ. |
| Documento (CPF/CNPJ) | `Document` (VO), `DocumentType.CPF / CNPJ` | Compartilhado | Identificador fiscal do cliente, validado pelos dígitos verificadores. Aceita com ou sem máscara e também o CNPJ alfanumérico. |
| Veículo | `Vehicle` | Cadastro | Veículo do cliente, com placa, marca, modelo e ano. |
| Placa | `LicensePlate` (VO) | Compartilhado | Placa no padrão antigo (`ABC1234`) ou Mercosul (`ABC1D23`), normalizada em maiúsculas e sem hífen. |
| Serviço | `RepairService` | Catálogo | Mão de obra oferecida pela oficina (ex.: troca de óleo, alinhamento), com preço e tempo estimado. Chama-se `RepairService` para não confundir com "service" do NestJS. |
| Peça | `Part` com `type = PART` | Estoque | Item físico aplicado ao veículo (ex.: filtro, pastilha de freio). |
| Insumo | `Part` com `type = SUPPLY` | Estoque | Material consumido no serviço (ex.: óleo, fluido de freio). |
| Código da peça (SKU) | `Part.sku` | Estoque | Código único da peça ou insumo no estoque. |
| Estoque | `Part.stockQuantity` | Estoque | Quantidade disponível. Nunca fica negativa. |
| Estoque mínimo | `Part.minimumStock` | Estoque | Nível que, ao ser atingido, gera o alerta de reposição. |
| Entrada de estoque | `Part.restock()` · `POST /admin/parts/:id/stock-entries` | Estoque | Reposição de peças/insumos. |
| Baixa de estoque | `Part.withdraw()` | Estoque | Retirada das peças da OS, feita quando o orçamento é aprovado. |
| Item de serviço da OS | `ServiceItem` (VO) | Ordem de Serviço | Serviço incluído na OS, com nome e preço congelados (*snapshot*) no momento da inclusão. |
| Item de peça/insumo da OS | `PartItem` (VO) | Ordem de Serviço | Peça ou insumo incluído na OS, com quantidade e preço congelados. |
| Orçamento | `Budget` (VO) · `issueBudget()` | Ordem de Serviço | Valor total calculado automaticamente (Σ serviços + Σ peças/insumos), enviado ao cliente para aprovação. |
| Aprovação / Rejeição do orçamento | `BudgetDecision.APPROVED / REJECTED` | Ordem de Serviço | Decisão do cliente sobre o orçamento. A aprovação inicia a execução; a rejeição encerra a OS sem execução. |
| Diagnóstico | `startDiagnosis()` | Ordem de Serviço | Etapa em que o mecânico avalia o veículo e define os itens da OS. |
| Histórico de status | `StatusChange` (VO) · `ServiceOrder.history` | Ordem de Serviço | Lista com data e hora de cada mudança de status. É a base do cálculo de tempo. |
| Tempo de execução | `executionMinutes` | Ordem de Serviço | Minutos entre a entrada em *Em execução* e a entrada em *Finalizada*. |
| Tempo médio de execução | `executionTimeReport()` · `GET /admin/service-orders/metrics/execution-time` | Ordem de Serviço | Média do tempo de execução das OS executadas, no geral e por serviço. |
| Acompanhamento da OS | `track()` · `GET /public/service-orders/:id?document=` | Ordem de Serviço | Consulta do cliente, que comprova ser dono da OS informando o CPF/CNPJ. |
| Administrador / Usuário | `User` | Identidade | Funcionário que acessa as APIs administrativas. |
| Token de acesso | `accessToken` (JWT) | Identidade | Credencial com prazo de validade obtida no login (`POST /auth/login`). |
| Valor monetário | `Money` (VO) | Compartilhado | Valor em reais, guardado em centavos inteiros para evitar erros de arredondamento. A API recebe e devolve reais (`120.5`). |

## 2. Status da Ordem de Serviço

| Status (negócio) | No código (`ServiceOrderStatus`) | Significado | Próximos status permitidos |
|---|---|---|---|
| Recebida | `RECEIVED` | OS aberta; veículo recebido. | Em diagnóstico |
| Em diagnóstico | `IN_DIAGNOSIS` | Mecânico avaliando e incluindo itens. | Aguardando aprovação |
| Aguardando aprovação | `AWAITING_APPROVAL` | Orçamento gerado e enviado ao cliente. | Em execução (aprovado) · Finalizada (rejeitado) |
| Em execução | `IN_PROGRESS` | Orçamento aprovado; peças baixadas; serviço em andamento. | Finalizada |
| Finalizada | `COMPLETED` | Serviço concluído, ou OS encerrada por rejeição do orçamento. | Entregue |
| Entregue | `DELIVERED` | Veículo devolvido ao cliente. Estado final. | — |

As transições ficam em `ALLOWED_TRANSITIONS` (`src/modules/service-order/domain/service-order-status.ts`). Qualquer outra transição é recusada com `BusinessRuleError` (HTTP 422).

## 3. Comandos, eventos e políticas

| Comando (negócio) | Método / rota | Evento de domínio | Política associada |
|---|---|---|---|
| Abrir OS | `OpenServiceOrderUseCase` · `POST /admin/service-orders` | `ServiceOrderOpened` | Identificar o cliente pelo CPF/CNPJ; cadastrar o veículo se a placa for nova. |
| Iniciar diagnóstico | `startDiagnosis()` · `POST /admin/service-orders/:id/diagnosis` | `DiagnosisStarted` | — |
| Incluir itens | `addService()` / `addPart()` · `POST /admin/service-orders/:id/items` | — | O serviço precisa estar ativo, a peça precisa ter estoque e o preço é congelado. |
| Gerar orçamento | `issueBudget()` · `POST /admin/service-orders/:id/budget` | `BudgetIssued` | O total é calculado automaticamente. |
| Aprovar orçamento | `approveBudget()` · `POST .../budget/approval` (admin ou público) | `BudgetApproved`, `ServiceExecutionStarted`, `PartWithdrawn` | Baixar o estoque na mesma transação; se faltar peça, nada é gravado. |
| Rejeitar orçamento | `rejectBudget()` · `POST .../budget/rejection` (admin ou público) | `BudgetRejected` | Encerrar a OS sem execução e sem baixar estoque. |
| Finalizar serviço | `complete()` · `POST /admin/service-orders/:id/completion` | `ServiceOrderCompleted` | Registrar o tempo de execução. |
| Entregar veículo | `deliver()` · `POST /admin/service-orders/:id/delivery` | `VehicleDelivered` | — |
| Registrar entrada de estoque | `restock()` · `POST /admin/parts/:id/stock-entries` | `PartRestocked` | — |
| (consequência da baixa) | `withdraw()` | `PartStockBelowMinimum` | Alertar quando o estoque atingir o mínimo. |

Os eventos são registrados no agregado (`AggregateRoot.recordEvent`) e publicados pelo `EventPublisher` só depois do *commit* da transação.

## 4. Atores

| Ator | Como usa o sistema |
|---|---|
| Atendente | Identifica o cliente, abre a OS, gera o orçamento e entrega o veículo (API administrativa com JWT). |
| Mecânico | Faz o diagnóstico, inclui itens e finaliza o serviço (API administrativa com JWT). |
| Gestor | Mantém os cadastros, o catálogo e o estoque, e acompanha os indicadores (API administrativa com JWT). |
| Cliente | Acompanha a OS e aprova ou rejeita o orçamento (API pública com CPF/CNPJ). |
