import { styles } from "./Account.styles"
import { s } from "../../styles/common.styles"
import { useState } from "react"
import AccountHeader from "../../components/AccountHeader/AccountHeader"
import { Text, View, useWindowDimensions } from "react-native"
import { createApi, message } from "../../../shared/services/axiosService"
import { Button, Field, Form } from "../../components/ui"

type Props = {
  api: ReturnType<typeof createApi>
  notice?: string
  login: (name: string, password: string) => Promise<void>
}

const titles = {
  login: "Tenant sign in",
  signup: "Create account",
  forgot: "Forgot password",
  reset: "Reset password",
}
type Screen = keyof typeof titles

export default function Account({ api, notice, login }: Props) {
  const { width, fontScale } = useWindowDimensions()
  const compact = width / fontScale >= 376
  const [screen, setScreen] = useState<Screen>("login")
  const [name, setName] = useState("")
  const [fullName, setFullName] = useState("")
  const [unit, setUnit] = useState("")
  const invalidName = screen === "signup" && !!name && !/^[a-zA-Z0-9_.-]{3,80}$/.test(name.trim())
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [terminal, setTerminal] = useState(false)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState("")
  const [error, setError] = useState("")
  function go(next: Screen, text = "") {
    setScreen(next)
    setInfo(text)
    setError("")
    setPassword("")
    setCode("")
    setConfirm("")
  }

  async function submit() {
    setError("")
    if (screen === "signup" && password !== confirm) {
      setError("Passwords do not match.")
      return
    }
    setBusy(true)
    try {
      switch (screen) {
        case "login":
          await login(name, password)
          break
        case "signup":
          await api.signup(name, email, password, fullName.trim(), unit.trim())
          go("login", "Account created. Sign in to submit a request.")
          break
        case "forgot": {
          const result = await api.forgot(email)
          setTerminal(result.delivery === "terminal")
          go(
            "reset",
            result.delivery === "terminal"
              ? "Check the FastAPI terminal for your 6-digit OTP. It expires in 15 minutes."
              : "If registered, your email will receive a code valid for 15 minutes.",
          )
          break
        }
        case "reset":
          await api.reset(email, code, password)
          go("login", "Password reset. Sign in with your new password.")
          break
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setPassword("")
      setConfirm("")
      setBusy(false)
    }
  }
  return (
    <Form key={screen} account>
      <AccountHeader title={titles[screen]} />
      {!!info && <Text style={s.text}>{info}</Text>}
      {screen === "signup" && (
        <View style={[styles.fields, compact && styles.horizontal]}>
          <View style={compact && styles.nameField}>
            <Field
              label="Full name"
              hint="Optional"
              placeholder="Asha Rao"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              maxLength={100}
            />
          </View>
          <View style={compact && styles.unitField}>
            <Field
              label="Flat / unit"
              hint="Optional"
              placeholder="B-302"
              value={unit}
              onChangeText={setUnit}
              maxLength={40}
            />
          </View>
        </View>
      )}
      {(screen === "login" || screen === "signup") && (
        <Field
          label="Username"
          icon="user"
          placeholder="Enter username"
          hint={screen === "signup" ? "3+ characters" : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          value={name}
          onChangeText={setName}
          maxLength={80}
        />
      )}
      {invalidName && name.trim().length >= 3 && (
        <Text style={s.error}>Use letters, numbers, dots, underscores or hyphens.</Text>
      )}
      {(screen === "signup" || screen === "forgot") && (
        <Field
          label="Email address"
          icon="mail"
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
      )}
      {screen === "reset" && (
        <Field
          label={terminal ? "6-digit OTP" : "Email code"}
          keyboardType={terminal ? "number-pad" : "default"}
          maxLength={terminal ? 6 : 32}
          autoCapitalize="none"
          autoCorrect={false}
          value={code}
          onChangeText={(value) => setCode(terminal ? value.replace(/[^0-9]/g, "") : value)}
        />
      )}
      {screen !== "forgot" && (
        <Field
          label={screen === "login" || screen === "signup" ? "Password" : "New password"}
          icon="lock"
          hint={screen !== "login" ? "12+ characters" : undefined}
          placeholder={screen === "login" ? "Enter password" : "Choose a password"}
          secureTextEntry
          autoComplete={screen === "login" ? "current-password" : "new-password"}
          value={password}
          onChangeText={setPassword}
          maxLength={256}
        />
      )}
      {screen === "signup" && (
        <Field
          label="Confirm password"
          icon="lock"
          placeholder="Repeat password"
          secureTextEntry
          autoComplete="new-password"
          value={confirm}
          onChangeText={setConfirm}
          maxLength={256}
        />
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {screen === "login" && !!notice && !info && <Text style={s.error}>{notice}</Text>}
      <Button
        title={
          busy
            ? "Please wait…"
            : {
                login: "Sign in",
                signup: "Create account",
                forgot: "Send reset code",
                reset: "Reset password",
              }[screen]
        }
        disabled={
          busy ||
          (screen === "signup" && (!name.trim() || invalidName || !email.trim() || !confirm)) ||
          (screen === "login"
            ? !name.trim() || !password
            : screen === "forgot"
              ? !email.trim()
              : password.length < 12 || (screen === "reset" && code.length !== (terminal ? 6 : 32)))
        }
        onPress={submit}
      />
      {screen === "login" ? (
        <>
          <Button quiet disabled={busy} title="Forgot password?" onPress={() => go("forgot")} />
          <Button quiet disabled={busy} title="Create account" onPress={() => go("signup")} />
        </>
      ) : (
        <Button quiet disabled={busy} title="Back to sign in" onPress={() => go("login")} />
      )}
    </Form>
  )
}
