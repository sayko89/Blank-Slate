// Sunucu giriş noktaları bunu içe aktarır: dosya deposunu bir kez kaydeder.
import { FileStore } from "./store-file";
import { hasStore, setStore } from "./store";

if (!hasStore()) setStore(new FileStore());
