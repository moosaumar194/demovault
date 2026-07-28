const ROWS = 14;
const PER_ROW = 6;

/**
 * Full-screen diagonal watermark.
 *
 * Rendered in the parent document and layered *over* the demo iframe, never
 * inside it — markup injected into the iframe could be stripped by the demo's
 * own scripts, and a screenshot of the iframe alone would come out clean.
 *
 * `pointer-events-none` lets every click and scroll fall through, so the demo
 * underneath stays fully interactive.
 */
export default function Watermark({ clientName }: { clientName: string }) {
  const label = `CONFIDENTIAL — ${clientName}`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ zIndex: 99999 }}
    >
      <div
        className="absolute left-1/2 top-1/2 flex flex-col items-center justify-center gap-16"
        style={{
          width: "220vmax",
          height: "220vmax",
          transform: "translate(-50%, -50%) rotate(-45deg)",
          opacity: 0.12,
          // `difference` keeps the text legible over both a white hero section
          // and a dark one, which a flat colour at 12% opacity would not.
          mixBlendMode: "difference",
        }}
      >
        {Array.from({ length: ROWS }).map((_, row) => (
          <div key={row} className="flex shrink-0 gap-16 whitespace-nowrap">
            {Array.from({ length: PER_ROW }).map((_, col) => (
              <span
                key={col}
                className="select-none text-2xl font-black uppercase tracking-[0.2em] text-white sm:text-4xl"
              >
                {label}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
