import type { jsPDF } from "jspdf";

export interface LogoMarkOptions {
  background?: boolean;
}

/**
 * Menggambar logo PantauDuit (dompet mint di atas tile gelap) secara vektor.
 * Dipakai di header, halaman lanjutan, dan footer laporan PDF.
 */
export function drawLogoMark(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  options: LogoMarkOptions = {},
): void {
  const { background = true } = options;
  if (background) {
    doc.setFillColor(16, 27, 23);
    doc.roundedRect(x, y, size, size, size * 0.24, size * 0.24, "F");
  }

  const pad = size * 0.16;
  const bodyX = x + pad;
  const bodyY = y + size * 0.36;
  const bodyW = size - pad * 2;
  const bodyH = size * 0.44;

  doc.setFillColor(106, 242, 196);
  doc.roundedRect(
    bodyX + bodyW * 0.16,
    y + size * 0.24,
    bodyW * 0.84,
    size * 0.2,
    size * 0.07,
    size * 0.07,
    "F",
  );

  doc.setFillColor(52, 217, 163);
  doc.roundedRect(bodyX, bodyY, bodyW, bodyH, size * 0.09, size * 0.09, "F");

  doc.setFillColor(140, 247, 211);
  doc.roundedRect(
    bodyX + bodyW * 0.58,
    bodyY + bodyH * 0.26,
    bodyW * 0.38,
    bodyH * 0.48,
    bodyH * 0.24,
    bodyH * 0.24,
    "F",
  );

  doc.setFillColor(10, 35, 27);
  doc.circle(bodyX + bodyW * 0.77, bodyY + bodyH * 0.5, size * 0.05, "F");
}
