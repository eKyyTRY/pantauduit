import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type DuitkuEnvironment = "sandbox" | "production";

export interface DuitkuConfig {
  merchantCode: string;
  apiKey: string;
  environment: DuitkuEnvironment;
  baseUrl: string;
}

export interface DuitkuInvoiceRequest {
  paymentAmount: number;
  merchantOrderId: string;
  productDetails: string;
  email: string;
  callbackUrl: string;
  returnUrl: string;
  customerVaName?: string;
}

export interface DuitkuCallbackPayload {
  merchantCode: string;
  amount: string;
  merchantOrderId: string;
  reference: string;
  paymentCode: string;
  resultCode: string;
  publisherOrderId: string;
  signature: string;
}

export type DuitkuInvoiceResult =
  | { ok: true; reference: string; paymentUrl: string }
  | { ok: false; error: string; status?: number };

export type DuitkuTransactionStatusResult =
  | { ok: true; statusCode: string; statusMessage: string; amount: string; reference: string }
  | { ok: false; error: string; status?: number };

export function getDuitkuConfig(): DuitkuConfig | null {
  const merchantCode = process.env.DUITKU_MERCHANT_CODE?.trim();
  const apiKey = process.env.DUITKU_API_KEY?.trim();
  if (!merchantCode || !apiKey) return null;
  const environment: DuitkuEnvironment = process.env.DUITKU_ENV === "production" ? "production" : "sandbox";
  return {
    merchantCode,
    apiKey,
    environment,
    baseUrl:
      environment === "production"
        ? "https://api-prod.duitku.com"
        : "https://api-sandbox.duitku.com",
  };
}

export function duitkuInvoiceSignature(input: {
  merchantCode: string;
  timestamp: string;
  body: unknown;
  apiKey: string;
}): string {
  const minifiedBody = JSON.stringify(input.body);
  const bodyHash = createHash("sha256").update(minifiedBody).digest("hex");
  return createHmac("sha256", input.apiKey)
    .update(`${input.merchantCode}${input.timestamp}${bodyHash}`)
    .digest("hex");
}

export function duitkuCallbackSignature(
  payload: Pick<
    DuitkuCallbackPayload,
    | "merchantCode"
    | "amount"
    | "merchantOrderId"
    | "reference"
    | "paymentCode"
    | "resultCode"
    | "publisherOrderId"
  >,
  apiKey: string,
): string {
  const stringToSign = [
    payload.merchantCode,
    payload.amount,
    payload.merchantOrderId,
    payload.reference,
    payload.paymentCode,
    payload.resultCode,
    payload.publisherOrderId,
  ].join("");
  return createHmac("sha256", apiKey).update(stringToSign).digest("hex");
}

export function verifyDuitkuCallback(payload: DuitkuCallbackPayload, apiKey: string): boolean {
  const expected = duitkuCallbackSignature(payload, apiKey);
  const received = payload.signature.trim().toLowerCase();
  if (received.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(received, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}

export function duitkuTransactionStatusSignature(
  merchantCode: string,
  merchantOrderId: string,
  apiKey: string,
): string {
  return createHmac("sha256", apiKey).update(`${merchantCode}${merchantOrderId}`).digest("hex");
}

export function buildMerchantOrderId(now = Date.now()): string {
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `PD-${now.toString(36).toUpperCase()}-${suffix}`;
}

export async function createDuitkuInvoice(
  request: DuitkuInvoiceRequest,
  config: DuitkuConfig | null = getDuitkuConfig(),
): Promise<DuitkuInvoiceResult> {
  if (!config) {
    return { ok: false, error: "Pembayaran Duitku belum dikonfigurasi di server." };
  }

  const timestamp = Date.now().toString();
  const body: Record<string, string | number> = {
    paymentAmount: request.paymentAmount,
    merchantOrderId: request.merchantOrderId,
    productDetails: request.productDetails,
    email: request.email,
    callbackUrl: request.callbackUrl,
    returnUrl: request.returnUrl,
  };
  if (request.customerVaName) {
    body.customerVaName = request.customerVaName.slice(0, 20);
  }

  const signature = duitkuInvoiceSignature({
    merchantCode: config.merchantCode,
    timestamp,
    body,
    apiKey: config.apiKey,
  });

  try {
    const response = await fetch(`${config.baseUrl}/api/merchant/createInvoice`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-duitku-timestamp": timestamp,
        "x-duitku-signature": signature,
        "x-duitku-merchantcode": config.merchantCode,
        "x-duitku-signature-version": "2",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const data = (await response.json().catch(() => null)) as
      | { statusCode?: string; statusMessage?: string; reference?: string; paymentUrl?: string }
      | null;

    if (!response.ok || !data || data.statusCode !== "00" || !data.paymentUrl || !data.reference) {
      return {
        ok: false,
        status: response.status,
        error:
          data?.statusMessage ||
          (response.status === 401
            ? "Duitku menolak kredensial merchant. Periksa DUITKU_MERCHANT_CODE dan DUITKU_API_KEY."
            : `Duitku menolak permintaan pembayaran (HTTP ${response.status}).`),
      };
    }

    return { ok: true, reference: data.reference, paymentUrl: data.paymentUrl };
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return { ok: false, error: "Duitku tidak merespons. Coba lagi beberapa saat." };
    }
    return { ok: false, error: "Tidak dapat menghubungi Duitku. Periksa koneksi server." };
  }
}

export async function checkDuitkuTransactionStatus(
  merchantOrderId: string,
  config: DuitkuConfig | null = getDuitkuConfig(),
): Promise<DuitkuTransactionStatusResult> {
  if (!config) {
    return { ok: false, error: "Pembayaran Duitku belum dikonfigurasi di server." };
  }

  try {
    const response = await fetch(`${config.baseUrl}/api/merchant/transactionStatus`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchantCode: config.merchantCode,
        merchantOrderId,
        signature: duitkuTransactionStatusSignature(config.merchantCode, merchantOrderId, config.apiKey),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const raw = await response.text();
    interface DuitkuTransactionStatusResponse {
      merchantOrderId?: string;
      reference?: string;
      amount?: string;
      statusCode?: string;
      statusMessage?: string;
    }
    let data: DuitkuTransactionStatusResponse | null = null;
    try {
      data = raw ? (JSON.parse(raw) as DuitkuTransactionStatusResponse) : null;
    } catch {
      data = null;
    }

    if (!response.ok || !data || typeof data.statusCode !== "string") {
      if (raw.toLowerCase().includes("transaction not found")) {
        return { ok: false, error: "Pesanan belum tercatat di Duitku." };
      }
      if (response.status === 401) {
        return { ok: false, status: 401, error: "Duitku menolak kredensial merchant." };
      }
      return {
        ok: false,
        status: response.status,
        error: data?.statusMessage || `Duitku gagal mengecek transaksi (HTTP ${response.status}).`,
      };
    }

    return {
      ok: true,
      statusCode: data.statusCode,
      statusMessage: data.statusMessage ?? "",
      amount: data.amount ?? "",
      reference: data.reference ?? "",
    };
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return { ok: false, error: "Duitku tidak merespons. Coba lagi beberapa saat." };
    }
    return { ok: false, error: "Tidak dapat menghubungi Duitku. Periksa koneksi server." };
  }
}
