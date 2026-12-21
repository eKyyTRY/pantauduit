---
name: catatduit-typography
description: Sistem tipografi CatatDuit: Plus Jakarta Sans, skala ukuran minimum 12 px, hierarki heading/nominal/label, angka tabular, dan audit ukuran font. Gunakan saat menata teks, heading, angka, label, atau memeriksa keterbacaan UI.
---

# CatatDuit - Typography Agent

Sumber kebenaran: `DESIGN.md` bagian Tipografi dan `.agents/skills/catatduit-ui/SKILL.md`.

## Prinsip

1. **Satu keluarga font:** Plus Jakarta Sans (400, 500, 600, 700, 800) untuk seluruh UI. Jangan menambah font display atau monospace dekoratif.
2. **Minimum 12 px.** Tidak ada teks UI di bawah `text-xs` (12 px). Dilarang `text-[11px]`, `text-[10px]`, `text-[9px]`, `text-[0.7rem]`, atau `font-size` di bawah `0.75rem`.
3. **Angka selalu tabular.** Nominal, persen, lots, tanggal di kolom, dan sumbu grafik memakai kelas `.tabular` atau `font-variant-numeric: tabular-nums`.
4. **Hierarki lewat ukuran, berat, dan token warna.** Bukan lewat warna mentah, bayangan, atau huruf kapital berlebihan.
5. **Mobile lebih kecil dengan niat.** Turunkan ukuran heading/angka satu langkah di mobile, tetapi jangan pernah di bawah 12 px. Teks panjang wajib `min-w-0` dan `break-words`/`truncate` sesuai konteks.
6. **Tidak ada em dash di copy UI.** Gunakan koma, titik, titik dua, atau tanda kurung.

## Skala ukuran

| Peran | Mobile | Desktop | Kelas |
| --- | --- | --- | --- |
| Judul halaman | 22-24 px | 24 px | `text-2xl font-bold tracking-tight` |
| Nominal focal point | 30-32 px | 36 px | `text-3xl font-bold tabular sm:text-4xl` |
| Nilai KPI | 20 px | 24 px | `text-xl font-bold tabular sm:text-2xl` |
| Judul kartu | 16 px | 16 px | `text-base font-semibold tracking-tight` |
| Subjudul / body | 14 px | 14 px | `text-sm` |
| Label, metadata, badge | 12 px | 12 px | `text-xs` |
| Tombol kecil | 12 px | 12 px | `text-xs` |

Skala Tailwind yang diizinkan: `text-xs` (12), `text-sm` (14), `text-base` (16), `text-lg` (18), `text-xl` (20), `text-2xl` (24), `text-3xl` (30), `text-4xl` (36). Ukuran arbitrer hanya boleh jika >= 12 px dan tidak ada di skala, misalnya `text-[15px]`, dengan alasan jelas.

## Aturan komponen

- **Heading:** gunakan `tracking-tight` pada judul besar; `text-wrap: balance` sudah global untuk `h1-h3`.
- **Body:** `text-sm text-muted-foreground` untuk deskripsi; `max-w-2xl`/`max-w-prose` agar baris tidak terlalu lebar.
- **Nominal:** `Money` + `tabular`; jangan memotong nominal dengan `truncate` kecuali di kartu sempit yang punya detail lengkap di halaman tujuan.
- **Label form:** 12 px, `font-medium`, `text-muted-foreground`, terhubung ke input lewat `htmlFor`.
- **Badge/status:** 12 px, `font-medium`, tinggi minimal 24 px, jangan mengandalkan warna saja.
- **Grafik:** tick sumbu 12 px, tooltip 12 px, judul kartu berupa pertanyaan.
- **PDF/Excel:** ukuran poin mengikuti `catatduit-reports`, bukan skala UI web.
- **Kontras:** teks muted hanya di atas `--surface`/`--bg`; pastikan minimal 4,5:1 untuk teks normal.

## Audit wajib

Jalankan sebelum menyatakan tugas tipografi/UI selesai:

```bash
npm run lint:type
```

Script memindai `src/app` dan `src/components` untuk `text-[<n>px]`, `text-[<n>rem]`, `font-size`, dan `fontSize` di bawah 12 px. Perbaiki semua temuan, lalu verifikasi visual di 360, 768, dan 1440 px tanpa teks terpotong atau overflow horizontal.

## Checklist

- [ ] Semua teks UI >= 12 px dan lolos `npm run lint:type`.
- [ ] Hanya Plus Jakarta Sans; tidak ada font tambahan.
- [ ] Nominal dan angka kolom memakai `.tabular`.
- [ ] Hierarki heading/nominal/body/label konsisten dengan tabel skala.
- [ ] Mobile tidak memotong nominal atau label penting; `min-w-0` dipakai pada flex/grid anak.
- [ ] Kontras teks memenuhi 4,5:1 dan tidak ada teks yang hanya bergantung pada warna.
