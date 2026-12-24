import { cn } from "@/lib/utils";

export function LogoMark({ className, shine = false }: { className?: string; shine?: boolean }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-9 shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pd-logo-main" x1="6" y1="15" x2="43" y2="43" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3BE6A8" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id="pd-logo-flap" x1="8" y1="8" x2="42" y2="16" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6AF2C4" />
          <stop offset="1" stopColor="#21CE95" />
        </linearGradient>
        <linearGradient id="pd-logo-clasp" x1="31" y1="22" x2="45" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8CF7D3" />
          <stop offset="1" stopColor="#3BE6A8" />
        </linearGradient>
        {shine ? (
          <>
            <linearGradient id="pd-logo-shine" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="0.38" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.9" />
              <stop offset="0.58" stopColor="#D9FFF3" stopOpacity="0.55" />
              <stop offset="0.7" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <clipPath id="pd-logo-clip">
              <path d="M8 14.5V10a2 2 0 0 1 2-2h20.7c.67 0 1.32.23 1.84.64L42 16H10a2 2 0 0 1-2-1.5Z" />
              <rect x="5" y="15" width="38" height="28" rx="6" />
              <rect x="30.5" y="22" width="14.5" height="11" rx="5.5" />
              <circle cx="38" cy="27.5" r="2.3" />
            </clipPath>
          </>
        ) : null}
      </defs>
      <path
        d="M8 14.5V10a2 2 0 0 1 2-2h20.7c.67 0 1.32.23 1.84.64L42 16H10a2 2 0 0 1-2-1.5Z"
        fill="url(#pd-logo-flap)"
      />
      <path d="M17.5 12.3h17.9L29.6 8.4H19.5l-2 3.9Z" fill="#0E9F6E" fillOpacity="0.45" />
      <rect x="5" y="15" width="38" height="28" rx="6" fill="url(#pd-logo-main)" />
      <path d="M5 21.5 21 29.5 5 39.5V21.5Z" fill="#FFFFFF" fillOpacity="0.09" />
      <path d="M43 23 25 33l18 9V23Z" fill="#052E20" fillOpacity="0.14" />
      <path d="M9 16.8h29" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.1" strokeLinecap="round" />
      <rect x="30.5" y="22" width="14.5" height="11" rx="5.5" fill="url(#pd-logo-clasp)" />
      <circle cx="38" cy="27.5" r="2.3" fill="#0A231B" />
      {shine ? (
        <g clipPath="url(#pd-logo-clip)">
          <rect className="logo-shine-sweep" x="-18" y="0" width="16" height="48" fill="url(#pd-logo-shine)" />
        </g>
      ) : null}
    </svg>
  );
}

export function LogoWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-lg font-extrabold tracking-tight text-ink", className)}>
      Pantau<span className="text-primary">Duit</span>
    </span>
  );
}

export function Logo({
  className,
  markClassName,
  wordmarkClassName,
}: {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={markClassName} />
      <LogoWordmark className={wordmarkClassName} />
    </span>
  );
}
