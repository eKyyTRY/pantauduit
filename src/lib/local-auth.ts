import { argon2id } from "hash-wasm";

const ACCOUNTS_KEY = "catatduit.accounts.v1";
const SESSION_KEY = "catatduit.session.v1";
const STORE_PREFIX = "catatduit.store.v2.";

const PBKDF2_ITERATIONS = 150_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

export const ARGON2_ITERATIONS = 2;
export const ARGON2_MEMORY_KIB = 19_456;
export const ARGON2_PARALLELISM = 1;
export const ARGON2_HASH_LENGTH = 32;

export type LocalPasswordAlgorithm = "argon2id" | "pbkdf2";

export interface LocalAccount {
  email: string;
  name: string;
  salt: string | null;
  passwordHash: string | null;
  iterations: number;
  algorithm?: LocalPasswordAlgorithm;
  memorySize?: number;
  parallelism?: number;
  createdAt: string;
}

export interface LocalPasswordCredential {
  algorithm: LocalPasswordAlgorithm;
  salt: string;
  passwordHash: string;
  iterations: number;
  memorySize?: number;
  parallelism?: number;
}

export interface LocalSessionRecord {
  name: string;
  email: string;
}

export function normalizeLocalEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function localStoreKey(email: string): string {
  return `${STORE_PREFIX}account:${encodeURIComponent(normalizeLocalEmail(email))}`;
}

export function parseLocalAccounts(raw: string | null): LocalAccount[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const accounts: LocalAccount[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Partial<LocalAccount>;
      if (typeof record.email !== "string") continue;
      const email = normalizeLocalEmail(record.email);
      if (!email || seen.has(email)) continue;
      seen.add(email);
      const hasCredential =
        typeof record.passwordHash === "string" &&
        record.passwordHash.length > 0 &&
        typeof record.salt === "string" &&
        record.salt.length > 0;
      const algorithm: LocalPasswordAlgorithm = record.algorithm === "argon2id" ? "argon2id" : "pbkdf2";
      const fallbackIterations =
        algorithm === "argon2id" || !hasCredential ? ARGON2_ITERATIONS : PBKDF2_ITERATIONS;
      const iterations =
        typeof record.iterations === "number" && Number.isFinite(record.iterations) && record.iterations > 0
          ? Math.floor(record.iterations)
          : fallbackIterations;
      const memorySize =
        algorithm === "argon2id" && typeof record.memorySize === "number" && Number.isFinite(record.memorySize) && record.memorySize > 0
          ? Math.floor(record.memorySize)
          : algorithm === "argon2id"
            ? ARGON2_MEMORY_KIB
            : undefined;
      const parallelism =
        algorithm === "argon2id" &&
        typeof record.parallelism === "number" &&
        Number.isFinite(record.parallelism) &&
        record.parallelism > 0
          ? Math.floor(record.parallelism)
          : algorithm === "argon2id"
            ? ARGON2_PARALLELISM
            : undefined;
      accounts.push({
        email,
        name: typeof record.name === "string" && record.name.trim() ? record.name.trim() : email.split("@")[0],
        passwordHash: hasCredential ? record.passwordHash ?? null : null,
        salt: hasCredential ? record.salt ?? null : null,
        iterations,
        algorithm,
        memorySize,
        parallelism,
        createdAt: typeof record.createdAt === "string" ? record.createdAt : new Date().toISOString(),
      });
    }
    return accounts;
  } catch {
    return [];
  }
}

export function readLocalAccounts(): LocalAccount[] {
  if (typeof window === "undefined") return [];
  try {
    return parseLocalAccounts(window.localStorage.getItem(ACCOUNTS_KEY));
  } catch {
    return [];
  }
}

export function writeLocalAccounts(accounts: LocalAccount[]): void {
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function readLocalSession(): LocalSessionRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSessionRecord>;
    if (typeof parsed.email !== "string" || !parsed.email.trim()) return null;
    return {
      name: typeof parsed.name === "string" ? parsed.name : "",
      email: normalizeLocalEmail(parsed.email),
    };
  } catch {
    return null;
  }
}

export function writeLocalSession(session: LocalSessionRecord | null): void {
  if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(SESSION_KEY);
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function subtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("Web Crypto tidak tersedia di browser ini.");
  return subtle;
}

async function derivePasswordHash(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const subtle = subtleCrypto();
  const key = await subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const saltBuffer = new Uint8Array(salt);
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBuffer, iterations },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

async function deriveArgon2Hash(
  password: string,
  salt: Uint8Array,
  iterations: number,
  memorySize: number,
  parallelism: number,
): Promise<Uint8Array> {
  return argon2id({
    password,
    salt,
    iterations,
    memorySize,
    parallelism,
    hashLength: ARGON2_HASH_LENGTH,
    outputType: "binary",
  });
}

export async function createLocalPasswordCredential(password: string): Promise<LocalPasswordCredential> {
  const saltBytes = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(saltBytes);
  const hash = await deriveArgon2Hash(
    password,
    saltBytes,
    ARGON2_ITERATIONS,
    ARGON2_MEMORY_KIB,
    ARGON2_PARALLELISM,
  );
  return {
    algorithm: "argon2id",
    salt: toBase64(saltBytes),
    passwordHash: toBase64(hash),
    iterations: ARGON2_ITERATIONS,
    memorySize: ARGON2_MEMORY_KIB,
    parallelism: ARGON2_PARALLELISM,
  };
}

export async function verifyLocalPassword(
  password: string,
  credential: Pick<LocalPasswordCredential, "salt" | "passwordHash"> & {
    algorithm?: LocalPasswordAlgorithm;
    iterations?: number;
    memorySize?: number;
    parallelism?: number;
  },
): Promise<boolean> {
  try {
    const salt = fromBase64(credential.salt);
    const expected = fromBase64(credential.passwordHash);
    const actual =
      credential.algorithm === "argon2id"
        ? await deriveArgon2Hash(
            password,
            salt,
            credential.iterations ?? ARGON2_ITERATIONS,
            credential.memorySize ?? ARGON2_MEMORY_KIB,
            credential.parallelism ?? ARGON2_PARALLELISM,
          )
        : await derivePasswordHash(password, salt, credential.iterations ?? PBKDF2_ITERATIONS);
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function isLegacyPasswordCredential(credential: {
  algorithm?: LocalPasswordAlgorithm;
}): boolean {
  return credential.algorithm !== "argon2id";
}

export function findLocalAccount(accounts: LocalAccount[], email: string): LocalAccount | undefined {
  const normalized = normalizeLocalEmail(email);
  return accounts.find((account) => account.email === normalized);
}

export function defaultLocalAccountIterations(): number {
  return ARGON2_ITERATIONS;
}
