# Acolher TEA — Web Physician

Painel do médico em **Next.js + TypeScript + Tailwind**. Consome `Backend_Server` com `X-Client-Id: web-physician`.

Referência de produto/auth: **Mobile_Caregiver** (ignore `Frontend_APP`).

## Funcionalidades

- Login / cadastro médico (CRM, convite)
- Home **Agenda do dia** (consultas, atalhos para iniciar/gerir)
- Pacientes: busca, cadastro, ficha, convite/vínculo — **visão global** (qualquer médico ativo vê todos os pacientes; não filtrados por organização/unidade)
- Atenção clínica (atrasos, crises, cuidador pendente, adesão): alertas na **visão geral do paciente**, não na home
- Histórico do diário e desfecho a desfecho (continuidade)
- Medicações (prescrição) + adesão
- Insights com gráficos (Recharts) + imprimir
- Perfil clínico, notas do médico, anexos (download), auditoria
- Cuidadores: busca e pacientes vinculados
- Workplace (organização/unidade): contexto para **agendar consultas**, não para isolar a lista de pacientes

## Subir

```bash
# Backend
cd ../Backend_Server && ./mvnw spring-boot:run

# Web
cp .env.example .env.local
npm install
npm run dev
```

- App: http://localhost:3000  
- API: `NEXT_PUBLIC_API_URL` (padrão `http://localhost:8080`)

## Rotas principais

| Rota | Função |
|------|--------|
| `/home` | Agenda do dia |
| `/patients` | Busca / lista (caseload compartilhado) |
| `/patients/new` | Cadastro |
| `/patients/[id]` | Visão geral (inclui badges de atenção) |
| `/patients/[id]/*` | Cuidado, análises, registro, consultas, etc. |
| `/caregivers` | Diretório |

## Acesso a pacientes

Sistema compartilhado entre médicos: ver ADR [`Backend_Server/docs/adr/001-physician-sees-all-patients.md`](../Backend_Server/docs/adr/001-physician-sees-all-patients.md). O termo LGPD do cadastro do cuidador comunica esse compartilhamento.
