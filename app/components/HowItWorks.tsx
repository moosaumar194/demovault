const STEPS = [
  {
    title: "Paste your demo",
    body: "Drop in your HTML or upload the file. Nothing is written to disk — the markup lives in your database, not in a folder your client can browse.",
  },
  {
    title: "Set the terms",
    body: "Name the client, pick how long the link stays alive, and add a password if the work is sensitive. Expired links stop resolving on their own.",
  },
  {
    title: "Send one link",
    body: "Your client opens a watermarked, full-screen preview with their name across it. Right click, text selection, and the usual save shortcuts are disabled.",
  },
  {
    title: "Watch the views",
    body: "The dashboard tracks how many times each demo was opened, so you know whether the invoice conversation is worth having yet.",
  },
];

export default function HowItWorks() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-20">
      <h2 className="mb-3 text-center text-3xl font-bold tracking-tight sm:text-4xl">
        How it works
      </h2>
      <p className="mx-auto mb-12 max-w-2xl text-center text-slate-400">
        Four steps between finishing a build and safely putting it in front of
        someone who has not paid yet.
      </p>

      <ol className="grid gap-6 sm:grid-cols-2">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6"
          >
            <span className="mb-4 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 font-semibold text-emerald-400">
              {index + 1}
            </span>
            <h3 className="mb-2 text-lg font-semibold text-white">
              {step.title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">{step.body}</p>
          </li>
        ))}
      </ol>

      <p className="mx-auto mt-10 max-w-2xl rounded-xl border border-slate-800 bg-slate-900/40 px-5 py-4 text-center text-xs leading-relaxed text-slate-500">
        <strong className="text-slate-400">Worth being honest about:</strong>{" "}
        these are deterrents aimed at non-technical clients, not encryption.
        Anyone comfortable with browser developer tools can still reach the
        markup. Watermarks and expiry are what make casual reuse awkward and
        traceable.
      </p>
    </section>
  );
}
