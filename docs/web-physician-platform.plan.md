---
name: Web Physician Platform
overview: Planejar o painel do médico em Web_Physician (Next.js), cobrindo os 11 requisitos e gaps de produto/API, com MVP operacional primeiro e gráficos/frequência na sequência.
todos:
  - id: phase0-foundation
    content: "Fase 0: auth web-physician, shell, cliente API JWT em Web_Physician"
    status: in_progress
  - id: phase1-backend-search
    content: "Fase 1 API: busca pacientes, diretório cuidadores, reenvio/vínculo de convites"
    status: pending
  - id: phase1-ui-ops
    content: "Fase 1 UI: pacientes, cuidadores, criar/vincular, ficha, histórico, perfil clínico"
    status: pending
  - id: phase2-meds
    content: "Fase 2: prescrição + adesão (prescrito × administrado)"
    status: pending
  - id: phase3-insights
    content: "Fase 3: desfecho a desfecho, frequência, gráficos, home de atenção"
    status: pending
  - id: phase4-refine
    content: "Fase 4: anexos, auditoria, export, notas médicas, escopo de caselo"
    status: pending
isProject: false
---

# Painel Web do Médico — planejamento

## Contexto atual

- **[Web_Physician](Web_Physician/)** — Next.js 16 + Tailwind: só health check; sem auth, rotas ou domínio clínico.
- **Backend** — sem `PhysicianController`; o médico (`AccountType.PHYSICIAN`, client `web-physician`) usa as mesmas rotas `/api/v1/*`, com acesso amplo a pacientes via `PatientService.assertCanAccess`.
- Já existe no backend (UI faltando): registro/login com CRM, `POST/GET/PUT /patients` (create exige `caregiverEmail`), convite/listagem de invites, diário (`history`, `calendar`, `continuity`), medicações (`prescribedBy`), perfil clínico no paciente, `week-summary`.
- **Gaps de API** para a sua lista: busca/filtro de pacientes; **diretório de cuidadores** (email/CPF/código); vincular/reconvidar sem recriar paciente; visão “pacientes deste cuidador”; agregados de frequência/aderência prontos para gráfico.

**Decisão de base:** construir em **Web_Physician** (não evoluir o `Frontend_APP` Vite, que é demo do cuidador).

---

## O que a sua lista já cobre bem

Operação de caselo (1–5), leitura clínica do diário (6–8), prescrição e perfil (9–10), observabilidade (11). Isso é o núcleo certo.

---

## O que a interface do médico ainda precisa (recomendado)

Prioridade alta (além dos 11):

1. **Auth e sessão** — login/registro médico (`X-Client-Id: web-physician`), refresh, logout, estado de conta inativa.
2. **Home de atenção (inbox clínico)** — não uma lista fria: pacientes com diário atrasado, crises recentes, adesão baixa a medicação, convites pendentes. O médico abre o dia pelo risco, não pelo alfabeto.
3. **Ficha do paciente unificada** — demografia + cuidadores + status (`PENDING_CAREGIVER` / `COMPLETE`) + atalhos (histórico, desfechos, meds, clínico, gráficos) numa única shell.
4. **Crises e intercorrências em evidência** — timeline/filtro dedicado (o cuidador já registra; o médico precisa achar rápido).
5. **Adesão a medicação** — prescrito × administrado / pulado / atrasado (prescrever sem ver adesão é incompleto).
6. **Convites: reenvio, status e vínculo a cuidador existente** — hoje o convite nasce sobretudo no create; falta fluxo explícito “vincular / reenviar / cancelar”.
7. **Anexos e auditoria (leitura)** — anexos do cuidador + `GET .../audit` para rastreio em consulta/LGPD.

Prioridade média (fase 2+):

8. **Notas do médico / plano terapêutico** (se ainda não houver entidade) — observação clínica persistente além do diário do cuidador.
9. **Exportar / imprimir resumo** para consulta (PDF ou print-friendly).
10. **Escopo de caselo** — hoje o médico vê *todos* os pacientes; a médio prazo, vínculo médico↔paciente (ou clínica) evita ruído multi-profissional.
11. **Configuração do que acompanhar** (`outcome-monitors`) pelo médico, alinhado ao tracking do cuidador.

Fora de escopo inicial (evitar inflar o MVP): multi-clínica, teleconsulta, chat, billing.

---

## Arquitetura de informação (IA)

```mermaid
flowchart LR
  auth[Auth login CRM]
  home[Home atencao]
  patients[Pacientes busca]
  caregivers[Cuidadores busca]
  patientShell[Ficha paciente]
  history[Historico]
  byOutcome[Por desfecho]
  frequency[Frequencia]
  charts[Graficos]
  meds[Medicacoes]
  clinical[Perfil clinico]
  invites[Convites vinculos]

  auth --> home
  home --> patients
  home --> caregivers
  patients --> patientShell
  caregivers --> patientShell
  patientShell --> history
  patientShell --> byOutcome
  patientShell --> frequency
  patientShell --> charts
  patientShell --> meds
  patientShell --> clinical
  patientShell --> invites
  patients --> invites
```

Rotas sugeridas (App Router):

| Rota | Função |
|------|--------|
| `/login`, `/register` | Auth médico |
| `/` | Home de atenção |
| `/patients` | Busca nome/código + criar |
| `/patients/[id]` | Ficha (tabs) |
| `/patients/[id]/history` | Histórico legível |
| `/patients/[id]/outcomes/[code]` | Desfecho a desfecho |
| `/patients/[id]/medications` | Prescrição + adesão |
| `/patients/[id]/clinical` | Perfil clínico |
| `/patients/[id]/insights` | Frequência + gráficos |
| `/caregivers` | Busca email/CPF/código |
| `/caregivers/[id]` | Pacientes do cuidador + convites |

---

## Backend — trabalho necessário

| Necessidade | Ação |
|-------------|------|
| Busca pacientes | `GET /patients?q=` (nome/código) e/ou filtros |
| Diretório cuidadores | `GET /caregivers?q=` (email/CPF/código) + detalhe com pacientes vinculados |
| Vincular / reenviar convite | `POST /patients/{id}/caregiver-invites` (email ou caregiverId); opcional cancel/resend |
| Frequência / adesão | Estender `week-summary` ou `GET .../insights` (taxas por desfecho, meds taken/skipped, crises) |
| Auth client | UI com `web-physician` + termos do papel PHYSICIAN |

Reutilizar: diary history/calendar/continuity, medications CRUD, clinical no PUT paciente, invites list/accept (accept continua no mobile do cuidador).

---

## Frontend — fundação em Web_Physician

1. Cliente API (`src/lib/api`) com JWT, `X-Client-Id`, refresh.
2. Shell: nav lateral (desktop), busca global, tema alinhado à marca petróleo (não o zinc/emerald do scaffold).
3. Design system mínimo: tabelas/listas densas (ferramenta clínica), formulários, badges de status, empty/loading/error.
4. Gráficos: Recharts ou similar sobre `insights` / continuity / week-summary.

---

## Fases de entrega

### Fase 0 — Fundação
Auth médico, layout, cliente API, lista de pacientes (mesmo sem busca avançada).

### Fase 1 — MVP operacional (itens 1–5, 6 parcial, 10)
Busca pacientes; criar paciente; convite/vínculo cuidador; busca cuidadores + pacientes do cuidador; ficha; histórico legível; edição de perfil clínico. **Backend de cuidadores/convites nesta fase.**

### Fase 2 — Prescrição e adesão (item 9 + recomendação 5)
CRUD medicações; horários/intervalo/dose/obs; visão prescrito × administrado.

### Fase 3 — Observabilidade (itens 7–8, 11)
Histórico por desfecho; frequência; gráficos na ficha; home de atenção (atrasos/crises).

### Fase 4 — Refino clínico
Anexos, auditoria, export/print, notas do médico (se modeladas), escopo de caselo.

---

## Critérios de sucesso do MVP (Fase 1)

- Médico autentica e vê caselo.
- Localiza paciente por nome/código e cuidador por email/CPF/código.
- Cadastra paciente e envia convite ou vincula cuidador existente.
- Abre ficha, lê histórico de forma clara e edita perfil clínico.
- Convite pendente e `PENDING_CAREGIVER` visíveis na UI.
