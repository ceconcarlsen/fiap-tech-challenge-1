# ADR 0002 — PostgreSQL como banco de dados

- **Status:** aceita
- **Data:** 15/12/2026

## Contexto

Os dados da oficina são fortemente relacionais: cliente → veículos → ordens de serviço → itens → serviços e peças. Os fluxos principais exigem **transações**, como aprovar o orçamento e baixar o estoque de forma atômica. Também é preciso garantir **unicidade** (CPF/CNPJ, placa, SKU) e fazer **consultas agregadas**, como o tempo médio de execução e as peças abaixo do mínimo.

## Decisão

Usar **PostgreSQL 17**, acessado pelo **Prisma ORM**, com o schema versionado em migrations (`prisma/migrations`).

Pontos que pesaram:

1. **ACID e transações.** Aprovar o orçamento e baixar o estoque acontecem em uma única transação, com rollback se faltar peça.
2. **Integridade no próprio banco.** Chaves estrangeiras, índices únicos (documento, placa, SKU, nome do serviço) e enums para os status.
3. **Concorrência.** O lock otimista usa uma coluna `version` (`UPDATE ... WHERE id = ? AND version = ?`) e evita que duas aprovações simultâneas consumam a mesma peça.
4. **Consultas.** Junções e agregações (histórico de status, relatórios) são naturais em SQL.
5. **Operação.** É open source, tem imagem oficial leve (`postgres:17-alpine`) e é suportado em todos os provedores de nuvem.

## Consequências

- O modelo relacional pede migrations a cada mudança de schema. Elas são aplicadas automaticamente na subida do container (`prisma migrate deploy`).
- Valores monetários ficam em **centavos inteiros** (`*_cents`), sem problemas de ponto flutuante.
- **Alternativas descartadas:**
  - MongoDB: as transações entre coleções são menos naturais, e o domínio é relacional e precisa de restrições de unicidade.
  - MySQL: seria viável, mas o PostgreSQL oferece enums nativos e comparação entre colunas no ORM.
