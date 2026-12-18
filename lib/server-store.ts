// Sunucu giriş noktaları bunu içe aktarır: uygun depoyu bir kez kaydeder.
// SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY tanımlıysa Supabase, değilse data/ klasörü kullanılır.
import { FileStore } from "./store-file";
import { SupabaseStore } from "./store-supabase";
import { hasStore, setStore } from "./store";

if (!hasStore()) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    setStore(new SupabaseStore(url, key));
  } else if (process.env.VERCEL) {
    // Vercel'in dosya sistemi kalıcı değil: veriler kaybolmasın diye ilk kullanımda açıkça uyar.
    // (İçe aktarırken hata atmıyoruz ki derleme anahtarlar olmadan da geçsin.)
    const missing = async (): Promise<never> => {
      throw new Error("Vercel'de SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri tanımlanmalı.");
    };
    setStore({ findUserByEmail: missing, findUserById: missing, createUser: missing, getCanvas: missing, saveCanvas: missing });
  } else {
    setStore(new FileStore());
  }
}

export function storeKind(): "supabase" | "file" {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "file";
}
