export function LotusPilatesLogo({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Soft pastel mint aura */}
      <circle cx="32" cy="32" r="30" fill="#E8F4EC" stroke="#C8E3D2" strokeWidth="1.5" />
      {/* Left & right eucalyptus leaves */}
      <path
        d="M14 42C14 33 21 29 28 34C24 41 19 44 14 42Z"
        fill="#A3CEB4"
        opacity="0.85"
      />
      <path
        d="M50 42C50 33 43 29 36 34C40 41 45 44 50 42Z"
        fill="#A3CEB4"
        opacity="0.85"
      />
      {/* Outer soft pink lotus petals */}
      <path
        d="M18 38C17 28 24 22 32 28C32 34 26 40 18 38Z"
        fill="#F6CAD8"
      />
      <path
        d="M46 38C47 28 40 22 32 28C32 34 38 40 46 38Z"
        fill="#F6CAD8"
      />
      {/* Center lotus petal (symbolizing spinal elongation & balance) */}
      <path
        d="M32 14C26 22 26 34 32 41C38 34 38 22 32 14Z"
        fill="#EEA5BD"
      />
      <path
        d="M32 18C29 24 29 33 32 39C35 33 35 24 32 18Z"
        fill="#FDF0F4"
        opacity="0.7"
      />
      {/* Pilates arc / Cadillac curve */}
      <path
        d="M17 47C25 43 39 43 47 47"
        stroke="#497F62"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BotanicalCorner({
  position = 'top-right',
  className = '',
}: {
  position?: 'top-right' | 'bottom-left';
  className?: string;
}) {
  const transform = position === 'bottom-left' ? 'rotate(180deg)' : undefined;
  return (
    <svg
      viewBox="0 0 180 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ transform }}
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      {/* Pastel green botanical stems & leaves */}
      <path
        d="M168 12C136 22 108 42 88 74"
        stroke="#85BE9D"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path
        d="M138 26C124 14 108 16 105 28C117 34 130 33 138 26Z"
        fill="#D2EADB"
        opacity="0.75"
      />
      <path
        d="M116 42C102 36 90 44 92 55C104 56 114 50 116 42Z"
        fill="#B0D8C0"
        opacity="0.65"
      />
      <path
        d="M144 40C156 44 162 56 152 64C142 58 140 48 144 40Z"
        fill="#D2EADB"
        opacity="0.7"
      />
      {/* Soft blush sakura/peony blossom */}
      <g opacity="0.82">
        <circle cx="148" cy="24" r="9" fill="#FBE2EA" />
        <circle cx="159" cy="30" r="8" fill="#F6CAD8" />
        <circle cx="154" cy="41" r="8" fill="#FBE2EA" />
        <circle cx="142" cy="39" r="8" fill="#F6CAD8" />
        <circle cx="139" cy="28" r="8" fill="#FDF0F4" />
        <circle cx="149" cy="33" r="4" fill="#E397B0" />
      </g>
      {/* Second tiny bud */}
      <g opacity="0.75">
        <circle cx="98" cy="68" r="5" fill="#FBE2EA" />
        <circle cx="105" cy="72" r="4.5" fill="#F6CAD8" />
        <circle cx="101" cy="77" r="4.5" fill="#FDF0F4" />
        <circle cx="101" cy="72" r="2.2" fill="#DF7D9E" />
      </g>
    </svg>
  );
}

export function FloralDivider({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-1" aria-hidden="true">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-blush-300/70 to-sage-300/70 dark:via-blush-800/40 dark:to-sage-800/40" />
      <div className="flex items-center gap-1.5 text-xs font-medium text-sage-700 dark:text-sage-300">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
          <circle cx="12" cy="7" r="3" fill="#F6CAD8" />
          <circle cx="16.5" cy="10.5" r="3" fill="#FBE2EA" />
          <circle cx="14.5" cy="15.5" r="3" fill="#F6CAD8" />
          <circle cx="9.5" cy="15.5" r="3" fill="#FBE2EA" />
          <circle cx="7.5" cy="10.5" r="3" fill="#F6CAD8" />
          <circle cx="12" cy="12" r="2" fill="#85BE9D" />
        </svg>
        {label && <span>{label}</span>}
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-blush-300/70 to-sage-300/70 dark:via-blush-800/40 dark:to-sage-800/40" />
    </div>
  );
}

export function WellnessStudioStrip() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-blush-200/80 bg-gradient-to-r from-blush-50 via-white to-sage-50 px-5 py-3.5 shadow-sm dark:border-sage-800/60 dark:from-slate-900 dark:via-slate-900 dark:to-sage-950/40">
      <BotanicalCorner
        position="top-right"
        className="absolute -right-2 -top-2 h-24 w-36 opacity-70"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-3 pr-16 sm:pr-28">
        <div className="flex items-center gap-3">
          <LotusPilatesLogo className="h-9 w-9 shrink-0" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sage-700 dark:text-sage-300">
              Pilates Cadillac Wellness &amp; Precision Studio
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Kontrol Napas • Stabilitas Core • Keselarasan Tulang Belakang • Roll Back · Leg
              Springs · Swan
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full border border-blush-200 bg-blush-100/80 px-2.5 py-0.5 text-[11px] font-medium text-blush-800 dark:border-blush-800/50 dark:bg-blush-950/50 dark:text-blush-200">
            Mindful Alignment
          </span>
          <span className="rounded-full border border-sage-200 bg-sage-100/80 px-2.5 py-0.5 text-[11px] font-medium text-sage-800 dark:border-sage-800/50 dark:bg-sage-950/50 dark:text-sage-200">
            Core Stability
          </span>
        </div>
      </div>
    </div>
  );
}
