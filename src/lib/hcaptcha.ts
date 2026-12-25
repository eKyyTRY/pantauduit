export function hcaptchaSiteKey(): string {
  return (process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY ?? "").trim();
}

export function isHcaptchaEnabled(): boolean {
  return Boolean(hcaptchaSiteKey());
}
