# ADR 0001 — Monólito modular organizado em camadas e por bounded context

- **Status:** aceita
- **Data:** 15/12/2026

## Contexto

O MVP precisa entregar rápido o fluxo da Ordem de Serviço, com uma equipe de uma pessoa e implantação simples via `docker compose`. O enunciado pede um monólito em camadas, mas o domínio já tem contextos com linguagens diferentes: Ordem de Serviço, Cadastro, Catálogo/Estoque e Identidade.

## Decisão

- Construir **um único deployable** (monólito) dividido em **módulos por bounded context** (`src/modules/<contexto>`).
- Organizar cada módulo nas mesmas camadas:
  - `domain`: entidades, objetos de valor, regras e portas de repositório, sem dependência de framework.
  - `application`: casos de uso e serviços de aplicação.
  - `infrastructure`: Prisma, bcrypt e JWT.
  - `interfaces/http`: controllers e DTOs.
- Fazer as dependências apontarem para o domínio (inversão de dependência). Repositórios e serviços técnicos são portas (classes abstratas) implementadas na infraestrutura e ligadas pela injeção de dependência do NestJS.
- Permitir que um contexto fale com outro só por serviços de aplicação, nunca acessando o repositório do outro.
- Reunir os conceitos compartilhados (`Document`, `LicensePlate`, `Money`, erros, `AggregateRoot`) em um kernel compartilhado pequeno (`src/shared`).

## Consequências

- **Positivas:**
  - Uma única implantação, transações locais (ACID) entre contextos e depuração simples.
  - Os testes de domínio e de aplicação rodam sem banco, usando repositórios em memória.
  - As fronteiras explícitas permitem extrair um contexto, como o Estoque, para um serviço no futuro.
- **Negativas:**
  - Um defeito pode derrubar o sistema todo.
  - Não há escala independente por contexto.
  - A disciplina das fronteiras depende de revisão de código, pois o compilador não as impõe.
- **Alternativa descartada:** microsserviços. Trariam complexidade operacional (rede, consistência eventual, observabilidade) sem benefício para um MVP.
