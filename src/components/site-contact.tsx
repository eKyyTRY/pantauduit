import { ArrowUpRight, MapPin, MessageCircle, Phone, Send } from "lucide-react";

export const CONTACT = {
  location: "Kabupaten Ngawi, Jawa Timur, Indonesia",
  phoneDisplay: "0877-8062-4708",
  phoneHref: "tel:+6287780624708",
  whatsappHref: "https://wa.me/6287780624708",
  telegramSupport: "@pantauduitsupport",
  telegramSupportHref: "https://t.me/pantauduitsupport",
  email: "support@pantauduit.web.id",
  emailHref: "mailto:support@pantauduit.web.id",
  channel: "@pantauduit",
  channelHref: "https://t.me/pantauduit",
} as const;

export function ContactSection() {
  return (
    <section id="kontak" className="landing-section">
      <div className="landing-wrap">
        <div className="contact-panel" data-reveal="0">
          <div className="contact-panel-copy">
            <span className="section-eyebrow">Kontak &amp; bantuan</span>
            <h2>Ada kendala? Tim kami siap membantu.</h2>
            <p>
              Hubungi tim PantauDuit untuk kendala akun, pembayaran, atau pertanyaan seputar fitur. Pilih saluran yang
              paling nyaman untukmu.
            </p>
            <a href={CONTACT.phoneHref} className="contact-phone">
              <Phone className="size-4" aria-hidden="true" />
              <span className="contact-phone-label">Telepon / WhatsApp</span>
              <span className="contact-phone-value">{CONTACT.phoneDisplay}</span>
            </a>
          </div>

          <div className="contact-actions">
            <a
              href={CONTACT.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="contact-btn contact-btn-primary"
            >
              <MessageCircle className="size-5" aria-hidden="true" />
              Chat via WhatsApp
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
            <a
              href={CONTACT.telegramSupportHref}
              target="_blank"
              rel="noopener noreferrer"
              className="contact-btn contact-btn-ghost"
            >
              <Send className="size-5" aria-hidden="true" />
              Telegram Support
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FooterContactColumn() {
  return (
    <div className="space-y-2.5 text-xs">
      <p className="font-semibold text-ink">Kontak</p>
      <a
        href={CONTACT.whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-muted-foreground transition-colors hover:text-ink"
      >
        Chat via WhatsApp
      </a>
      <a
        href={CONTACT.telegramSupportHref}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-muted-foreground transition-colors hover:text-ink"
      >
        Telegram {CONTACT.telegramSupport}
      </a>
      <a href={CONTACT.emailHref} className="block break-all text-muted-foreground transition-colors hover:text-ink">
        {CONTACT.email}
      </a>
      <a
        href={CONTACT.channelHref}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-muted-foreground transition-colors hover:text-ink"
      >
        Channel {CONTACT.channel}
      </a>
      <p className="flex items-start gap-1.5 leading-relaxed text-muted-foreground">
        <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {CONTACT.location}
      </p>
    </div>
  );
}
