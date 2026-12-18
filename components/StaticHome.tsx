"use client";
// GitHub Pages demosunun ana sayfası: oturumu ve tuvali tarayıcı içindeki servisten okur.
import { useEffect, useState } from "react";
import Workspace from "./Workspace";
import { api, href } from "@/lib/api";
import type { PublicState } from "@/lib/service";
import type { PublicUser } from "@/lib/types";

export default function StaticHome() {
  const [data, setData] = useState<{ user: PublicUser; state: PublicState } | null>(null);
  useEffect(() => {
    (async () => {
      const u = await api("/api/session");
      if (!u.ok) { window.location.replace(href("/giris")); return; }
      const s = await api("/api/canvas");
      if (s.ok) setData({ user: u.data, state: s.data });
    })();
  }, []);
  if (!data) return <p style={{ padding: 32, color: "var(--ink-soft)" }}>Tuval hazırlanıyor…</p>;
  return <Workspace initial={data.state} user={data.user} />;
}
