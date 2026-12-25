-- PantauDuit - sinkronisasi avatar Google (metadata `avatar_url` atau `picture`)
-- Pengguna baru langsung mendapat foto profil; profil lama yang belum punya avatar diisi dari metadata.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url, phone)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      'Pengguna Baru'
    ),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(new.raw_user_meta_data ->> 'picture', '')
    ),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do nothing;

  insert into public.categories (user_id, name, type, icon, color, is_default, sort_order)
  values
    (new.id, 'Gaji', 'income', 'wallet', '#10B981', true, 0),
    (new.id, 'Freelance', 'income', 'laptop', '#3B82F6', true, 1),
    (new.id, 'Bisnis', 'income', 'store', '#8B5CF6', true, 2),
    (new.id, 'Penjualan', 'income', 'tag', '#06B6D4', true, 3),
    (new.id, 'Investasi', 'income', 'trending-up', '#84CC16', true, 4),
    (new.id, 'Bonus', 'income', 'gift', '#F59E0B', true, 5),
    (new.id, 'Pemasukan Lainnya', 'income', 'plus-circle', '#94A3B8', true, 6),
    (new.id, 'Makanan & Minuman', 'expense', 'utensils', '#F59E0B', true, 0),
    (new.id, 'Transportasi', 'expense', 'bus', '#3B82F6', true, 1),
    (new.id, 'Pendidikan', 'expense', 'graduation-cap', '#8B5CF6', true, 2),
    (new.id, 'Kebutuhan Rumah Tangga', 'expense', 'home', '#10B981', true, 3),
    (new.id, 'Tagihan', 'expense', 'receipt', '#F43F5E', true, 4),
    (new.id, 'Hiburan', 'expense', 'clapperboard', '#06B6D4', true, 5),
    (new.id, 'Kesehatan', 'expense', 'heart-pulse', '#84CC16', true, 6),
    (new.id, 'Belanja', 'expense', 'shopping-bag', '#FB923C', true, 7),
    (new.id, 'Pengeluaran Lainnya', 'expense', 'circle-ellipsis', '#94A3B8', true, 8)
  on conflict do nothing;

  return new;
end;
$$;

update public.profiles p
set avatar_url = coalesce(
  nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
  nullif(u.raw_user_meta_data ->> 'picture', '')
)
from auth.users u
where u.id = p.id
  and (p.avatar_url is null or btrim(p.avatar_url) = '')
  and coalesce(
    nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(u.raw_user_meta_data ->> 'picture', '')
  ) is not null;
