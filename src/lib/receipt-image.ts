"use client";

import { MAX_RECEIPT_BYTES } from "./validation";

export interface PreparedReceiptImage {
  dataUrl: string;
  name: string;
}

export type PrepareReceiptResult =
  | { ok: true; image: PreparedReceiptImage }
  | { ok: false; error: string };

const MAX_DIMENSION = 1600;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("decode_failed"));
    image.src = src;
  });
}

async function compressImage(file: File, sourceUrl: string): Promise<string> {
  const image = await loadImage(sourceUrl);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error("decode_failed");
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas_failed");
  context.drawImage(image, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export async function prepareReceiptImage(file: File): Promise<PrepareReceiptResult> {
  if (!file.type.startsWith("image/")) {
    return { ok: false, error: "File harus berupa gambar JPG, PNG, atau WebP." };
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return { ok: false, error: "Ukuran gambar maksimal 5 MB." };
  }
  const name = (file.name || "struk.jpg").slice(0, 120);
  const objectUrl = URL.createObjectURL(file);
  try {
    const dataUrl = await compressImage(file, objectUrl);
    const padding = dataUrl.endsWith("==") ? 2 : dataUrl.endsWith("=") ? 1 : 0;
    const bytes = Math.floor(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4) - padding;
    if (bytes > MAX_RECEIPT_BYTES) {
      return { ok: false, error: "Ukuran gambar maksimal 5 MB." };
    }
    return { ok: true, image: { dataUrl, name } };
  } catch {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (!/^data:image\/(jpeg|png|webp);base64,/i.test(dataUrl)) {
        return { ok: false, error: "Gambar harus JPG, PNG, atau WebP." };
      }
      return { ok: true, image: { dataUrl, name } };
    } catch {
      return { ok: false, error: "Gambar tidak bisa dibaca. Coba pilih file lain." };
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
