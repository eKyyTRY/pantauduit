export interface PageAiContext {
  key: string;
  label: string;
  description: string;
  questions: string[];
}

const DEFAULT_QUESTIONS = [
  "Bagaimana kondisi keuangan saya bulan ini?",
  "Berapa total kekayaan saya saat ini?",
  "Berapa saldo dompet saya?",
  "Berapa pengeluaran terbesar bulan ini?",
];

const PAGE_CONTEXTS: PageAiContext[] = [
  {
    key: "/dashboard",
    label: "Dashboard",
    description: "Ringkasan bulan berjalan: pemasukan, pengeluaran, arus kas, saldo dompet, target tabungan, dan peringatan.",
    questions: [
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Berapa total kekayaan saya saat ini?",
      "Berapa pengeluaran terbesar bulan ini?",
      "Bagaimana tren arus kas 6 bulan terakhir?",
    ],
  },
  {
    key: "/transactions",
    label: "Transaksi",
    description: "Daftar transaksi pemasukan, pengeluaran, dan transfer pengguna.",
    questions: [
      "Berapa pengeluaran terbesar bulan ini?",
      "Kategori apa yang pengeluarannya naik paling tinggi bulan ini?",
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Bagaimana tren arus kas 6 bulan terakhir?",
    ],
  },
  {
    key: "/statistics",
    label: "Statistik",
    description: "Analisis pengeluaran per kategori, tren arus kas, dan anggaran bulanan.",
    questions: [
      "Kategori apa yang pengeluarannya naik paling tinggi bulan ini?",
      "Berapa status anggaran saya bulan ini?",
      "Bagaimana tren arus kas 6 bulan terakhir?",
      "Berapa pengeluaran terbesar bulan ini?",
    ],
  },
  {
    key: "/wallets",
    label: "Dompet",
    description: "Saldo dan rincian seluruh dompet aktif pengguna.",
    questions: [
      "Berapa saldo dompet saya?",
      "Berapa total kekayaan saya saat ini?",
      "Berapa pengeluaran terbesar bulan ini?",
      "Bagaimana kondisi keuangan saya bulan ini?",
    ],
  },
  {
    key: "/assets",
    label: "Aset",
    description: "Aset non-kas seperti emas, reksa dana, properti, dan kendaraan beserta komposisi kekayaan.",
    questions: [
      "Berapa total kekayaan saya saat ini?",
      "Bagaimana alokasi aset saya?",
      "Bagaimana perkembangan aset saya selama enam bulan terakhir?",
      "Berapa pengeluaran terbesar bulan ini?",
    ],
  },
  {
    key: "/investments",
    label: "Investasi",
    description: "Portofolio saham, harga terakhir, unrealized/realized P/L, dividen, dan watchlist.",
    questions: [
      "Saham apa yang memberikan keuntungan terbesar?",
      "Bagaimana ringkasan portofolio saya?",
      "Berapa total dividen saya?",
      "Berapa total kekayaan saya saat ini?",
    ],
  },
  {
    key: "/saving-goals",
    label: "Target Tabungan",
    description: "Target tabungan, progres kontribusi, dan proyeksi waktu tercapai.",
    questions: [
      "Berapa lama lagi target tabungan saya tercapai?",
      "Bagaimana status target tabungan saya?",
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Berapa saldo dompet saya?",
    ],
  },
  {
    key: "/reports",
    label: "Laporan",
    description: "Ekspor laporan PDF, Excel, dan CSV dari data keuangan pengguna.",
    questions: [
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Berapa total kekayaan saya saat ini?",
      "Bagaimana tren arus kas 6 bulan terakhir?",
      "Kategori apa yang pengeluarannya naik paling tinggi bulan ini?",
    ],
  },
  {
    key: "/settings",
    label: "Pengaturan",
    description: "Profil, kategori, pengingat, preferensi privasi, keamanan, dan integrasi Telegram.",
    questions: [
      "Pengingat apa yang akan jatuh tempo?",
      "Berapa status anggaran saya bulan ini?",
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Berapa total kekayaan saya saat ini?",
    ],
  },
  {
    key: "/shared",
    label: "Ruang Bersama",
    description: "Ruang keuangan bersama seperti kas keluarga atau kas kelas.",
    questions: [
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Berapa saldo dompet saya?",
      "Berapa total kekayaan saya saat ini?",
      "Berapa pengeluaran terbesar bulan ini?",
    ],
  },
];

function matchesKey(pathname: string, key: string): boolean {
  return pathname === key || pathname.startsWith(`${key}/`);
}

export function getPageAiContext(pathname: string): PageAiContext {
  const clean = (pathname || "/").split("?")[0] || "/";
  const match = PAGE_CONTEXTS.find((item) => matchesKey(clean, item.key));
  if (!match) {
    return {
      key: "default",
      label: "PantauDuit",
      description: "Ringkasan data keuangan pribadi pengguna di PantauDuit.",
      questions: DEFAULT_QUESTIONS,
    };
  }
  return { ...match, questions: Array.from(new Set(match.questions)) };
}

export function buildPageContextText(pathname: string): string {
  const page = getPageAiContext(pathname);
  return `${page.label} (${pathname}). ${page.description}`;
}
