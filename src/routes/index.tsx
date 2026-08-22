import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Upload, Sparkles, Store, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import logoAsset from "@/assets/aliclean-logo.png";
import { optimizeTitle } from "@/lib/titleProcessor";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AliClean — Turn AliExpress Chaos into Google-Ready Listings" },
      {
        name: "description",
        content: "Automated AI title cleaning and bulk optimization for Shopify and Google Merchant Center.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session } = useAuth();
  const ctaHref = session ? "/dashboard" : "/login";

  const [raw, setRaw] = useState(
    "🔥HOT SALE 2024🔥 New Fashion Women Summer Dress Casual Loose Cotton Beach Dresses Free Shipping",
  );
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const MONTHLY_LIMIT = 5;
  const currentMonthKey = () => {
    const d = new Date();
    return `aliclean_preview_${d.getFullYear()}_${d.getMonth() + 1}`;
  };
  const readUsage = () => {
    if (typeof window === "undefined") return 0;
    return parseInt(window.localStorage.getItem(currentMonthKey()) || "0", 10) || 0;
  };
  const [usage, setUsage] = useState(0);
  useEffect(() => {
    setUsage(readUsage());
  }, []);
  const remaining = Math.max(0, MONTHLY_LIMIT - usage);

  const handleClean = async () => {
    const input = raw.trim();
    if (!input) return;
    const current = readUsage();
    if (current >= MONTHLY_LIMIT) {
      setError(`Monthly free limit reached (${MONTHLY_LIMIT}/month). Sign up to clean more titles.`);
      setUsage(current);
      return;
    }
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const result = await optimizeTitle(input);
      setPreview(result.aiPolished || result.regexCleaned);
      if (result.aiError && !result.aiPolished) setError(result.aiError);
      const next = current + 1;
      window.localStorage.setItem(currentMonthKey(), String(next));
      setUsage(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to clean title.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <img src={logoAsset} alt="AliClean" className="h-9 w-9 rounded-lg" />
            <span className="text-base font-semibold tracking-tight">AliClean</span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm text-slate-600 md:flex">
            <a href="#how" className="hover:text-slate-900">
              How it works
            </a>
            <a href="#try" className="hover:text-slate-900">
              Live demo
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              Pricing
            </a>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Link
                to="/dashboard"
                className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 sm:inline-flex"
                >
                  Sign in
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-130 bg-linear-to-b from-blue-50/70 via-white to-white"
          aria-hidden
        />
        <div className="mx-auto max-w-5xl px-4 py-20 text-center sm:px-6 sm:py-28">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/60 px-3 py-1 text-xs font-semibold text-emerald-700 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />✨ 3-Day Free Trial — No Credit
            Card Required
          </div>
          <h1 className="mx-auto mt-6 max-w-4xl font-display text-4xl leading-[1.08] tracking-tight text-slate-900 sm:text-5xl md:text-6xl lg:text-7xl">
            Turn Messy Supplier Titles Into <span className="text-blue-900">Clean, High-Converting Listings</span>{" "}
            Instantly.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Built for <span className="font-semibold text-slate-900">Shopify</span>,{" "}
            <span className="font-semibold text-slate-900">WooCommerce</span>, and e-commerce sellers. Stop wasting
            hours manually editing keyword-stuffed supplier CSVs. Let AI format your product catalog for search
            compliance and higher sales.
          </p>
          <div className="mt-9 flex flex-col justify-center items-center gap-3 sm:flex-row">
            <Link
              to={ctaHref}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-900/20 transition hover:bg-blue-800 hover:shadow-blue-900/30"
            >
              Start 3 Days Free <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#try"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Test live demo
            </a>
          </div>
          <p className="mt-4 text-xs font-medium text-slate-500">
            Try all Pro features free for 3 days. Cancel anytime.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3 text-xs font-medium">
            {[
              { icon: "🛍️", label: "Shopify Ready" },
              { icon: "🛒", label: "WooCommerce Compatible" },
              { icon: "⚡", label: "Bulk CSV Support" },
            ].map((badge) => (
              <div
                key={badge.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-slate-700 shadow-sm"
              >
                <span aria-hidden>{badge.icon}</span>
                {badge.label}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live preview */}
      <section id="try" className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-900">
            <Sparkles className="h-4 w-4" /> Live preview
          </div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Paste a raw AliExpress title</h2>
          <p className="mt-1 text-sm text-slate-500">See exactly how AliClean strips the noise in one click.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder="🔥HOT SALE🔥 Amazing product free shipping…"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-900/10"
            />
            <button
              onClick={handleClean}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? "Cleaning…" : "Clean"}
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {remaining} of {MONTHLY_LIMIT} free cleans left this month. Resets on the 1st.
          </p>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          {preview && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Original</p>
                <p className="mt-1.5 text-sm text-slate-700">{raw}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Cleaned</p>
                <p className="mt-1.5 text-sm font-medium text-slate-900">{preview}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-slate-200 bg-slate-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-900">How it works</p>
            <h2 className="mt-3 font-display text-4xl text-slate-900 sm:text-5xl">
              From messy CSV to store-ready in 3 steps.
            </h2>
          </div>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Upload,
                step: "1",
                title: "Upload CSV",
                desc: "Drop your AliExpress export. We auto-detect the product title column — no mapping needed.",
              },
              {
                icon: Sparkles,
                step: "2",
                title: "AI Optimization",
                desc: "Regex strips spam, then AI polishes each title for readability, SEO, and merchant policy.",
              },
              {
                icon: Store,
                step: "3",
                title: "Export for Shopify",
                desc: "Download clean titles as CSV, PDF or Docs — ready for Shopify and Google Merchant Center.",
              },
            ].map((s) => (
              <div
                key={s.title}
                className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-900 text-white">
                    <s.icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-400">STEP {s.step}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-14 text-center">
            <Link
              to={ctaHref}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
            >
              Start cleaning now <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="bg-white px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-900">Pricing</p>
            <h2 className="mt-3 font-display text-4xl text-slate-900 sm:text-5xl">Simple, transparent plans.</h2>
            <p className="mt-4 text-sm text-slate-600">Pay for what you need. Upgrade or downgrade anytime.</p>
          </div>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {[
              {
                name: "Starter",
                price: "$12",
                features: ["Up to 1000 Products", "Bulk CSV upload", "CSV & XML export"],
                highlight: false,
              },
              {
                name: "Pro",
                price: "$29",
                features: ["Up to 5000 Products", "Bulk CSV upload", "CSV & XML export"],
                highlight: true,
              },
              {
                name: "Premium",
                price: "$69",
                features: ["Up to 20,000 Products", "Bulk CSV upload", "CSV & XML export"],
                highlight: false,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-2xl border p-7 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                  plan.highlight ? "border-blue-900 bg-blue-900 text-white" : "border-slate-200 bg-white text-slate-900"
                }`}
              >
                {plan.highlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Most Popular
                  </span>
                )}
                <p
                  className={`text-sm font-semibold uppercase tracking-wider ${plan.highlight ? "text-blue-200" : "text-blue-900"}`}
                >
                  {plan.name}
                </p>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-4xl font-bold">{plan.price}</span>
                  <span className={`text-sm ${plan.highlight ? "text-blue-200" : "text-slate-500"}`}>/month</span>
                </div>

                <ul className="mt-6 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${plan.highlight ? "text-emerald-400" : "text-emerald-500"}`}
                      />
                      <span className={plan.highlight ? "text-blue-50" : "text-slate-700"}>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  to={ctaHref}
                  className={`mt-8 block w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold transition ${
                    plan.highlight
                      ? "bg-white text-blue-900 hover:bg-blue-50"
                      : "bg-blue-900 text-white hover:bg-blue-800"
                  }`}
                >
                  Get Started
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <img src={logoAsset} alt="AliClean" className="h-6 w-6 rounded" />
            <span>© {new Date().getFullYear()} AliClean</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/terms" className="hover:text-slate-900">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-slate-900">
              Privacy
            </Link>
            <Link to="/refund" className="hover:text-slate-900">
              Refunds
            </Link>
            <Link to="/login" className="hover:text-slate-900">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
