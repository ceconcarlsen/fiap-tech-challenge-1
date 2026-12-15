# ADR 0004 — Node.js, NestJS e Prisma

- **Status:** aceita
- **Data:** 15/12/2026

## Contexto

É preciso escolher uma stack que entregue uma API REST com Swagger, validação, injeção de dependência e testes, e que também permita isolar o domínio do framework.

## Decisão

- **Node.js 22 (LTS) + TypeScript (strict).** A tipagem estática ajuda a modelar objetos de valor e estados.
- **NestJS 11.**
  - Os módulos mapeiam os bounded contexts, e a injeção de dependência liga as portas às implementações.
  - O Swagger é gerado pelos decorators.
  - Os pipes de validação (`class-validator`) fazem a validação de entrada.
  - O NestJS **fica restrito às camadas `interfaces` e `infrastructure`**: o domínio não importa nada do framework, e a aplicação usa apenas `@Injectable` para o registro na DI.
- **Prisma 6.**
  - Gera um cliente tipado e versiona as migrations.
  - As queries são parametrizadas, o que evita SQL injection.
  - As transações são compartilhadas entre repositórios por um contexto de transação ambiente (`AsyncLocalStorage`), sem vazar o Prisma para a aplicação.
- **Jest + Testcontainers.**
  - Os testes unitários usam repositórios em memória.
  - Os testes de integração sobem um PostgreSQL real em container.

## Consequências

- O NestJS abstrai bastante coisa. Por isso a regra de não usar o framework no domínio é seguida à risca, e o domínio é testado sem ele.
- O Prisma não oferece lock pessimista declarativo. A concorrência é tratada com lock otimista (coluna `version`).
- **Alternativa considerada:** Fastify puro, mais leve, mas exigiria montar manualmente a DI, a validação e o Swagger.
