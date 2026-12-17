"use client";

import React, { useEffect, useState } from "react";

interface ContactAvatarProps {
  email: string;
  name: string;
  size?: "sm" | "md";
}

const hashCache = new Map<string, string>();

async function sha256Hex(input: string): Promise<string> {
  const clean = input.trim().toLowerCase();
  const cached = hashCache.get(clean);
  if (cached) return cached;

  const data = new TextEncoder().encode(clean);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  hashCache.set(clean, hex);
  return hex;
}

const AVATAR_PALETTES = [
  "bg-[#2563EB]",
  "bg-[#7C3AED]",
  "bg-[#059669]",
  "bg-[#D97706]",
  "bg-[#DC2626]",
  "bg-[#0891B2]",
  "bg-[#8C0052]",
];

function colorForEmail(email: string): string {
  let sum = 0;
  for (let i = 0; i < email.length; i++) sum += email.charCodeAt(i);
  return AVATAR_PALETTES[sum % AVATAR_PALETTES.length];
}

export function ContactAvatar({ email, name, size = "md" }: ContactAvatarProps) {
  const [gravatarUrl, setGravatarUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (!email || typeof crypto === "undefined" || !crypto.subtle) return;
    let active = true;
    sha256Hex(email)
      .then((hex) => {
        if (active) {
          setGravatarUrl(`https://gravatar.com/avatar/${hex}?d=404&s=96`);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [email]);

  const initials = (name || email || "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const dims = size === "sm" ? "w-8 h-8 text-xs" : "w-10 h-10 text-sm";

  if (gravatarUrl && !imgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={gravatarUrl}
        alt={name || email}
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-full object-cover shrink-0 border border-slate-200 dark:border-white/10`}
      />
    );
  }

  return (
    <div
      className={`${dims} ${colorForEmail(email || name)} rounded-full text-white font-bold flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}
