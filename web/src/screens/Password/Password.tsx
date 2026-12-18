import "./Password.css"
import PasswordField from "../../components/PasswordField/PasswordField"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createApi, message } from "../../../../shared/services/axiosService"

export default function Password({
  api,
  profile,
  back,
  changed,
}: {
  api: ReturnType<typeof createApi>
  profile: boolean
  back: () => void
  changed: () => void
}) {
  const [email, setEmail] = useState("")
  const [terminal, setTerminal] = useState(false)
  const [step, setStep] = useState(profile ? "change" : "forgot")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const me = useQuery({ queryKey: ["profile"], queryFn: api.profile, enabled: profile })
  return (
    <form
      key={step}
      onSubmit={async (event) => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        setBusy(true)
        setError("")
        try {
          if (step === "forgot") {
            const address = String(fields.get("email"))
            const result = await api.forgot(address)
            setEmail(address)
            setTerminal(result.delivery === "terminal")
            setStep("reset")
          } else {
            const password = String(fields.get("password"))
            if (profile) await api.changePassword(String(fields.get("current")), password)
            else await api.reset(email, String(fields.get("code")), password)
            changed()
          }
        } catch (e) {
          setError(message(e))
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2>{profile ? "My profile" : "Reset password"}</h2>
      {profile && (
        <>
          <p>
            {me.data
              ? me.data.username + " · " + (me.data.email ?? "No email on file")
              : me.error
                ? "Profile unavailable"
                : "Loading…"}
          </p>
          <PasswordField label="Current password" name="current" />
        </>
      )}
      {step === "forgot" ? (
        <label>
          Email
          <input type="email" name="email" required />
        </label>
      ) : (
        <>
          {step === "reset" && (
            <>
              <p>
                {terminal
                  ? "Check the FastAPI terminal for your 6-digit OTP. It expires in 15 minutes."
                  : "If registered, your email will receive a code valid for 15 minutes."}
              </p>
              <label>
                {terminal ? "6-digit OTP" : "Email code"}
                <input
                  name="code"
                  inputMode={terminal ? "numeric" : "text"}
                  pattern={terminal ? "[0-9]{6}" : undefined}
                  maxLength={terminal ? 6 : 32}
                  required
                  autoComplete="one-time-code"
                />
              </label>
            </>
          )}
          <PasswordField label="New password (12+ characters)" name="password" newPassword />
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>
        {busy
          ? "Please wait…"
          : step === "forgot"
            ? "Send reset code"
            : profile
              ? "Change password and sign out"
              : "Reset password"}
      </button>
      <button className="quiet" type="button" disabled={busy} onClick={back}>
        Back
      </button>
    </form>
  )
}
