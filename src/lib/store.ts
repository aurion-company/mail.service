import crypto from "crypto";

export interface DomainRecord {
  id: string;
  name: string;
  brandName?: string | null;
  logoUrl?: string | null;
  status: "ACTIVE" | "PENDING" | "ERROR";
  routingEnabled: boolean;
  sendingEnabled: boolean;
  mxVerified: boolean;
  spfVerified: boolean;
  dkimVerified: boolean;
  dmarcVerified: boolean;
  dkimSelector: string;
  dkimPublicKey: string;
  lastCheckedAt: string;
}

export interface MailboxRecord {
  id: string;
  email: string;
  displayName: string;
  type: "PERSONAL" | "SHARED";
  role: "OWNER" | "TEAM_INBOX" | "SYSTEM";
  status: "ACTIVE" | "SUSPENDED";
  quotaMb: number;
  usedMb: number;
  domainName: string;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  systemSlug: string;
  keyPrefix: string;
  rawKeyPreview: string;
  rateLimitPerMin: number;
  active: boolean;
  sentToday: number;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface EmailLogRecord {
  id: string;
  messageId: string;
  apiKeyId: string | null;
  systemName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  status: "QUEUED" | "SENT" | "DELIVERED" | "BOUNCED" | "FAILED";
  attempts: number;
  errorMsg: string | null;
  tags: Record<string, string>;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface InboxMessage {
  id: string;
  mailbox: string;
  folder: "inbox" | "starred" | "snoozed" | "sent" | "drafts" | "archived" | "spam" | "trash";
  labels: string[];
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  preview: string;
  htmlBody: string;
  unread: boolean;
  starred: boolean;
  hasAttachments: boolean;
  attachments?: { name: string; size: string; type: string }[];
  receivedAt: string;
  timeLabel: string;
}

interface MemoryStore {
  domains: DomainRecord[];
  mailboxes: MailboxRecord[];
  apiKeys: ApiKeyRecord[];
  logs: EmailLogRecord[];
  messages: InboxMessage[];
  ssoTokens: Map<string, { mailbox: string; expiresAt: number }>;
}

const globalForStore = globalThis as unknown as { __mailHubStore?: MemoryStore };

function createInitialStore(): MemoryStore {
  return {
    domains: [
      {
        id: "dom_moova",
        name: "moovatickets.com.br",
        status: "ACTIVE",
        routingEnabled: true,
        sendingEnabled: true,
        mxVerified: true,
        spfVerified: true,
        dkimVerified: true,
        dmarcVerified: true,
        dkimSelector: "mailhub",
        dkimPublicKey: "v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAvMoovaTickets2026MailHubKeyIDAQAB",
        lastCheckedAt: new Date().toISOString(),
      },
      {
        id: "dom_g360",
        name: "gestaocomercial360.com.br",
        status: "ACTIVE",
        routingEnabled: true,
        sendingEnabled: true,
        mxVerified: true,
        spfVerified: true,
        dkimVerified: true,
        dmarcVerified: false,
        dkimSelector: "mailhub",
        dkimPublicKey: "v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAg360Comercial2026MailHubKeyIDAQAB",
        lastCheckedAt: new Date().toISOString(),
      },
    ],
    mailboxes: [
      {
        id: "mbx_1",
        email: "contato@moovatickets.com.br",
        displayName: "MOOVA Contato",
        type: "SHARED",
        role: "TEAM_INBOX",
        status: "ACTIVE",
        quotaMb: 10240,
        usedMb: 1420,
        domainName: "moovatickets.com.br",
        createdAt: "2026-11-10T10:00:00Z",
      },
      {
        id: "mbx_2",
        email: "suporte@moovatickets.com.br",
        displayName: "Suporte MOOVA",
        type: "SHARED",
        role: "TEAM_INBOX",
        status: "ACTIVE",
        quotaMb: 10240,
        usedMb: 890,
        domainName: "moovatickets.com.br",
        createdAt: "2026-11-12T14:30:00Z",
      },
      {
        id: "mbx_3",
        email: "noreply@moovatickets.com.br",
        displayName: "MOOVA Transacional",
        type: "SHARED",
        role: "SYSTEM",
        status: "ACTIVE",
        quotaMb: 2048,
        usedMb: 120,
        domainName: "moovatickets.com.br",
        createdAt: "2026-11-12T15:00:00Z",
      },
      {
        id: "mbx_4",
        email: "admin@gestaocomercial360.com.br",
        displayName: "Admin Gestão 360",
        type: "PERSONAL",
        role: "OWNER",
        status: "ACTIVE",
        quotaMb: 20480,
        usedMb: 120,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:00:00Z",
      },
      {
        id: "mbx_5",
        email: "postmaster@gestaocomercial360.com.br",
        displayName: "Postmaster G360",
        type: "SHARED",
        role: "SYSTEM",
        status: "ACTIVE",
        quotaMb: 5120,
        usedMb: 45,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:05:00Z",
      },
      {
        id: "mbx_6",
        email: "abuse@gestaocomercial360.com.br",
        displayName: "Abuse G360",
        type: "SHARED",
        role: "SYSTEM",
        status: "ACTIVE",
        quotaMb: 2048,
        usedMb: 10,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:06:00Z",
      },
      {
        id: "mbx_7",
        email: "relay@gestaocomercial360.com.br",
        displayName: "SMTP Relay (BullMQ)",
        type: "SHARED",
        role: "SYSTEM",
        status: "ACTIVE",
        quotaMb: 2048,
        usedMb: 0,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:07:00Z",
      },
      {
        id: "mbx_8",
        email: "noreply@gestaocomercial360.com.br",
        displayName: "No-Reply G360",
        type: "SHARED",
        role: "SYSTEM",
        status: "ACTIVE",
        quotaMb: 2048,
        usedMb: 18,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:08:00Z",
      },
      {
        id: "mbx_9",
        email: "security@gestaocomercial360.com.br",
        displayName: "Security G360",
        type: "SHARED",
        role: "SYSTEM",
        status: "ACTIVE",
        quotaMb: 5120,
        usedMb: 32,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:09:00Z",
      },
      {
        id: "mbx_10",
        email: "fellipe@gestaocomercial360.com.br",
        displayName: "Fellipe Matheus",
        type: "PERSONAL",
        role: "OWNER",
        status: "ACTIVE",
        quotaMb: 20480,
        usedMb: 3450,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-01T09:10:00Z",
      },
      {
        id: "mbx_11",
        email: "financeiro@gestaocomercial360.com.br",
        displayName: "Financeiro G360",
        type: "SHARED",
        role: "TEAM_INBOX",
        status: "ACTIVE",
        quotaMb: 5120,
        usedMb: 640,
        domainName: "gestaocomercial360.com.br",
        createdAt: "2026-11-05T11:20:00Z",
      },
    ],
    apiKeys: [
      {
        id: "key_moova",
        name: "MOOVA Tickets Prod",
        systemSlug: "moova",
        keyPrefix: "sk_live_moova_",
        rawKeyPreview: "sk_live_moova_9f4a...82c1",
        rateLimitPerMin: 300,
        active: true,
        sentToday: 1284,
        lastUsedAt: new Date(Date.now() - 120000).toISOString(),
        createdAt: "2026-11-15T10:00:00Z",
      },
      {
        id: "key_g360",
        name: "Gestão Comercial 360",
        systemSlug: "g360",
        keyPrefix: "sk_live_g360_",
        rawKeyPreview: "sk_live_g360_3b7e...19a4",
        rateLimitPerMin: 120,
        active: true,
        sentToday: 412,
        lastUsedAt: new Date(Date.now() - 600000).toISOString(),
        createdAt: "2026-11-18T16:45:00Z",
      },
      {
        id: "key_aurion",
        name: "AURION Core Auth",
        systemSlug: "aurion",
        keyPrefix: "sk_live_aurion_",
        rawKeyPreview: "sk_live_aurion_7c1d...55e0",
        rateLimitPerMin: 60,
        active: true,
        sentToday: 89,
        lastUsedAt: new Date(Date.now() - 1800000).toISOString(),
        createdAt: "2026-12-01T08:15:00Z",
      },
    ],
    logs: [
      {
        id: "log_101",
        messageId: "<msg-101@moovatickets.com.br>",
        apiKeyId: "key_moova",
        systemName: "MOOVA Tickets Prod",
        fromEmail: "noreply@moovatickets.com.br",
        toEmail: "lucas.mendes@gmail.com",
        subject: "Seus ingressos para Réveillon Solar 2027 chegaram!",
        htmlBody: `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#1d4ed8;margin:0 0 12px;">Pedido #MV-88412 Confirmado</h2><p style="color:#334155;line-height:1.6;">Olá <strong>Lucas</strong>, seus 2 ingressos VIP para o <strong>Réveillon Solar 2027</strong> estão disponíveis no aplicativo MOOVA.</p><a href="#" style="display:inline-block;margin-top:16px;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Visualizar QR Code</a></div>`,
        textBody: "Olá Lucas, seus 2 ingressos VIP para o Réveillon Solar 2027 estão disponíveis.",
        status: "DELIVERED",
        attempts: 1,
        errorMsg: null,
        tags: { type: "ticket_delivery", event: "reveillon-solar" },
        metadata: { orderId: "MV-88412", qty: 2 },
        createdAt: new Date(Date.now() - 180000).toISOString(),
      },
      {
        id: "log_102",
        messageId: "<msg-102@gestaocomercial360.com.br>",
        apiKeyId: "key_g360",
        systemName: "Gestão Comercial 360",
        fromEmail: "financeiro@gestaocomercial360.com.br",
        toEmail: "compras@distribuidoranorte.com.br",
        subject: "Fatura #2026-1290 — Vencimento em 20/12/2026",
        htmlBody: `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;margin:0 0 12px;">Fatura Disponível</h2><p style="color:#334155;">A fatura mensal da sua assinatura Gestão 360 no valor de <strong>R$ 490,00</strong> vence em 20/12/2026.</p></div>`,
        textBody: "A fatura mensal no valor de R$ 490,00 vence em 20/12/2026.",
        status: "SENT",
        attempts: 1,
        errorMsg: null,
        tags: { type: "invoice" },
        metadata: { invoiceId: "2026-1290", amount: 490 },
        createdAt: new Date(Date.now() - 420000).toISOString(),
      },
      {
        id: "log_103",
        messageId: "<msg-103@moovatickets.com.br>",
        apiKeyId: "key_moova",
        systemName: "MOOVA Tickets Prod",
        fromEmail: "noreply@moovatickets.com.br",
        toEmail: "usuario.inexistente@dominio-invalido.xyz",
        subject: "Código de verificação MOOVA: 482910",
        htmlBody: `<div style="font-family:Inter,sans-serif;padding:20px;"><h3>Seu código de acesso</h3><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#2563eb;">482910</p></div>`,
        textBody: "Seu código de verificação MOOVA é 482910.",
        status: "BOUNCED",
        attempts: 3,
        errorMsg: "550 5.1.1 The email account that you tried to reach does not exist.",
        tags: { type: "otp" },
        metadata: { userId: "usr_991" },
        createdAt: new Date(Date.now() - 1500000).toISOString(),
      },
      {
        id: "log_104",
        messageId: "<msg-104@moovatickets.com.br>",
        apiKeyId: "key_moova",
        systemName: "MOOVA Tickets Prod",
        fromEmail: "suporte@moovatickets.com.br",
        toEmail: "produtor@arenafest.com.br",
        subject: "Relatório de Fechamento de Bilheteria — Lote 2",
        htmlBody: `<div style="font-family:Inter,sans-serif;padding:20px;"><h3>Fechamento Lote 2</h3><p>Total vendido: <strong>1.450 ingressos</strong>. Repasse agendado para D+2.</p></div>`,
        textBody: "Fechamento Lote 2: 1.450 ingressos vendidos.",
        status: "QUEUED",
        attempts: 0,
        errorMsg: null,
        tags: { type: "producer_report" },
        metadata: { eventId: "evt_44" },
        createdAt: new Date(Date.now() - 30000).toISOString(),
      },
    ],
    messages: [
      {
        id: "msg_1",
        mailbox: "contato@moovatickets.com.br",
        folder: "inbox",
        labels: ["Produtores", "Prioridade"],
        fromName: "Marina Costa — Arena Fest",
        fromEmail: "marina@arenafest.com.br",
        toEmail: "contato@moovatickets.com.br",
        subject: "Integração de taxa personalizada para Festival de Verão",
        preview: "Olá time MOOVA, gostaríamos de alinhar a estrutura de taxas e virada de lote para sexta-feira...",
        htmlBody: `<p>Olá time MOOVA,</p><p>Gostaríamos de alinhar a estrutura de taxas e a virada do <strong>Lote 2</strong> para sexta-feira às 18h.</p><p>Também precisamos habilitar o envio automático de ingressos via e-mail transacional com o nosso banner personalizado. Segue em anexo o manual da marca.</p><p>Abs,<br/><strong>Marina Costa</strong><br/>Diretora de Produção — Arena Fest</p>`,
        unread: true,
        starred: true,
        hasAttachments: true,
        attachments: [
          { name: "Manual-Marca-Festival-2027.pdf", size: "2.4 MB", type: "application/pdf" },
          { name: "Tabela-Lotes.xlsx", size: "148 KB", type: "application/vnd.ms-excel" },
        ],
        receivedAt: new Date(Date.now() - 900000).toISOString(),
        timeLabel: "18:36",
      },
      {
        id: "msg_2",
        mailbox: "contato@moovatickets.com.br",
        folder: "inbox",
        labels: ["Financeiro"],
        fromName: "Asaas Notificações",
        fromEmail: "notificacoes@asaas.com.br",
        toEmail: "contato@moovatickets.com.br",
        subject: "Liquidação de recebíveis confirmada — R$ 48.920,00",
        preview: "Informamos que o repasse referente às vendas do dia 14/12 foi liquidado na conta principal...",
        htmlBody: `<p>Olá,</p><p>Informamos que o repasse referente às vendas de bilheteria do dia 14/12 no valor de <strong>R$ 48.920,00</strong> foi liquidado com sucesso na conta bancária cadastrada.</p><p>Protocolo: <code>ASAAS-2026-99182</code></p>`,
        unread: true,
        starred: false,
        hasAttachments: false,
        receivedAt: new Date(Date.now() - 3600000).toISOString(),
        timeLabel: "17:50",
      },
      {
        id: "msg_3",
        mailbox: "contato@moovatickets.com.br",
        folder: "inbox",
        labels: ["Suporte"],
        fromName: "Rafael Oliveira",
        fromEmail: "rafael.oliveira@icloud.com",
        toEmail: "contato@moovatickets.com.br",
        subject: "Re: Transferência de titularidade do ingresso #MV-88104",
        preview: "Perfeito, muito obrigado pela agilidade! Já apareceu o novo QR Code no app da minha esposa.",
        htmlBody: `<p>Perfeito, muito obrigado pela agilidade!</p><p>Já apareceu o novo QR Code no app da minha esposa. Atendimento nota 10.</p><p>Abraço,<br/>Rafael</p>`,
        unread: false,
        starred: false,
        hasAttachments: false,
        receivedAt: new Date(Date.now() - 10800000).toISOString(),
        timeLabel: "15:22",
      },
      {
        id: "msg_4",
        mailbox: "contato@moovatickets.com.br",
        folder: "sent",
        labels: ["Produtores"],
        fromName: "MOOVA Contato",
        fromEmail: "contato@moovatickets.com.br",
        toEmail: "marina@arenafest.com.br",
        subject: "Proposta Comercial — MOOVA Tickets 2027",
        preview: "Oi Marina, segue nossa proposta atualizada com repasse D+2 e painel de analytics em tempo real...",
        htmlBody: `<p>Oi Marina,</p><p>Segue nossa proposta atualizada com repasse D+2, checkout transparente e painel de analytics em tempo real.</p><p>Qualquer dúvida estou à disposição!</p>`,
        unread: false,
        starred: true,
        hasAttachments: false,
        receivedAt: new Date(Date.now() - 86400000).toISOString(),
        timeLabel: "Ontem",
      },
      {
        id: "msg_5",
        mailbox: "felipe@gestaocomercial360.com.br",
        folder: "inbox",
        labels: ["Prioridade"],
        fromName: "Cloudflare DNS",
        fromEmail: "no-reply@cloudflare.com",
        toEmail: "felipe@gestaocomercial360.com.br",
        subject: "Zona gestaocomercial360.com.br propagada com sucesso",
        preview: "Os registros MX, SPF e DKIM da zona gestaocomercial360.com.br estão ativos na rede global...",
        htmlBody: `<p>Olá Felipe,</p><p>Os registros <strong>MX</strong>, <strong>SPF</strong> e <strong>DKIM</strong> da zona <code>gestaocomercial360.com.br</code> foram propagados com sucesso.</p>`,
        unread: true,
        starred: false,
        hasAttachments: false,
        receivedAt: new Date(Date.now() - 5400000).toISOString(),
        timeLabel: "17:15",
      },
    ],
    ssoTokens: new Map(),
  };
}

export function getStore(): MemoryStore {
  if (!globalForStore.__mailHubStore) {
    globalForStore.__mailHubStore = createInitialStore();
  }
  return globalForStore.__mailHubStore;
}

export function generateApiKey(systemSlug: string): { fullKey: string; prefix: string; preview: string; hash: string } {
  const cleanSlug = systemSlug.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "app";
  const randomPart = crypto.randomBytes(18).toString("hex");
  const prefix = `sk_live_${cleanSlug}_`;
  const fullKey = `${prefix}${randomPart}`;
  const preview = `${prefix}${randomPart.slice(0, 4)}...${randomPart.slice(-4)}`;
  const hash = crypto.createHash("sha256").update(fullKey).digest("hex");
  return { fullKey, prefix, preview, hash };
}
