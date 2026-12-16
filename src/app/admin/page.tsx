"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import {
  Globe,
  Mail,
  Activity,
  Key,
  Server,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";

export default function AdminDashboardPage() {
  const [counts, setCounts] = useState({
    domains: 0,
    activeDomains: 0,
    mailboxes: 0,
    apiKeys: 0,
    sentToday: 0,
    deliveryRate: 100,
    queued: 0,
    failed: 0,
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/domains").then((r) => r.json()),
      fetch("/api/admin/mailboxes").then((r) => r.json()),
      fetch("/api/admin/apikeys").then((r) => r.json()),
      fetch("/api/v1/logs").then((r) => r.json()),
    ]).then(([d, m, k, l]) => {
      setCounts({
        domains: d.domains?.length || 0,
        activeDomains: d.domains?.filter((x: { status: string }) => x.status === "ACTIVE").length || 0,
        mailboxes: m.mailboxes?.length || 0,
        apiKeys: k.apiKeys?.length || 0,
        sentToday: l.metrics?.sentToday || 0,
        deliveryRate: l.metrics?.deliveryRate ?? 100,
        queued: l.metrics?.queued || 0,
        failed: l.metrics?.failed || 0,
      });
    });
  }, []);

  const cards = [
    {
      title: "Domínios Multi-Tenant",
      value: `${counts.activeDomains} / ${counts.domains}`,
      sub: "ativos com DNS verificado",
      href: "/admin/domains",
      icon: Globe,
      color: "text-[#2563EB] bg-[#EFF6FF] dark:bg-blue-950/60",
    },
    {
      title: "Caixas de Entrada",
      value: String(counts.mailboxes),
      sub: "sincronizadas no Stalwart",
      href: "/admin/mailboxes",
      icon: Mail,
      color: "text-purple-600 bg-purple-50 dark:bg-purple-950/50",
    },
    {
      title: "Sistemas (API Keys)",
      value: String(counts.apiKeys),
      sub: "chaves isoladas por projeto",
      href: "/admin/logs",
      icon: Key,
      color: "text-amber-600 bg-amber-50 dark:bg-amber-950/50",
    },
    {
      title: "Taxa de Entrega",
      value: `${counts.deliveryRate}%`,
      sub: `${counts.sentToday} disparos · ${counts.queued} na fila`,
      href: "/admin/logs",
      icon: Activity,
      color: "text-[#15803D] bg-[#DCFCE7] dark:bg-emerald-950/50",
    },
  ];

  return (
    <AppShell>
      <div className="max-w-6xl w-full mx-auto px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-blue-950 text-[#1D4ED8] dark:text-blue-300 text-xs font-semibold mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              Super Admin · VPS 1
            </div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              ADM Central — MailHub
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Visão consolidada da infraestrutura de e-mails, domínios de clientes e fila transacional.
            </p>
          </div>
          <Link
            href="/inbox"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors"
          >
            Abrir Webmail
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.title}
                href={c.href}
                className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 hover:border-[#2563EB] transition-colors group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#2563EB] transition-colors" />
                </div>
                <p className="text-xs font-medium text-[#64748B]">{c.title}</p>
                <p className="text-2xl font-bold text-[#0F172A] dark:text-white mt-0.5">
                  {c.value}
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">{c.sub}</p>
              </Link>
            );
          })}
        </div>

        {/* Serviços da VPS 1 */}
        <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
            <Server className="w-4 h-4 text-[#2563EB]" />
            Serviços da Infraestrutura (VPS 1)
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                name: "Stalwart Mail Server",
                desc: "SMTP 465 / IMAPS 993 / R2",
                url:
                  process.env.NEXT_PUBLIC_STALWART_URL ||
                  "https://stalwart.gestaocomercial360.com.br",
              },
              { name: "BullMQ + Redis 8", desc: "Fila outgoing-emails · :6379", url: null },
              { name: "PostgreSQL 16", desc: "Logs & API Keys · :5432", url: null },
              {
                name: "SnappyMail",
                desc: "Webmail auxiliar · :8888",
                url:
                  process.env.NEXT_PUBLIC_SNAPPYMAIL_URL ||
                  "http://46.224.103.31:8888",
              },
            ].map((svc) => (
              <div
                key={svc.name}
                className="p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/50 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                      {svc.name}
                    </span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-1">{svc.desc}</p>
                </div>
                {svc.url && (
                  <a
                    href={svc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                  >
                    Abrir painel
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
