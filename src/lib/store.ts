import crypto from "crypto";

export interface DomainRecord {
  id: string;
  name: string;
  brandName?: string | null;
  logoUrl?: string | null;
  isInternal?: boolean;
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
  role: "SYSTEM" | "USER" | "PAYING_CLIENT" | "AURION" | "OWNER" | "TEAM_INBOX";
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

function createEmptyStore(): MemoryStore {
  return {
    domains: [],
    mailboxes: [],
    apiKeys: [],
    logs: [],
    messages: [],
    ssoTokens: new Map(),
  };
}

export function getStore(): MemoryStore {
  if (!globalForStore.__mailHubStore) {
    globalForStore.__mailHubStore = createEmptyStore();
  }
  return globalForStore.__mailHubStore;
}

export function clearMemoryStore() {
  globalForStore.__mailHubStore = createEmptyStore();
}

export function generateApiKey(systemSlug: string): {
  fullKey: string;
  prefix: string;
  preview: string;
  hash: string;
} {
  const cleanSlug = systemSlug.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "app";
  const randomPart = crypto.randomBytes(18).toString("hex");
  const prefix = `sk_live_${cleanSlug}_`;
  const fullKey = `${prefix}${randomPart}`;
  const preview = `${prefix}${randomPart.slice(0, 4)}...${randomPart.slice(-4)}`;
  const hash = crypto.createHash("sha256").update(fullKey).digest("hex");
  return { fullKey, prefix, preview, hash };
}
