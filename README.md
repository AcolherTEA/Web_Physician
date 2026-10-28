# Acolher TEA — Web Physician

Painel do médico em **Next.js + TypeScript + Tailwind**. Consome `Backend_Server` com `X-Client-Id: web-physician`.

Referência de produto/auth: **Mobile_Caregiver** (ignore `Frontend_APP`).

## Funcionalidades (Fases 0–4)

- Login / cadastro médico (CRM)
- Home **Atenção clínica** (atrasos, crises, cuidador pendente, adesão baixa)
- Pacientes: busca, cadastro, ficha, convite/vínculo
- Histórico do diário e desfecho a desfecho (continuidade)
- Medicações (prescrição) + adesão
- Insights com gráficos (Recharts) + imprimir
- Perfil clínico, notas do médico, anexos (download), auditoria
- Cuidadores: busca e pacientes vinculados

## Subir

```bash
# Backend (branch feat/web-physician)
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
| `/home` | Inbox de atenção |
| `/patients` | Busca / lista |
| `/patients/new` | Cadastro |
| `/patients/[id]/*` | Ficha (histórico, desfechos, meds, insights, clínico, notas, anexos, auditoria) |
| `/caregivers` | Diretório |
