import { useState, type ReactNode } from "react"
import { ArrowRight } from "lucide-react"
import PasswordField from "../../components/PasswordField/PasswordField"
import Skyline from "../../assets/images/Skyline"
import "./Login.css"

type Props = {
  brand: ReactNode
  children?: ReactNode
  error: string
  notice: string
  onForgot: () => void
  onLogin: (username: string, password: string) => Promise<void>
}

export default function Login({ brand, children, error, notice, onForgot, onLogin }: Props) {
  const [busy, setBusy] = useState(false)
  return (
    <main className="login">
      <section className="cover">
        {brand}
        <div>
          <small>FACILITY TEAM</small>
          <h1>
            Maintenance
            <br />
            requests
          </h1>
        </div>
        <Skyline />
      </section>
      <section className="sign">
        {children ?? (
          <form
            onSubmit={async (event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              setBusy(true)
              try {
                await onLogin(String(data.get("username")), String(data.get("password")))
              } finally {
                setBusy(false)
              }
            }}
          >
            <h2>Manager sign in</h2>
            <p>{notice || "Use your facility manager account. Tenants sign in on mobile."}</p>
            <label>
              Username
              <input name="username" autoComplete="username" required maxLength={80} />
            </label>
            <PasswordField label="Password" name="password" />
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
              <ArrowRight size={18} />
            </button>
            <button className="quiet" type="button" disabled={busy} onClick={() => onForgot()}>
              Forgot password?
            </button>
            {import.meta.env.DEV && (
              <small>Local setup · In the backend terminal, run <code>python manager.py create</code> for a new manager or <code>python manager.py reset</code> for manager1.</small>
            )}
          </form>
        )}
      </section>
    </main>
  )
}
