export function AppIcon({ className = "size-10 rounded-xl", alt = "" }: { className?: string; alt?: string }) {
  return (
    <span className={`relative inline-block shrink-0 overflow-hidden bg-[#f3f9f7] ${className}`}>
      <img
        src="/fastpass_app_icon.jpeg"
        alt={alt}
        className="pointer-events-none absolute max-w-none select-none"
        style={{ width: "138.38%", height: "138.38%", left: "-19.19%", top: "-19.05%" }}
      />
    </span>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-xl bg-[#f2f8f4] px-2.5 py-1 shadow-lg shadow-emerald-500/15 ring-1 ring-white/20 ${className}`}
    >
      <span className="relative block h-8 aspect-[984/292] overflow-hidden">
        <img
          src="/fastpass_primary_logo.jpeg"
          alt="Fast Pass"
          className="pointer-events-none absolute max-w-none select-none"
          style={{ width: "139.84%", height: "263.01%", left: "-19.92%", top: "-81.51%" }}
        />
      </span>
    </span>
  );
}