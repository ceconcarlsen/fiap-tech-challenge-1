# ADR 0003 — JWT nas APIs administrativas e acesso do cliente por CPF/CNPJ

- **Status:** aceita
- **Data:** 15/12/2026

## Contexto

O enunciado exige autenticação JWT nas APIs administrativas e que o cliente acompanhe a OS e aprove o orçamento via API. O MVP não tem cadastro de senha para clientes.

## Decisão

- **API administrativa (`/api/admin/**`).**
  - O acesso é feito com Bearer JWT (HS256), com expiração configurável (`JWT_EXPIRES_IN`).
  - O token é obtido em `POST /api/auth/login`.
  - As senhas são guardadas com bcrypt.
  - Um guard próprio (`JwtAuthGuard`) é aplicado por meio do decorator `AdminController`, de modo que um controller administrativo não pode nascer sem proteção.
- **API pública (`/api/public/service-orders`).**
  - O cliente informa o **id da OS** (UUID, não sequencial) e o **CPF/CNPJ do titular**.
  - Quando o documento não confere, a API responde **404**, e não 403, para não revelar que a OS existe.
  - A API pública só permite consultar, aprovar e rejeitar.

## Consequências

- A implementação é simples, sem estado no servidor (*stateless*) e fácil de testar.
- O UUID dificulta a enumeração de OS, e o CPF/CNPJ funciona como um segundo fator de posse. Mesmo assim, não é uma autenticação forte.
- **Evolução prevista:** enviar ao cliente um link com token assinado de uso único (por e-mail ou WhatsApp), adicionar rate limiting na API pública e usar refresh tokens e perfis (RBAC) na API administrativa.
