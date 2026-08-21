import { getApiBaseUrl, getApiHealth } from "@/lib/api";

export default async function Home() {
  let healthMessage = "API indisponível";
  let healthOk = false;

  try {
    const health = await getApiHealth();
    healthOk = health.status === "UP";
    healthMessage = `${health.service} · ${health.status}`;
  } catch {
    healthOk = false;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm uppercase tracking-[0.2em] text-zinc-500">
        Acolher TEA
      </p>
      <h1 className="text-4xl font-semibold tracking-tight text-zinc-900">
        Web Physician
      </h1>
      <p className="max-w-xl text-lg text-zinc-600">
        Base Next.js pronta para consumir a API Spring Boot compartilhada com o
        app mobile.
      </p>
      <div className="space-y-2 text-sm text-zinc-700">
        <p>
          API base: <code className="rounded bg-zinc-100 px-1.5 py-0.5">{getApiBaseUrl()}</code>
        </p>
        <p>
          Health:{" "}
          <span className={healthOk ? "text-emerald-700" : "text-rose-700"}>
            {healthMessage}
          </span>
        </p>
      </div>
    </main>
  );
}
