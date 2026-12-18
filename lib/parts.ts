// Şövale rafındaki "boya tüpleri": kullanıcının sohbet etmeden tuvale ekleyebileceği parçalar.
import { START, type CanvasComponent, type CanvasSpec, type ComponentType, type Op } from "./spec";
import { chartFor, statFor } from "./agent/suggest";
import { guessColumns, productsFromTable } from "./pos";

export interface Part {
  type: ComponentType;
  label: string;
  hint: string;
  /** tüpün renk bandı */
  band: string;
  build(spec: CanvasSpec): { op: Op } | { disabled: string };
}

const lastTable = (spec: CanvasSpec) =>
  [...spec.components].reverse().find((c): c is Extract<CanvasComponent, { type: "table" }> => c.type === "table");

const inDays = (d: number) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(9, 0, 0, 0); return x.toISOString(); };

export const PARTS: Part[] = [
  {
    type: "countdown", label: "Geri sayım", hint: "Bir tarihe kalan süreyi gösterir", band: "#c84b73",
    build: () => ({ op: { op: "add", type: "countdown", props: { title: "Geri sayım", target: inDays(30), showProgress: true } } }),
  },
  {
    type: "clock", label: "Saat", hint: "Bir şehrin saatini gösterir", band: "#23262b",
    build: () => ({ op: { op: "add", type: "clock", props: { title: "İstanbul", timeZone: "Europe/Istanbul" } } }),
  },
  {
    type: "weather", label: "Hava", hint: "Bir şehrin anlık hava durumu", band: "#17807e",
    build: () => ({ op: { op: "add", type: "weather", props: { city: "İstanbul" } } }),
  },
  {
    type: "link", label: "Bağlantı", hint: "Sık açtığın bir sayfaya kısayol", band: "#3b6fb6",
    build: () => ({ op: { op: "add", type: "link", props: { title: "GitHub", url: "https://github.com" } } }),
  },
  {
    type: "heading", label: "Başlık", hint: "Sayfaya ya da bir bölüme ad ver", band: "#23262b",
    build: (s) => ({ op: { op: "add", type: "heading", props: { text: s.components.some((c) => c.type === "heading") ? "Yeni bölüm" : "Sayfam", level: s.components.some((c) => c.type === "heading") ? 2 : 1 } } }),
  },
  {
    type: "text", label: "Metin", hint: "Serbestçe yazacağın bir paragraf", band: "#8a8f98",
    build: () => ({ op: { op: "add", type: "text", props: { text: "" } } }),
  },
  {
    type: "checklist", label: "Yapılacaklar", hint: "İşaretleyerek ilerleyeceğin maddeler", band: "#2e7d4f",
    build: () => ({ op: { op: "add", type: "checklist", props: { title: "Yapılacaklar", items: [] } } }),
  },
  {
    type: "table", label: "Tablo", hint: "Satır satır kayıt: ürün, randevu, harcama", band: "#1f4e9c",
    build: () => ({
      op: {
        op: "add", type: "table",
        props: {
          title: "Kayıtlar",
          columns: [
            { key: "ad", label: "Ad", type: "text" },
            { key: "adet", label: "Adet", type: "number" },
            { key: "tarih", label: "Tarih", type: "date" },
          ],
          rows: [],
        },
      },
    }),
  },
  {
    type: "form", label: "Form", hint: "Tabloya hızlı kayıt eklemek için", band: "#6b4aa0",
    build: (s) => {
      const t = lastTable(s);
      if (!t) return { disabled: "Önce bir tablo ekle; form ona kayıt yazar." };
      return { op: { op: "add", type: "form", props: { title: `Yeni kayıt: ${t.props.title}`, tableId: t.id, submitLabel: "Ekle" }, afterId: START } };
    },
  },
  {
    type: "stat", label: "Özet", hint: "Toplam ya da kayıt sayısını büyük göster", band: "#c99400",
    build: (s) => {
      const t = lastTable(s);
      if (!t) return { disabled: "Önce bir tablo ekle; özet onun toplamını gösterir." };
      return { op: { op: "add", type: "stat", props: statFor(t), afterId: START } };
    },
  },
  {
    type: "chart", label: "Grafik", hint: "Tablodaki sayıları çubuklarla göster", band: "#b8322a",
    build: (s) => {
      const t = lastTable(s);
      if (!t) return { disabled: "Önce bir tablo ekle; grafik onun sayılarını çizer." };
      const p = chartFor(t);
      if (!p) return { disabled: "Grafik için tabloda hem metin hem sayı sütunu gerekiyor." };
      return { op: { op: "add", type: "chart", props: p, afterId: t.id } };
    },
  },
  {
    type: "register", label: "Kasa", hint: "Ürüne dokun, satış tabloya yazılsın", band: "#b8322a",
    build: (s) => {
      const tables = s.components.filter((c): c is Extract<CanvasComponent, { type: "table" }> => c.type === "table").reverse();
      for (const t of tables) {
        const map = guessColumns(t.props.columns);
        const products = map ? productsFromTable(t, map) : [];
        if (map && products.length) return { op: { op: "add", type: "register", props: { title: "Kasa", tableId: t.id, ...map, products }, afterId: t.id } };
      }
      return { disabled: "Önce ürün ve tutar sütunu olan bir satış tablosu gerekiyor; sohbete “kasa ekle” yazabilirsin." };
    },
  },
  {
    type: "note", label: "Not", hint: "Göze çarpan kısa bir hatırlatma", band: "#c84b73",
    build: () => ({ op: { op: "add", type: "note", props: { text: "", tone: "info" } } }),
  },
];
