import Link from "next/link";
import UploadForm from "./components/UploadForm";
import HowItWorks from "./components/HowItWorks";
import Pricing from "./components/Pricing";
import UserMenu from "./components/UserMenu";

export default function HomePage({
  searchParams,
}: {
  searchParams: { auth_error?: string };
}) {
  return (
    <main className="min-h-screen bg-slate-900">
      {/* Nav */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-6 py-6">
        <span className="text-lg font-bold tracking-tight text-white">
          Demo<span className="text-emerald-400">Vault</span>
        </span>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            Dashboard
          </Link>
          <UserMenu next="/" />
        </div>
      </header>

      {/* Sign-in failures land back here as a query param — usually a redirect
          URL that has not been whitelisted in the Supabase dashboard. */}
      {searchParams.auth_error && (
        <div className="mx-auto w-full max-w-2xl px-6 pt-2">
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            GitHub sign-in failed: {searchParams.auth_error}
          </p>
        </div>
      )}

      {/* Hero */}
      <section className="mx-auto w-full max-w-5xl px-6 pb-12 pt-10 text-center sm:pt-16">
        <span className="mb-6 inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium text-emerald-400">
          For freelance web developers
        </span>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
          Protect Your Website Demos From Theft
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-400">
          Stop emailing clients a folder of HTML they can walk away with. Send a
          watermarked link that expires on your schedule — and see every time
          they open it.
        </p>
      </section>

      {/* Upload form */}
      <section className="mx-auto w-full max-w-2xl px-6 pb-8">
        <UploadForm />
      </section>

      <Pricing />

      <HowItWorks />

      <footer className="border-t border-slate-800 px-6 py-8 text-center text-sm text-slate-600">
        DemoVault — your work, on your terms.
      </footer>
    </main>
  );
}
