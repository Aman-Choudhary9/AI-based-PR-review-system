import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  CodeXml,
  Sun,
  Moon,
  ArrowRight,
  GitPullRequest,
  LogOut,
  Trash2,
  Webhook,
  Plus,
  ShieldCheck,
  ChartNoAxesCombined,
  Play,
  GitBranch,
} from "lucide-react";
import "./style.css";
async function api(path, body, method = body ? "POST" : "GET") {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && path === "dashboard") location.reload();
    throw Error(data?.error || "Request failed (" + r.status + ")");
  }
  return data;
}
function Brand() {
  return (
    <strong className="flex items-center gap-2 text-lg">
      <i>
        <CodeXml />
      </i>{" "}
      CodeReview <em>AI</em>
    </strong>
  );
}
function Auth({ oauth, act }) {
  const [signup, set] = useState(false);
  return (
    <main className="welcome grid md:grid-cols-2 items-center gap-12">
      <section>
        <small>Pull request intelligence</small>
        <h1>
          Ship code with
          <br />
          <em>confidence.</em>
        </h1>
        <p>
          Catch bugs, understand risk and track code quality across your GitHub
          repositories.
        </p>
        <div className="sample">
          <div className="flex items-center gap-2">
            <GitPullRequest /> #42 · Update profile view{" "}
            <span className="ml-auto">Example</span>
          </div>
          <pre>+ panel.innerHTML = user.bio</pre>
          <b>Security · High</b>
          <p>Use textContent to display untrusted text safely.</p>
        </div>
      </section>
      <form
        className="card auth"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          act(async () => {
            await api("auth/" + (signup ? "register" : "login"), data);
            location.reload();
          });
        }}
      >
        <h2>{signup ? "Create account" : "Welcome back"}</h2>
        <p>
          {signup
            ? "Start your first code review."
            : "Sign in to your review workspace."}
        </p>
        <label>
          Email address
          <input
            name="email"
            type="email"
            placeholder="you@company.com"
            required
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            minLength="10"
            placeholder="At least 10 characters"
            required
          />
        </label>
        <button className="primary w-full">
          {signup ? "Create account" : "Sign in"}
          <ArrowRight />
        </button>
        {oauth && (
          <a className="button mt-3" href="/api/auth/github">
            Continue with GitHub
          </a>
        )}
        <button
          type="button"
          className="link w-full mt-4"
          onClick={() => set(!signup)}
        >
          {signup
            ? "Already registered? Sign in"
            : "New here? Create an account"}
        </button>
      </form>
    </main>
  );
}
function Report({ item }) {
  if (!item)
    return (
      <article className="card text-center py-16">
        <GitPullRequest className="mx-auto mb-4" />
        <h2>No reviews yet</h2>
        <p>Run a sample or choose a public repository to begin.</p>
      </article>
    );
  return (
    <article className="card">
      <div className="flex justify-between gap-3">
        <div>
          <small>Review details</small>
          <h2>
            {item.repo} #{item.number}
          </h2>
          <p>
            {item.engine || item.status} · {item.sha?.slice(0, 7)}
          </p>
        </div>
        <strong className="score">{item.score ?? "–"}</strong>
      </div>
      <p className="my-5">{item.summary || "Waiting for the review worker…"}</p>
      {item.findings.map((f) => (
        <section className="finding" key={f._id}>
          <span className={f.severity}>
            {f.severity} · {f.category}
          </span>
          <code>{f.file}</code>
          <h3>{f.message}</h3>
          <p>{f.suggestion}</p>
        </section>
      ))}
    </article>
  );
}
function Dashboard({ user, oauth, act }) {
  const [data, set] = useState(null),
    [selected, select] = useState(""),
    [repo, pick] = useState(""),
    [hook, show] = useState(null);
  const refresh = async () => set(await api("dashboard"));
  useEffect(() => {
    act(refresh);
    const timer = setInterval(() => act(refresh), 5000);
    return () => clearInterval(timer);
  }, []);
  if (!data) return <main>Loading reviews…</main>;
  const { repos, reviews } = data;
  const current = repos.find((r) => r._id === repo) || repos[0];
  const path = "repos/" + current?._id;
  const done = reviews.filter((r) => r.status === "complete");
  const stats = [
    [GitPullRequest, "Reviews", reviews.length],
    [
      ChartNoAxesCombined,
      "Average score",
      done.length
        ? Math.round(done.reduce((n, r) => n + r.score, 0) / done.length)
        : "–",
    ],
    [
      ShieldCheck,
      "High risk findings",
      done.flatMap((r) => r.findings).filter((f) => f.severity === "high")
        .length,
    ],
  ];
  function run(route, body) {
    act(async () => {
      const result = await api(route, body);
      select(result._id);
      await refresh();
    });
  }
  return (
    <main>
      <div className="flex justify-between items-center flex-wrap gap-3 mb-6">
        <div>
          <small>Workspace / Last 100 reviews</small>
          <h2 className="text-3xl">Overview</h2>
        </div>
        <div className="flex gap-2 flex-wrap">
          {oauth && !user.login && (
            <a className="button" href="/api/auth/github">
              Link GitHub
            </a>
          )}
          <button onClick={() => run("demo", {})}>
            <Play /> Run sample
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {stats.map(([Icon, title, value]) => (
          <div className="card stat" key={title}>
            <Icon />
            <p>{title}</p>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="card my-5">
        <div className="flex gap-4 flex-wrap items-center justify-between">
          <h3 className="flex gap-2">
            <GitBranch />
            Public repositories
          </h3>
          <form
            className="flex gap-2 grow max-w-md"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              act(async () => {
                const r = await api("repos", { name: form.repo.value.trim() });
                pick(r._id);
                show(null);
                form.reset();
                await refresh();
              });
            }}
          >
            <input
              name="repo"
              aria-label="Public repository"
              placeholder="owner/repository"
              required
            />
            <button className="shrink-0">
              <Plus />
              Add
            </button>
          </form>
        </div>
        {current && (
          <form
            className="flex flex-wrap gap-2 mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(path + "/reviews", {
                number: Number(e.currentTarget.pr.value),
              });
            }}
          >
            <select
              aria-label="Repository"
              className="grow"
              value={current._id}
              onChange={(e) => {
                pick(e.target.value);
                show(null);
              }}
            >
              {repos.map((r) => (
                <option value={r._id} key={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Webhook settings"
              onClick={() =>
                act(async () => show(hook ? null : await api(path + "/hook")))
              }
            >
              <Webhook />
            </button>
            <button
              type="button"
              aria-label="Remove repository"
              onClick={() => {
                if (
                  confirm(
                    "Disconnect " + current.name + "? History will remain.",
                  )
                )
                  act(async () => {
                    await api(path, undefined, "DELETE");
                    show(null);
                    await refresh();
                  });
              }}
            >
              <Trash2 />
            </button>
            <input
              aria-label="Pull request number"
              className="max-w-32"
              type="number"
              name="pr"
              min="1"
              placeholder="PR #"
              required
            />
            <button className="primary">
              Review PR
              <ArrowRight />
            </button>
          </form>
        )}
        {hook && (
          <div className="mt-4">
            <p>GitHub webhook · application/json · Pull requests only</p>
            <code>{hook.url}</code>
            <p>Secret</p>
            <code>{hook.secret}</code>
          </div>
        )}
      </section>
      <div className="grid md:grid-cols-[2fr_3fr] gap-5 items-start">
        <section className="card">
          <h3>Review history</h3>
          {!reviews.length && (
            <p className="mt-3">Your runs will appear here.</p>
          )}
          <div className="max-h-[600px] overflow-auto">
            {reviews.map((r) => (
              <button
                key={r._id}
                className={
                  "row " +
                  ((selected || reviews[0]._id) === r._id ? "active" : "")
                }
                onClick={() => select(r._id)}
              >
                <div>
                  {r.repo} #{r.number}
                  <p>
                    {new Date(r.createdAt).toLocaleString()} · {r.status}
                  </p>
                </div>
                <em>{r.score}</em>
              </button>
            ))}
          </div>
        </section>
        <Report item={reviews.find((r) => r._id === selected) || reviews[0]} />
      </div>
    </main>
  );
}
function initialTheme() {
  try {
    return localStorage.getItem("theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function App() {
  const [theme, toggle] = useState(initialTheme),
    [info, set] = useState(null),
    [error, warn] = useState("");
  async function act(fn) {
    try {
      await fn();
    } catch (e) {
      warn(e.message);
    }
  }
  useEffect(() => {
    act(async () => set(await api("me")));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("theme", theme);
    } catch {
      // Embedded browsers can deny storage. Keep the theme for this visit.
    }
  }, [theme]);
  return (
    <>
      <header>
        <nav className="flex items-center gap-3">
          <Brand />
          <div className="grow" />
          <p className="hidden sm:block">
            {info?.user?.login || info?.user?.email}
          </p>
          <button
            aria-label="Switch theme"
            onClick={() => toggle(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
          {info?.user && (
            <button
              aria-label="Sign out"
              onClick={() =>
                act(async () => {
                  await api("logout", {});
                  location.reload();
                })
              }
            >
              <LogOut />
            </button>
          )}
        </nav>
      </header>
      {error && (
        <button role="alert" className="toast" onClick={() => warn("")}>
          {error} ×
        </button>
      )}
      {info &&
        (info.user ? (
          <Dashboard {...info} act={act} />
        ) : (
          <Auth {...info} act={act} />
        ))}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
