"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  Globe,
  Plus,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Trash2,
  CloudUpload,
  KeyRound,
  Image as ImageIcon,
  Upload,
  ShieldCheck,
  Lock,
} from "lucide-react";

interface DomainItem {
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

export default function DomainsPage() {
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [vpsIp, setVpsIp] = useState("185.209.176.42");
  const [mailHost, setMailHost] = useState("mail.gestaocomercial360.com.br");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [syncingCfId, setSyncingCfId] = useState<string | null>(null);
  const [cfToken, setCfToken] = useState<string>("");
  const [cfConfigured, setCfConfigured] = useState<boolean>(false);
  const [cfPreview, setCfPreview] = useState<string | null>(null);
  const [savingCfToken, setSavingCfToken] = useState<boolean>(false);
  const [cfModalOpen, setCfModalOpen] = useState(false);
  const [cfFeedback, setCfFeedback] = useState<{
    type: "success" | "error";
    message: string;
    details?: string[];
  } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [newDomainName, setNewDomainName] = useState("");
  const [newBrandName, setNewBrandName] = useState("");
  const [newLogoUrl, setNewLogoUrl] = useState("");
  const [brandModalDomain, setBrandModalDomain] = useState<DomainItem | null>(null);
  const [editBrandName, setEditBrandName] = useState("");
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [savingBrand, setSavingBrand] = useState(false);
  const [togglingPrivacyId, setTogglingPrivacyId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleToggleInternal = async (dom: DomainItem) => {
    const next = !dom.isInternal;
    setTogglingPrivacyId(dom.id);
    try {
      const res = await fetch("/api/admin/domains", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: dom.id, isInternal: next }),
      });
      if (res.ok) {
        const data = await res.json();
        setDomains((prev) => prev.map((d) => (d.id === dom.id ? data.domain : d)));
      }
    } finally {
      setTogglingPrivacyId(null);
    }
  };

  const handleFileToDataUrl = (
    file: File | undefined,
    setter: (val: string) => void
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setter(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandModalDomain) return;
    setSavingBrand(true);
    try {
      const res = await fetch("/api/admin/domains", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: brandModalDomain.id,
          brandName: editBrandName.trim() || null,
          logoUrl: editLogoUrl.trim() || null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDomains((prev) =>
          prev.map((d) => (d.id === brandModalDomain.id ? data.domain : d))
        );
        setBrandModalDomain(null);
      }
    } finally {
      setSavingBrand(false);
    }
  };

  const loadDomains = async () => {
    const res = await fetch("/api/admin/domains");
    const data = await res.json();
    setDomains(data.domains || []);
    if (data.vpsPublicIp) setVpsIp(data.vpsPublicIp);
    if (data.mailHostname) setMailHost(data.mailHostname);
    if (data.domains?.length && Object.keys(expanded).length === 0) {
      setExpanded({ [data.domains[0].id]: true });
    }
  };

  useEffect(() => {
    fetch("/api/admin/settings/cloudflare")
      .then((r) => r.json())
      .then((data) => {
        setCfConfigured(Boolean(data.configured));
        setCfPreview(data.preview || null);
      })
      .catch(() => {});
    loadDomains();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveCfToken = async () => {
    if (!cfToken.trim()) return;
    setSavingCfToken(true);
    try {
      const res = await fetch("/api/admin/settings/cloudflare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiToken: cfToken.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.saved) {
        setCfConfigured(true);
        setCfPreview(data.preview || null);
        setCfToken("");
        setCfModalOpen(false);
        setCfFeedback({
          type: "success",
          message: "Token Cloudflare salvo automaticamente no .env e ativo em tempo real!",
        });
      }
    } finally {
      setSavingCfToken(false);
    }
  };

  const handleSyncCloudflare = async (domainId: string, domainName: string) => {
    setSyncingCfId(domainId);
    setCfFeedback(null);
    try {
      const res = await fetch("/api/admin/domains/cloudflare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domainId, apiToken: cfToken || undefined }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.domain) {
          setDomains((prev) => prev.map((d) => (d.id === domainId ? data.domain : d)));
        }
        setCfFeedback({
          type: "success",
          message: `DNS de ${domainName} publicado no Cloudflare com sucesso!`,
          details: (data.records || []).map(
            (r: { type: string; name: string; action: string }) =>
              `${r.type} ${r.name} → ${r.action === "created" ? "Criado" : "Atualizado"}`
          ),
        });
      } else {
        setCfFeedback({
          type: "error",
          message: data.error || "Falha ao enviar registros para o Cloudflare.",
        });
        if ((data.error || "").includes("CLOUDFLARE_API_TOKEN")) {
          setCfModalOpen(true);
        }
      }
    } finally {
      setSyncingCfId(null);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomainName.trim()) return;
    const res = await fetch("/api/admin/domains", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newDomainName.trim(),
        brandName: newBrandName.trim() || null,
        logoUrl: newLogoUrl.trim() || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setDomains((prev) => [data.domain, ...prev]);
      setExpanded((prev) => ({ ...prev, [data.domain.id]: true }));
      setNewDomainName("");
      setNewBrandName("");
      setNewLogoUrl("");
      setModalOpen(false);
    }
  };

  const handleVerifyDns = async (domainId: string) => {
    setVerifyingId(domainId);
    try {
      const res = await fetch("/api/admin/domains/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domainId }),
      });
      if (res.ok) {
        const data = await res.json();
        setDomains((prev) => prev.map((d) => (d.id === domainId ? data.domain : d)));
      }
    } finally {
      setVerifyingId(null);
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<DomainItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = (id: string) => {
    const found = domains.find((d) => d.id === id) || null;
    setDeleteTarget(found);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/admin/domains?id=${deleteTarget.id}`, { method: "DELETE" });
      setDomains((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <AppShell>
      <div className="max-w-5xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              Domínios
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Gerencie domínios multi-tenant e valide registros MX, SPF, DKIM e DMARC no Stalwart.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setCfModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {cfConfigured ? `Cloudflare Conectado${cfPreview ? ` (${cfPreview})` : ""}` : "Token Cloudflare"}
            </button>
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo Domínio
            </button>
          </div>
        </div>

        {cfFeedback && (
          <div
            className={`p-4 rounded-xl text-xs font-medium space-y-1.5 border ${
              cfFeedback.type === "success"
                ? "bg-[#DCFCE7] text-[#15803D] border-emerald-200"
                : "bg-[#FEE2E2] text-[#B91C1C] border-red-200"
            }`}
          >
            <p className="font-bold">{cfFeedback.message}</p>
            {cfFeedback.details && cfFeedback.details.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {cfFeedback.details.map((d) => (
                  <span
                    key={d}
                    className="px-2 py-0.5 rounded bg-white/70 text-[11px] font-mono"
                  >
                    {d}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-4">
          {domains.map((dom) => {
            const isOpen = !!expanded[dom.id];
            const dnsRows = [
              {
                key: "mx",
                label: "MX record",
                desc: "Roteia e-mails recebidos para o Stalwart Mail Server",
                host: "@",
                value: `10 ${mailHost}`,
                verified: dom.mxVerified,
              },
              {
                key: "spf",
                label: "SPF record",
                desc: "Autoriza o IP da VPS 1 a enviar e-mails",
                host: "@",
                value: `v=spf1 ip4:${vpsIp} -all`,
                verified: dom.spfVerified,
              },
              {
                key: "dkim",
                label: "DKIM record",
                desc: "Assinatura criptográfica gerada via API do Stalwart",
                host: `${dom.dkimSelector}._domainkey`,
                value: dom.dkimPublicKey,
                verified: dom.dkimVerified,
              },
              {
                key: "dmarc",
                label: "DMARC record",
                desc: "Política de proteção contra spoofing",
                host: "_dmarc",
                value: `v=DMARC1; p=quarantine; rua=mailto:postmaster@${dom.name}`,
                verified: dom.dmarcVerified,
              },
              {
                key: "bimi",
                label: "BIMI record (Gratuito)",
                desc: "Exibe a logo SVG no Apple Mail, Yahoo e Fastmail (sem custo)",
                host: "default._bimi",
                value: `v=BIMI1; l=https://mail.gestaocomercial360.com.br/api/bimi/${dom.name}; a=;`,
                verified: dom.dmarcVerified,
              },
            ];

            return (
              <div
                key={dom.id}
                className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden"
              >
                <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-blue-950/60 flex items-center justify-center text-[#2563EB] overflow-hidden border border-[#E2E8F0] dark:border-slate-700">
                      {dom.logoUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={dom.logoUrl}
                          alt={dom.brandName || dom.name}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <Globe className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                          {dom.name}
                        </h2>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            dom.status === "ACTIVE"
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : "bg-[#FEF3C7] text-[#B45309]"
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {dom.status === "ACTIVE" ? "Ativo" : "Pending setup"}
                        </span>
                        {dom.routingEnabled && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300">
                            Roteamento OK
                          </span>
                        )}
                        {dom.sendingEnabled && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFF6FF] dark:bg-blue-950 text-[#1D4ED8] dark:text-blue-300">
                            Envio Habilitado
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            dom.isInternal
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {dom.isInternal ? (
                            <>
                              <ShieldCheck className="w-3 h-3" />
                              Interno (Admin)
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" />
                              Cliente (Sigilo)
                            </>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Última verificação: {new Date(dom.lastCheckedAt).toLocaleString("pt-BR")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => handleToggleInternal(dom)}
                      disabled={togglingPrivacyId === dom.id}
                      title={
                        dom.isInternal
                          ? "Clique para ocultar este domínio do Webmail Admin (sigilo do cliente)"
                          : "Clique para marcar como domínio Interno/Sistema (visível no seu Webmail)"
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        dom.isInternal
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                          : "border-[#E2E8F0] dark:border-slate-700 text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      {dom.isInternal ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      {togglingPrivacyId === dom.id
                        ? "Salvando..."
                        : dom.isInternal
                        ? "Acesso Admin: ON"
                        : "Sigilo: ON"}
                    </button>
                    <button
                      onClick={() => {
                        setBrandModalDomain(dom);
                        setEditBrandName(dom.brandName || "");
                        setEditLogoUrl(dom.logoUrl || "");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#8C0052]" />
                      {dom.logoUrl ? "Editar Logo" : "Logo Cliente"}
                    </button>
                    <button
                      onClick={() => handleSyncCloudflare(dom.id, dom.name)}
                      disabled={syncingCfId === dom.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F38020] hover:bg-[#D96B11] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CloudUpload
                        className={`w-3.5 h-3.5 ${
                          syncingCfId === dom.id ? "animate-pulse" : ""
                        }`}
                      />
                      {syncingCfId === dom.id ? "Publicando..." : "Enviar p/ Cloudflare"}
                    </button>
                    <button
                      onClick={() => handleVerifyDns(dom.id)}
                      disabled={verifyingId === dom.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[#2563EB] ${
                          verifyingId === dom.id ? "animate-spin" : ""
                        }`}
                      />
                      Verificar DNS Agora
                    </button>
                    <button
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [dom.id]: !prev[dom.id] }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 cursor-pointer"
                    >
                      Ver DNS
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => handleDelete(dom.id)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC]/60 dark:bg-slate-900/40 divide-y divide-[#E2E8F0] dark:divide-slate-800">
                    {dnsRows.map((row) => (
                      <div
                        key={row.key}
                        className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#0F172A] dark:text-white">
                              {row.label}
                            </span>
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[#475569] dark:text-slate-300">
                              {row.host}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] mt-0.5">{row.desc}</p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <code className="text-[11px] bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 px-2 py-1 rounded-md text-[#334155] dark:text-slate-300 truncate max-w-xl">
                              {row.value}
                            </code>
                            <button
                              onClick={() => copyText(`${dom.id}-${row.key}`, row.value)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-[#64748B] cursor-pointer"
                              title="Copiar valor"
                            >
                              {copiedKey === `${dom.id}-${row.key}` ? (
                                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {row.verified ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Found
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#B45309]">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Pending
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {cfModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
              Conectar API do Cloudflare
            </h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Cole um <strong>API Token</strong> do Cloudflare com permissões{" "}
              <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Zone:Read</code> e{" "}
              <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">DNS:Edit</code>{" "}
              (ou configure <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">CLOUDFLARE_API_TOKEN</code> no <code>.env</code>).
            </p>
            <input
              type="password"
              value={cfToken}
              onChange={(e) => setCfToken(e.target.value)}
              placeholder="Cole seu Cloudflare API Token..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#F38020]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCfModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={savingCfToken || !cfToken.trim()}
                onClick={handleSaveCfToken}
                className="px-4 py-2 rounded-xl bg-[#F38020] hover:bg-[#D96B11] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingCfToken ? "Salvando no .env..." : "Salvar no .env"}
              </button>
            </div>
          </div>
        </div>
      )}

      {brandModalDomain && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBranding}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
                Logo White-label — {brandModalDomain.name}
              </h3>
              <p className="text-xs text-[#64748B] mt-1">
                Quando um cliente deste domínio entrar no Webmail, esta logo aparecerá no lugar da Aurion.
              </p>
            </div>

            {editLogoUrl && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={editLogoUrl}
                  alt="Preview"
                  className="h-10 max-w-[200px] object-contain"
                />
                <button
                  type="button"
                  onClick={() => setEditLogoUrl("")}
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Remover
                </button>
              </div>
            )}

            <div className="space-y-3">
              <input
                type="text"
                value={editBrandName}
                onChange={(e) => setEditBrandName(e.target.value)}
                placeholder="Nome da marca (opcional, ex: MOOVA Tickets)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <input
                type="text"
                value={editLogoUrl}
                onChange={(e) => setEditLogoUrl(e.target.value)}
                placeholder="URL da logo (https://...png/svg) ou envie abaixo"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#2563EB] text-xs font-semibold text-[#475569] dark:text-slate-300 cursor-pointer">
                <Upload className="w-4 h-4 text-[#2563EB]" />
                Fazer upload da logo (PNG, SVG ou JPG)
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleFileToDataUrl(e.target.files?.[0], setEditLogoUrl)
                  }
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBrandModalDomain(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingBrand}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingBrand ? "Salvando..." : "Salvar Logo"}
              </button>
            </div>
          </form>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddDomain}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
              Adicionar Novo Domínio
            </h3>
            <p className="text-xs text-[#64748B]">
              Informe o domínio (será criado automaticamente no Stalwart) e opcionalmente a logo white-label do cliente.
            </p>
            <div className="space-y-3">
              <input
                type="text"
                required
                autoFocus
                value={newDomainName}
                onChange={(e) => setNewDomainName(e.target.value)}
                placeholder="ex: meusistema.com.br"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <input
                type="text"
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                placeholder="Nome da marca do cliente (opcional)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <input
                type="text"
                value={newLogoUrl}
                onChange={(e) => setNewLogoUrl(e.target.value)}
                placeholder="URL da logo do cliente (opcional)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <label className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#2563EB] text-xs font-semibold text-[#475569] dark:text-slate-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                {newLogoUrl ? "Logo carregada ✓ (trocar)" : "Ou enviar imagem da logo (PNG/SVG)"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleFileToDataUrl(e.target.files?.[0], setNewLogoUrl)
                  }
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
              >
                Cadastrar Domínio
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remover Domínio"
        description="Esta ação remove o domínio e suas configurações de roteamento do AurionMail. As caixas vinculadas a este domínio serão removidas do banco."
        targetLabel={deleteTarget?.name}
        confirmText="Sim, remover domínio"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
