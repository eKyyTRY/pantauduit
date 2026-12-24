export interface PageAiContext {
  key: string;
  label: string;
  description: string;
  questions: string[];
}

const DEFAULT_QUESTIONS = [
  "Catat pengeluaran 25rb makan siang pakai BCA",
  "Berapa saldo dompet saya?",
  "Bagaimana kondisi keuangan saya bulan ini?",
  "Berapa total kekayaan saya saat ini?",
];

const PAGE_CONTEXTS: PageAiContext[] = [
  {
    key: "/dashboard",
    label: "Dashboard",
    description: "Ringkasan bulan berjalan: pemasukan, pengeluaran, arus kas, saldo dompet, target tabungan, dan peringatan.",
    questions: [
      "Catat pengeluaran 25rb makan siang pakai BCA",
      "Bagaimana kondisi keuangan saya bulan ini?",
      "Berapa total kekayaan saya saat ini?",
      "Berapa pengeluaran terbesar bulan ini?",
    ],
  },
  {
    key: "/transactions",
    label: "Transaksi",
    description: "Daftar transaksi pemasukan, pengeluaran, dan transfer pengguna.",
    questions: [
      "Catat pengeluaran 25rb makan siang pakai BCA",
      "Catat pemasukan gaji 5jt ke BCA",
      "Transfer 100rb dari BCA ke Tunai",
      "Berapa pengeluaran terbesar bulan ini?",
    ],
  },
  {
    key: "/statistics",
    label: "Statistik",
    description: "Analisis pengeluaran per kategori, tren arus kas, dan anggaran.",
    questions: [
      "Atur anggaran makan 1jt bulanan",
      "Berapa status anggaran saya bulan ini?",
      "Kategori apa yang pengeluarannya naik paling tinggi bulan ini?",
      "Bagaimana tren arus kas 6 bulan terakhir?",
    ],
  },
  {
    key: "/wallets",
    label: "Dompet",
    description: "Saldo dan rincian seluruh dompet aktif pengguna.",
    questions: [
      "Tambah saldo 100rb ke dompet BCA",
      "Berapa saldo dompet saya?",
      "Transfer 100rb dari BCA ke Tunai",
      "Tambah dompet BCA saldo 1jt",
    ],
  },
  {
    key: "/assets",
    label: "Aset",
    description: "Kepemilikan emas beserta nilai dan komposisi kekayaan.",
    questions: [
      "Berapa total kekayaan saya saat ini?",
      "Bagaimana alokasi aset saya?",
      "Bagaimana perkembangan aset saya selama enam bulan terakhir?",
      "Catat pengeluaran 25rb makan siang pakai BCA",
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
      "Buat target tabungan laptop 15jt",
      "Nabung 500rb ke target Laptop",
      "Berapa lama lagi target tabungan saya tercapai?",
      "Bagaimana status target tabungan saya?",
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
      "Ingatkan bayar listrik 300rb tanggal 25 jam 9",
      "Pengingat apa yang akan jatuh tempo?",
      "Berapa status anggaran saya bulan ini?",
      "Tambah kategori Jajan",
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
      "Catat pengeluaran 25rb makan siang pakai BCA",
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
