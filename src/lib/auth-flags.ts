// Flag fitur autentikasi. Default aktif; set env ke "false" untuk menonaktifkan
// tanpa menghapus kode. Nilai NEXT_PUBLIC_* di-inline saat build, jadi rebuild
// diperlukan setelah mengubah env.
export const REGISTRATION_ENABLED = process.env.NEXT_PUBLIC_REGISTRATION_ENABLED !== "false";
export const GOOGLE_AUTH_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "false";
