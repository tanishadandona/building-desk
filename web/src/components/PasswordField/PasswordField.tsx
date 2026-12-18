import "./PasswordField.css"
import { useId, useState } from "react"

export default function PasswordField({
  label,
  name,
  newPassword = false,
}: {
  label: string
  name: string
  newPassword?: boolean
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = visible ? "Hide" : "Show"
  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          minLength={newPassword ? 12 : undefined}
          maxLength={256}
          required
        />
        <button
          type="button"
          aria-label={action + " " + label.toLowerCase()}
          onClick={() => setVisible(!visible)}
        >
          {action}
        </button>
      </div>
    </div>
  )
}
