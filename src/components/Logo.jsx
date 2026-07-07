// Brand mark — two variants live in public/:
//   • /logo.png        — black-ink "9278" with sky+teal accents. Reads on
//                        LIGHT backgrounds (default light theme, white cards).
//   • /whitetheme.png  — white-ink "9278" with sky accents. Reads on DARK or
//                        COLOURED backgrounds (dark mode, coloured brand
//                        panels like the Signin gradient side).
// Both are referenced verbatim — Tailwind's `dark:` variant flips between
// them automatically based on the document's `.dark` class, AND the
// explicit `white` prop forces the coloured-background asset for the
// Signin auth-brand panel where the surface is already coloured even in
// light mode.
export default function Logo({ size = 'md', white = false, showWordmark = true }) {
  // `size` accepts a keyword (sm/md/lg) or a literal pixel height — pass a
  // number for in-between sizes like 50px.
  const h = typeof size === 'number'
    ? size
    : size === 'lg' ? 60 : size === 'sm' ? 32 : 44;
  const sub = size === 'lg' ? 'text-[11px]' : size === 'sm' ? 'text-[8px]' : 'text-[10px]';

  return (
    <div className="flex items-center gap-3 select-none">
      {white ? (
        <img src="/whitetheme.png" alt="9278.io" draggable={false}
             style={{ height: h, width: 'auto', display: 'block' }} />
      ) : (
        <>
          {/* Light theme: black mark. Dark theme: hide and swap to the white one. */}
          <img src="/logo.png" alt="9278.io" draggable={false}
               className="block dark:hidden"
               style={{ height: h, width: 'auto' }} />
          <img src="/whitetheme.png" alt="9278.io" draggable={false}
               className="hidden dark:block"
               style={{ height: h, width: 'auto' }} />
        </>
      )}
      {showWordmark && (
        <div className={`hidden sm:block leading-tight uppercase tracking-[0.22em] font-semibold ${sub} ${white ? 'text-white/85' : 'text-mute'}`}>
          Voice Agent Portal
        </div>
      )}
    </div>
  );
}
