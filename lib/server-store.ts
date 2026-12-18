// Sunucu giriş noktaları bunu içe aktarır: uygun depoyu bir kez kaydeder.
// SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY ve BLANK_STATE_DB_SECRET tanımlıysa Supabase,
// değilse data/ klasörü kullanılır.
import { FileStore } from "./store-file";
import { SupabaseStore } from "./store-supabase";
import { hasStore, setStore } from "./store";

if (!hasStore()) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.BLANK_STATE_DB_SECRET;
  if (url && key && secret) {
    setStore(new SupabaseStore(url, key, secret));
  } else if (process.env.VERCEL) {
    // Vercel'in dosya sistemi kalıcı değil: veriler kaybolmasın diye ilk kullanımda açıkça uyar.
    // (İçe aktarırken hata atmıyoruz ki derleme anahtarlar olmadan da geçsin.)
    const missing = async (): Promise<never> => {
      throw new Error("Vercel'de SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY ve BLANK_STATE_DB_SECRET ortam değişkenleri tanımlanmalı.");
    };
    setStore({ findUserByEmail: missing, findUserById: missing, createUser: missing, getCanvas: missing, saveCanvas: missing, findCanvasByShare: missing });
  } else {
    setStore(new FileStore());
  }
}

export function storeKind(): "supabase" | "file" {
  return process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY && process.env.BLANK_STATE_DB_SECRET ? "supabase" : "file";
}
