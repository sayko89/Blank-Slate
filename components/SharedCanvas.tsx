"use client";
// Salt okunur paylaşım sayfası: tuval aynı ızgarada çizilir, ama taşıma, düzenleme ve sohbet yoktur.
import type { CanvasSpec } from "@/lib/spec";
import Board from "./Board";
import { Easel } from "./Atelier";
import Sprout from "./Sprout";

const fmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export default function SharedCanvas({ spec, updatedAt }: { spec: CanvasSpec; updatedAt: string }) {
  return (
    <div className="shared">
      <header className="topbar">
        <a className="brand" href="/"><Sprout /> Blank State</a>
        <span className="pill">Salt okunur</span>
        <span className="shared-meta">Son güncelleme: {fmt.format(new Date(updatedAt))}</span>
        <span className="spacer" />
        <a className="btn btn-leaf" href="/giris">Kendi tuvalini başlat</a>
      </header>
      <main className="shared-main">
        <Easel accent={spec.accent ?? "yesil"} ledge={null}>
          <Board
            spec={spec}
            proposal={null}
            busy={false}
            fresh={new Set()}
            edit={() => {}}
            respond={() => {}}
            readOnly
            empty={<div className="canvas-empty"><h1>Bu tuval şu an boş.</h1></div>}
          />
        </Easel>
      </main>
    </div>
  );
}
