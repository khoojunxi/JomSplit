import CreateRoom from "@/components/CreateRoom";

const STEPS = [
  { icon: "🔗", title: "Make a room, drop the link", body: "Share it in your WhatsApp group. Friends tap their name. No sign-up, no app." },
  { icon: "🧾", title: "Snap the receipt", body: "Everyone taps what they ate. SST and service charge are split fairly, to the sen." },
  { icon: "📲", title: "Pay with DuitNow / TNG", body: "See who pays whom (fewest transfers), scan their QR, done." },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center gap-2 px-4 py-5 sm:px-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-lg font-bold text-white">K</span>
        <span className="text-2xl font-bold tracking-tight text-teal-950">KiraKira</span>
      </header>

      {/* Phones: headline → form → how it works. Desktop: text on the left, form on the right. */}
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 pb-12 sm:px-6 md:grid-cols-2 md:gap-x-10 md:pt-6">
        <section className="md:col-start-1">
          <p className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-sm font-semibold text-teal-800">For mamak, supper and trips</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight text-teal-950 sm:text-5xl">
            Split the bill fairly. <span className="text-amber-600">No drama lah.</span>
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-teal-900/80">
            Snap the receipt, everyone taps what they had, and KiraKira works out who pays what. SST and service charge
            included, down to the last sen.
          </p>
        </section>

        <section aria-label="Create a room" className="md:col-start-2 md:row-span-2 md:row-start-1">
          <CreateRoom />
          <p className="mt-4 text-center text-sm text-teal-900/60">
            No sign-up. We never ask for your IC, card number or bank password.
          </p>
        </section>

        <section className="md:col-start-1" aria-label="How it works">
          <ol className="grid gap-4">
            {STEPS.map((s) => (
              <li key={s.title} className="flex gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm" aria-hidden="true">
                  {s.icon}
                </span>
                <span>
                  <span className="block text-lg font-semibold text-teal-950">{s.title}</span>
                  <span className="block text-base text-teal-900/75">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
