# Acolher TEA — Web Physician

Painel web em **Next.js (App Router) + TypeScript + Tailwind**, previsto para consumir a API do `Backend_Server`.

> **Estado atual:** scaffold (health check). Cadastro de pacientes, convites de cuidador e clínica ainda **não** estão ligados à API — use o Backend + Mobile Caregiver (ou integração futura) para esses fluxos.

## Pré-requisitos

- Node.js 20+
- npm
- Docker (opcional, para build/deploy containerizado)

## Configuração

```bash
cp .env.example .env.local
npm install
```

| Variável | Descrição |
|----------|-----------|
| `NEXT_PUBLIC_API_URL` | URL da API Spring Boot (ex.: `http://localhost:8080`) |

## Desenvolvimento

```bash
npm run dev
```

App: http://localhost:3000

## Docker

```bash
docker compose up --build
```

A imagem usa `output: "standalone"` do Next.js (multi-stage).

## Estrutura

```
src/
  app/          # rotas (App Router)
  lib/api.ts    # cliente HTTP da API compartilhada
```
