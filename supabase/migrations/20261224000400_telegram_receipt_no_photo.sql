-- ---------------------------------------------------------------------------
-- 015: draf struk Telegram tidak lagi menyimpan file gambar
-- ---------------------------------------------------------------------------
alter table public.telegram_receipt_drafts
  drop column if exists receipt_path;

alter table public.telegram_receipt_drafts
  drop column if exists receipt_name;
