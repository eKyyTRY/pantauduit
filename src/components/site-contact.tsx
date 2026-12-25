import { ArrowUpRight, Mail, MapPin, Megaphone, MessageCircle, Send } from "lucide-react";

export const CONTACT = {
  location: "Kabupaten Ngawi, Jawa Timur, Indonesia",
  whatsappDisplay: "0877-8062-4708",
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
        <div className="landing-heading" data-reveal="0">
          <span className="section-eyebrow">Kontak &amp; bantuan</span>
          <h2>Ada kendala? Tim kami siap bantu.</h2>
          <p>
            Pilih saluran yang paling nyaman untuk kendala akun, pembayaran, atau pertanyaan seputar fitur PantauDuit.
          </p>
        </div>

        <div className="contact-grid">
          <a
            href={CONTACT.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="contact-primary landing-tile"
            data-reveal="0"
          >
            <div className="contact-primary-top">
              <span className="contact-icon contact-icon-primary" aria-hidden="true">
                <MessageCircle className="size-6" />
              </span>
              <span className="contact-tag">Chat langsung</span>
            </div>
            <div className="space-y-2">
              <p className="contact-label">WhatsApp</p>
              <p className="contact-primary-value">{CONTACT.whatsappDisplay}</p>
              <p className="contact-desc">
                Jelaskan kendala yang kamu alami, sertakan email akun bila perlu. Kamu juga bisa mengirim tangkapan
                layar lewat chat.
              </p>
            </div>
            <span className="contact-action">
              Hubungi via WhatsApp
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </span>
          </a>

          <div className="contact-list">
            <a
              href={CONTACT.telegramSupportHref}
              target="_blank"
              rel="noopener noreferrer"
              className="contact-card landing-tile"
              data-reveal="1"
            >
              <span className="contact-icon contact-icon-blue" aria-hidden="true">
                <Send className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="contact-label">Telegram Support</span>
                <span className="contact-value">{CONTACT.telegramSupport}</span>
                <span className="contact-hint">Chat langsung dengan tim dukungan PantauDuit.</span>
              </span>
              <ArrowUpRight className="contact-arrow size-4" aria-hidden="true" />
            </a>

            <a href={CONTACT.emailHref} className="contact-card landing-tile" data-reveal="2">
              <span className="contact-icon contact-icon-violet" aria-hidden="true">
                <Mail className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="contact-label">Email</span>
                <span className="contact-value break-all">{CONTACT.email}</span>
                <span className="contact-hint">Kirim detail kendala atau lampiran dokumen.</span>
              </span>
              <ArrowUpRight className="contact-arrow size-4" aria-hidden="true" />
            </a>

            <div className="contact-card contact-card-static" data-reveal="3">
              <span className="contact-icon contact-icon-amber" aria-hidden="true">
                <MapPin className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="contact-label">Lokasi</span>
                <span className="contact-value">{CONTACT.location}</span>
                <span className="contact-hint">Layanan daring untuk pengguna di seluruh Indonesia.</span>
              </span>
            </div>
          </div>
        </div>

        <a
          href={CONTACT.channelHref}
          target="_blank"
          rel="noopener noreferrer"
          className="contact-channel landing-tile"
          data-reveal="0"
        >
          <span className="contact-icon contact-icon-primary" aria-hidden="true">
            <Megaphone className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="contact-label">Channel Telegram · info resmi</span>
            <span className="contact-value">{CONTACT.channel}</span>
            <span className="contact-hint">
              Pengumuman fitur baru, jadwal pemeliharaan, dan informasi penting lainnya.
            </span>
          </span>
          <span className="contact-action contact-action-compact">
            Ikuti channel
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </a>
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
        WhatsApp {CONTACT.whatsappDisplay}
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
      <p className="leading-relaxed text-muted-foreground">{CONTACT.location}</p>
    </div>
  );
}
