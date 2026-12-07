import { Toast } from "../components/Toast";
import { useState, type FormEvent } from "react";
import { Brand } from "../components/Layout";
import { Icon } from "../components/Icon";
export function LoginPage({ login }: {
  login: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
    }
    catch (cause) {
      setError((cause as Error).message);
    }
    finally {
      setBusy(false);
    }
  }
  return (<main className="login-screen">


    <section className="login-form-area">


      <Brand />


      <form className="login-form" onSubmit={submit}>
        <span className="eyebrow">PRIVATE CLOUD</span>
        <h1>Welcome back.</h1>
        <label>Email address<input type="email" autoComplete="username" placeholder="email@example.com" required value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" placeholder="Enter your password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
        {error && <Toast kind="error" message={error} onDismiss={() => setError("")} />}
        <button className="button primary login-submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
          <Icon name="arrow" />
        </button>
        <small>Need an account? Contact your workspace administrator.</small>
      </form>
    </section>


    <div className="login-art" aria-hidden="true">

      <span className="abstract-shape shape-one" />

      <span className="abstract-shape shape-two" />

      <span className="abstract-shape shape-three" />

      <span className="abstract-shape shape-four" />

      <span className="abstract-shape shape-five" />

    </div>

  </main>);
}
