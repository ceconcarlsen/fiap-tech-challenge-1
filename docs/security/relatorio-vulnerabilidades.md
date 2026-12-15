# Relatório de análise de vulnerabilidades

**Data da análise:** 15/12/2026
**Versão analisada:** branch `develop` (mesma base da entrega)
**Ferramentas:** [Trivy](https://trivy.dev) (imagem Docker e sistema de arquivos) e `npm audit`
**Automação:** o job `security` do GitHub Actions ([ci.yml](../../.github/workflows/ci.yml)) repete estas análises a cada push e pull request e falha o build se surgir vulnerabilidade HIGH ou CRITICAL.

## 1. Resumo

| Alvo | Ferramenta | Antes das correções | Depois das correções |
|---|---|---|---|
| Dependências de produção (`package-lock.json`) | `npm audit --omit=dev` | 4 HIGH | **0** |
| Imagem Docker `oficina-mecanica-api` | `trivy image` (HIGH/CRITICAL) | 1 CRITICAL + 34 HIGH | **0** |
| Código-fonte: dependências, segredos e Dockerfile | `trivy fs --scanners vuln,secret,misconfig` | 0 | **0** |
| Dependências de desenvolvimento (build/teste) | `npm audit` | 28 moderate + 2 high | 28 moderate + 2 high (risco aceito, ver item 4) |

Evidências brutas: [`trivy-image.txt`](trivy-image.txt), [`trivy-fs.txt`](trivy-fs.txt) e [`npm-audit-production.txt`](npm-audit-production.txt).

## 2. Achados e correções

### 2.1 `effect` e `deepmerge-ts` (dependências transitivas do Prisma CLI) — HIGH

- **Achados:** GHSA-7589-6fvf-x4pw (ReDoS em `effect <= 3.22.0`) e GHSA-ggr8-5vv4-36mx (estouro de pilha em `deepmerge-ts < 8.0.0`), trazidos por `prisma → @prisma/config`.
- **Correção sugerida pelo npm:** migrar para o Prisma 7, uma mudança incompatível (*breaking change*).
- **Correção aplicada:** `overrides` no `package.json`, forçando `effect@3.22.6` (patch do mesmo major) e `deepmerge-ts@8.0.2`.
- **Validação:** `prisma generate`, `prisma migrate diff`, `prisma migrate deploy` e os testes de integração continuam passando.

### 2.2 npm embutido na imagem base `node:22-alpine` — 1 CRITICAL + 34 HIGH

- **Achados:** `cross-spawn`, `tar`, `brace-expansion`, `picomatch`, `pacote`, `sigstore` e `ip-address`, todos dentro de `/usr/local/lib/node_modules/npm`. Nenhum está no código ou nas dependências da aplicação.
- **Análise:** a aplicação não usa o npm em tempo de execução, então o gerenciador de pacotes é só superfície de ataque.
- **Correção aplicada:** o estágio final do [Dockerfile](../../Dockerfile) remove `npm`, `npx` e `corepack`. As migrations passam a rodar chamando o CLI do Prisma diretamente com `node`.
- **Validação:** o novo scan não aponta nenhuma vulnerabilidade, e o container sobe, aplica as migrations e responde em `/api/health`.

## 3. Controles de segurança implementados

| Risco | Controle | Onde |
|---|---|---|
| Acesso indevido às APIs administrativas | JWT obrigatório em `/api/admin/**`, com expiração configurável | `JwtAuthGuard`, `AdminController` |
| Senhas expostas | Hash bcrypt (custo 10); a mesma mensagem de erro para e-mail inexistente e para senha errada | `BcryptPasswordHasher`, `LoginUseCase` |
| Dados de entrada inválidos | Validação dos DTOs (`class-validator`, com `whitelist` e `forbidNonWhitelisted`) e validação de domínio nos objetos de valor (CPF/CNPJ com dígito verificador, placa antiga e Mercosul) | `app.setup.ts`, `Document`, `LicensePlate` |
| SQL Injection | Todas as consultas passam pelo Prisma, que usa queries parametrizadas; não há SQL concatenado | camada `infrastructure` |
| Exposição de dados de outros clientes | A API pública exige o CPF/CNPJ do dono da OS; qualquer divergência responde 404, para não revelar quais OS existem | `assertOwnership` |
| Condições de corrida no estoque | Transação única para aprovar o orçamento e baixar o estoque, com lock otimista (`version`) em peças e OS | `PrismaService`, repositórios |
| Segredos no repositório | `.env` no `.gitignore`, apenas `.env.example` versionado; o Trivy (scanner `secret`) não encontrou segredos | `.gitignore`, `trivy-fs.txt` |
| Privilégios do container | Imagem multi-stage rodando como o usuário `node` (não root) e sem gerenciador de pacotes | `Dockerfile` |

## 4. Riscos aceitos

**Dependências de desenvolvimento** (`glob`, `minimatch`, `uuid` e `@fastify/busboy`, trazidas por Jest, Nest CLI e Testcontainers): 28 moderate e 2 high.

São usadas apenas para compilar e testar. A etapa `npm prune --omit=dev` do Dockerfile as remove da imagem, e o scan da imagem confirma que elas não chegam a produção. Serão atualizadas quando as ferramentas publicarem versões compatíveis.

**Valores padrão no `docker-compose.yml`:** `JWT_SECRET` e a senha do admin têm valores padrão apenas para a execução local e a demonstração. Qualquer ambiente compartilhado deve defini-los em um `.env`, e o próprio arquivo traz essa orientação em comentário.

## 5. Como reproduzir

```bash
# dependências de produção
npm audit --omit=dev

# imagem Docker
docker build -t oficina-mecanica-api:scan .
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest \
  image --severity HIGH,CRITICAL --ignore-unfixed oficina-mecanica-api:scan

# código-fonte (dependências, segredos e Dockerfile)
docker run --rm -v "$PWD:/src" aquasec/trivy:latest \
  fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --skip-dirs /src/node_modules /src
```
