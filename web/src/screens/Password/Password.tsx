import "./Password.css"
import PasswordField from "../../components/PasswordField/PasswordField"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createApi, message } from "../../../../shared/services/axiosService"

export default function Password({
  api,
  back,
  changed,
}: {
  api: ReturnType<typeof createApi>
  back: () => void
  changed: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const me = useQuery({ queryKey: ["profile"], queryFn: api.profile })
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        setBusy(true)
        setError("")
        try {
          await api.changePassword(String(fields.get("current")), String(fields.get("password")))
          changed()
        } catch (e) {
          setError(message(e))
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2>My profile</h2>
      <p>{me.data?.username ?? (me.error ? "Profile unavailable" : "Loading…")}</p>
      <PasswordField label="Current password" name="current" />
      <PasswordField label="New password (12+ characters)" name="password" newPassword />
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>
        {busy ? "Please wait…" : "Change password and sign out"}
      </button>
      <button className="quiet" type="button" disabled={busy} onClick={back}>
        Back
      </button>
    </form>
  )
}
