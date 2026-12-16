# AurionMail — Documentação Completa do Projeto (VPS 1)

## 1. Visão Geral

O **AurionMail** é um **Hub Central de E-mails Multi-Domínio 100% self-hosted**, projetado para rodar na **VPS 1** e substituir serviços pagos (Resend, Mailgun, Google Workspace). Ele atende simultaneamente:

- **Webmail moderno** (visual inspirado no Mailflare / Mailmaxxing, 3 colunas + compositor flutuante) para usuários e clientes finais.
- **ADM Central** para gestão de múltiplos domínios (`moovatickets.com.br`, `gestaocomercial360.com.br`, etc.), validação real de DNS (MX, SPF, DKIM, DMARC), criação de caixas de entrada e geração de API Keys isoladas por sistema.
- **Motor Transacional via API REST + Fila BullMQ** para disparos automáticos de sistemas externos (MOOVA Tickets, Gestão Comercial 360, AURION Core) com controle de taxa (rate limit) para proteção de reputação de IP.

---

## 2. Stack & Infraestrutura

| Camada | Tecnologia | Função no Projeto |
|---|---|---|
| **Servidor de E-mail** | `Stalwart Mail Server` (`stalwartlabs/mail-server:latest`) | SMTP (25/465/587), IMAPS (993), JMAP & Admin API (8080), DKIM/SPF/DMARC e anti-spam nativos |
| **Fila & Rate Limit** | `BullMQ` + `Redis 7` (`redis:7-alpine`) | Fila `outgoing-emails` com retentativas exponenciais e limite de 20 e-mails/seg |
| **Banco de Dados** | `PostgreSQL 16` (`postgres:16-alpine`) + `Prisma ORM` | Persistência de `ApiKey`, `Domain`, `Mailbox`, `EmailLog` e `WebhookEndpoint` |
| **Frontend & API** | `Next.js 15` (App Router + Turbopack), `React 19`, `TypeScript`, `Tailwind CSS v4`, `Lucide Icons` | Painel ADM Central, Webmail 3 colunas e API REST v1 na porta `3002` |
| **Webmail Auxiliar** | `SnappyMail` (`djmaze/snappymail:latest`) | Webmail adicional opcional na porta `8888` conectado via IMAP/SMTP ao Stalwart |
| **Envio SMTP (Worker)** | `Nodemailer` + `tsx` | Consome a fila BullMQ e entrega ao Stalwart atualizando o status no banco |

---

## 3. Estrutura do Projeto

```text
@ EmailCore/
├── docker-compose.yml                  # Stalwart + Redis + PostgreSQL + SnappyMail
├── .env / .env.example                 # Variáveis de ambiente (DB, Redis, Stalwart, VPS IP, SSO)
├── package.json                        # Scripts: dev (:3002), build, start, worker, db:generate, db:push
├── prisma/
│   └── schema.prisma                   # Modelos: ApiKey, Domain, Mailbox, EmailLog, WebhookEndpoint
└── src/
    ├── middleware.ts                   # Proteção de rotas (/admin* só SUPER_ADMIN; /inbox autenticado; SSO)
    ├── components/
    │   ├── AurionMailLogo.tsx          # Logo SVG fiel AURION CO. + "MAIL" abaixo
    │   └── AppShell.tsx                # Topbar adaptativa por perfil (ADM vs Cliente) + Light/Dark Mode
    ├── lib/
    │   ├── auth.ts                     # Sessão assinada HMAC-SHA256 em cookie HTTP-only
    │   ├── dns.ts                      # Verificação real de MX, SPF, DKIM e DMARC via dns.promises
    │   ├── prisma.ts                   # Singleton PrismaClient
    │   ├── queue.ts                    # Produtor BullMQ (fila outgoing-emails)
    │   ├── stalwart.ts                 # Integração REST com Stalwart (sync de domínios e mailboxes)
    │   └── store.ts                    # Store em memória com seed inicial para operação imediata/offline
    ├── workers/
    │   └── email.worker.ts             # Worker BullMQ -> Nodemailer -> Stalwart -> atualiza EmailLog
    └── app/
        ├── page.tsx                    # Redireciona para /login, /admin ou /inbox conforme sessão
        ├── login/page.tsx              # Tela de login com acesso rápido para ADM e Cliente
        ├── inbox/page.tsx              # Webmail 3 colunas + Compositor Flutuante (bottom-right)
        ├── admin/
        │   ├── page.tsx                # Dashboard ADM Central (KPIs + status da VPS 1)
        │   ├── domains/page.tsx        # Gestão multi-domínio + verificação DNS em tempo real
        │   ├── mailboxes/page.tsx      # Gestão de caixas pessoais/compartilhadas + gerador SSO
        │   └── logs/page.tsx           # Monitor transacional + preview HTML/JSON + API Keys
        └── api/
            ├── auth/
            │   ├── login/route.ts      # POST login (gera cookie HTTP-only)
            │   ├── logout/route.ts     # POST logout
            │   ├── me/route.ts         # GET usuário atual da sessão
            │   └── sso/route.ts        # GET valida token SSO (60s) e autentica no Webmail
            ├── admin/
            │   ├── domains/route.ts    # GET, POST, DELETE domínios
            │   ├── domains/verify/route.ts # POST consulta DNS real (MX/SPF/DKIM/DMARC)
            │   ├── mailboxes/route.ts  # GET, POST, DELETE caixas de entrada
            │   └── apikeys/route.ts    # GET, POST, DELETE chaves de API por sistema
            └── v1/
                ├── send/route.ts       # POST disparo transacional (Bearer sk_live_...)
                ├── messages/route.ts   # GET lista mensagens / PATCH lido, estrela, pasta
                ├── messages/reply/route.ts # POST resposta rápida
                ├── logs/route.ts       # GET histórico e métricas por sistema/status
                └── sso-token/route.ts  # POST gera link SSO temporário (60s)
```

---

## 4. Perfis de Acesso & Isolamento

O sistema separa completamente o que o **Super Admin** vê do que o **Cliente/Usuário** vê:

| Perfil | Credenciais de Teste | Acesso | O que vê na interface |
|---|---|---|---|
| **ADM Central (`SUPER_ADMIN`)** | `admin@mailhub.local` / `admin123` (ou `felipe@gestaocomercial360.com.br` / `admin123`) | `/admin`, `/admin/domains`, `/admin/mailboxes`, `/admin/logs`, `/inbox` | Menu completo de gestão, link do SnappyMail, seletor de todas as caixas de todos os domínios |
| **Cliente (`USER`)** | `contato@moovatickets.com.br` / `moova123` (ou qualquer caixa cadastrada com `cliente123` / `moova123`, ou via link SSO) | Somente `/inbox` | **Apenas o Webmail** travado na própria caixa de e-mail; sem abas de admin, sem SnappyMail e bloqueado em `/admin*` |

---

## 5. Telas Implementadas (`http://localhost:3002`)

1. **`/login` — Autenticação AurionMail:**
   - Logo SVG **AURION CO. / MAIL**, formulário e-mail/senha e botões de teste rápido para **ADM Central** e **Cliente MOOVA**.
2. **`/admin` — Dashboard ADM Central:**
   - Cards de resumo: Domínios ativos, Mailboxes, API Keys, Taxa de Entrega / Fila BullMQ.
   - Painel de serviços da VPS 1 com links diretos para Stalwart (`:8080`) e SnappyMail (`:8888`).
3. **`/inbox` — Webmail em 3 Colunas:**
   - **Topbar:** Logo AurionMail, busca global com atalho `/` (`⌘K`), seletor de caixa (ADM) ou badge fixo da caixa (Cliente), toggle Light/Dark Mode e Logout.
   - **Coluna 1 (Sidebar 220px):** Botão `+ Escrever`, pastas (`Entrada`, `Com Estrela`, `Adiados`, `Enviados`, `Rascunhos`, `Arquivados`, `Spam`, `Lixeira`), etiquetas personalizáveis e barra de armazenamento.
   - **Coluna 2 (Lista 360px):** Seleção em massa, filtro de não lidos, estrela, bolinha azul de não lido e prévia.
   - **Coluna 3 (Leitura):** Ações (Responder, Encaminhar, Spam, Excluir, Não lido), avatar com iniciais, corpo HTML e anexos.
   - **Compositor Flutuante (Bottom-Right):** Minimizar/fechar, campos `De`, `Para`, `Cc`, `Assunto`, barra de formatação e envio direto via `/api/v1/send`.
4. **`/admin/domains` — Domínios & DNS:**
   - Cards expandíveis por domínio com badges `Ativo`, `Roteamento OK`, `Envio Habilitado`.
   - Checklist de 4 registros (**MX**, **SPF**, **DKIM**, **DMARC**) com botão de copiar valor e botão **"Verificar DNS Agora"** (consulta real via `dns.promises`).
5. **`/admin/mailboxes` — Caixas de Entrada:**
   - Tabela com Avatar, Nome, E-mail, Tipo (`Pessoal` / `Compartilhada`), Função (`Owner`, `Team Inbox`, `System`), Status `Ativo` e botão **SSO** (gera e copia link autenticado de 60s).
6. **`/admin/logs` — Disparos Automáticos & API Keys:**
   - KPIs no topo (*Enviados Hoje*, *Taxa de Entrega*, *Na Fila BullMQ*, *Falhas/Bounces*).
   - Gestão de chaves por sistema (`sk_live_moova_...`, `sk_live_g360_...`) com limite por minuto.
   - Tabela filtrável por sistema e status + modal de **Preview HTML** e **Payload JSON** + botão **"Simular Disparo API"**.

---

## 6. Exemplo de Integração via API REST (MOOVA / Gestão 360)

### Enviar e-mail transacional
```bash
curl -X POST http://localhost:3002/api/v1/send \
  -H "Authorization: Bearer sk_live_moova_9f4a...82c1" \
  -H "Content-Type: application/json" \
  -d '{
    "from": "noreply@moovatickets.com.br",
    "to": "cliente@gmail.com",
    "subject": "Seu ingresso chegou!",
    "html": "<h1>Pedido Confirmado</h1><p>Seu QR Code está disponível.</p>",
    "tags": { "type": "ticket" }
  }'
```

### Gerar link SSO temporário (60s) para abrir o Webmail sem senha
```bash
curl -X POST http://localhost:3002/api/v1/sso-token \
  -H "Content-Type: application/json" \
  -d '{ "mailbox": "contato@moovatickets.com.br" }'
```

---

## 7. Como Rodar Localmente e na VPS 1

### Desenvolvimento Local (já rodando)
```bash
npm install
npx prisma generate
npm run dev          # http://localhost:3002 (Turbopack)
```

### Subir Infraestrutura Completa (Docker Desktop ou VPS 1)
```bash
# 1. Subir Stalwart, Redis, PostgreSQL e SnappyMail
docker compose up -d

# 2. Aplicar tabelas no PostgreSQL
npm run db:push

# 3. Iniciar o Worker BullMQ (envio SMTP assíncrono)
npm run worker

# 4. Build e start de produção do painel
npm run build
npm run start
```

### Portas utilizadas na VPS 1
- `25` (SMTP), `465` (SMTPS), `587` (Submission STARTTLS), `993` (IMAPS) — **Stalwart**
- `8080` — **Stalwart Admin / JMAP**
- `3002` — **AurionMail (Next.js Webmail + ADM Central + API REST)**
- `8888` — **SnappyMail** (opcional)
- `5432` — **PostgreSQL** (manter fechado no firewall externo)
- `6379` — **Redis** (manter fechado no firewall externo)

---

## 8. Próximos Passos Recomendados para Produção

1. **Conectar persistência 100% no Prisma:** trocar as leituras/escritas do fallback em memória (`src/lib/store.ts`) diretamente para `prisma.*` assim que o PostgreSQL estiver ativo na VPS 1.
2. **Leitura real via JMAP do Stalwart:** conectar `/api/v1/messages` ao endpoint JMAP do Stalwart (`:8080/jmap`) para exibir e-mails recebidos em tempo real.
3. **Senhas com hash (`bcrypt`/`argon2`)** no banco para usuários e administradores, substituindo as senhas de demonstração.
4. **Reverse Proxy + HTTPS (Caddy ou Nginx):** apontar `mail.seudominio.com.br` para `localhost:3002` com SSL automático.
