// CloudSync sign-in and authentication form.
import { useState, type FormEvent } from "react";
import { Brand } from "../components/Layout";
import { Icon } from "../components/Icon";
import { ThemeSwitch } from "../components/ThemeSwitch";
import { Toast } from "../components/Toast";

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
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <div className="login-theme"><ThemeSwitch /></div>
      <div className="login-art" aria-hidden="true">
        <div className="transfer-orbit orbit-outer" />
        <div className="transfer-orbit orbit-inner" />
        <div className="transfer-symbol symbol-cloud"><Icon name="cloudsync" size={180} /></div>
      </div>

      <section className="login-form-area" aria-label="CloudSync sign in">
        <Brand heading />
        <p className="login-intro">Your files, connected.</p>

        <form className="login-form" onSubmit={submit}>
          <h2>Sign in to your workspace</h2>
          <label>
            Email address
            <input type="email" autoComplete="username" placeholder="you@example.com" required
              value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" placeholder="Enter your password" required
              value={password} onChange={event => setPassword(event.target.value)} />
          </label>
          {error && <Toast kind="error" message={error} onDismiss={() => setError("")} />}
          <button className="button primary login-submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <Icon name="arrow" />
          </button>
          <small>Need an account? Contact administrator.</small>
        </form>
      </section>
    </main>
  );
}
