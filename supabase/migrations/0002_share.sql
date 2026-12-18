-- Salt okunur paylaşım bağlantısı.
-- Jeton tuval belgesinin içinde (state.share.token) tutulur; bu fonksiyon jetonla tuvali bulur.
-- Diğer bs_* fonksiyonları gibi önce sunucunun gizli anahtarını doğrular: tarayıcı ve anon anahtar
-- jetonla bile doğrudan veri çekemez, yalnızca sunucudaki /p/<jeton> sayfası çağırır.
-- Sayfa yalnızca tuvalin görünür kısmını (kutular) gösterir; sohbet, geçmiş ve hesap bilgisi dışarı çıkmaz.

create index if not exists canvases_share_token_idx
  on public.canvases ((state -> 'share' ->> 'token'))
  where state -> 'share' ->> 'token' is not null;

create or replace function public.bs_canvas_by_share(p_secret text, p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform private.bs_check(p_secret);
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22,64}$' then
    return null;
  end if;
  select state into s from public.canvases
    where state -> 'share' ->> 'token' = p_token
    limit 1;
  return s;
end $$;

revoke all on function public.bs_canvas_by_share(text, text) from public;
grant execute on function public.bs_canvas_by_share(text, text) to anon, authenticated;
