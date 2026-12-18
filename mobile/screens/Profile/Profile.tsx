import { styles } from "./Profile.styles"
import { colors } from "../../styles/colors"
import { s } from "../../styles/common.styles"
import { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, BackHandler, Pressable, RefreshControl, Text, View } from "react-native"
import Feather from "@expo/vector-icons/Feather"
import { useQuery } from "@tanstack/react-query"
import { createApi, message } from "../../../shared/services/axiosService"
import { Button, Field, Form } from "../../components/ui"

type Props = { api: ReturnType<typeof createApi>; back: () => void; logout: () => void }

function Detail({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Feather.glyphMap
  label: string
  value: string
}) {
  return (
    <View style={styles.row}>
      <View style={styles.icon}>
        <Feather name={icon} size={18} color={colors.profileIcon} />
      </View>
      <View style={styles.detail}>
        <Text style={styles.label}>{label}</Text>
        <Text selectable style={styles.value}>
          {value}
        </Text>
      </View>
    </View>
  )
}

export default function Profile({ api, back, logout }: Props) {
  const profile = useQuery({ queryKey: ["profile"], queryFn: api.profile })
  const user = profile.data
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  const goBack = useCallback(() => {
    if (busy) return
    if (editing) setEditing(false)
    else back()
  }, [busy, editing, back])

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack()
      return true
    })
    return () => listener.remove()
  }, [goBack])

  const name = user?.full_name || user?.username || ""
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase()

  return (
    <View style={styles.page}>
      <View style={styles.nav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? "Back to profile" : "Back to requests"}
          disabled={busy}
          onPress={goBack}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <Feather name="arrow-left" size={22} color={colors.forest} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          {editing ? "Change password" : "My profile"}
        </Text>
      </View>
      <Form
        account
        key={editing ? "password" : "details"}
        refreshControl={
          editing ? undefined : (
            <RefreshControl
              refreshing={profile.isRefetching}
              onRefresh={() => profile.refetch()}
              tintColor={colors.primary}
            />
          )
        }
      >
        {editing ? (
          <ChangePassword api={api} logout={logout} busy={busy} setBusy={setBusy} />
        ) : (
          <>
            {profile.isPending ? (
              <ActivityIndicator color={colors.primary} />
            ) : !user ? (
              <View>
                <Text style={s.error}>Could not load your profile.</Text>
                <Button quiet title="Retry" onPress={() => profile.refetch()} />
              </View>
            ) : (
              <>
                <View style={styles.hero}>
                  <View style={styles.avatar}>
                    <Text style={styles.initials}>{initials}</Text>
                  </View>
                  <View style={styles.identity}>
                    <Text style={styles.name}>{name}</Text>
                    <Text style={styles.role}>Tenant</Text>
                  </View>
                </View>
                <Text style={styles.section}>Account details</Text>
                <View style={styles.panel}>
                  <Detail icon="user" label="Username" value={user.username} />
                  <View style={styles.divider} />
                  <Detail icon="mail" label="Email address" value={user.email || "Not provided"} />
                  <View style={styles.divider} />
                  <Detail icon="home" label="Flat / unit" value={user.unit || "Not provided"} />
                </View>
              </>
            )}
            <Text style={styles.section}>Security</Text>
            <View style={styles.panel}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditing(true)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Feather name="lock" size={19} color={colors.profileIcon} />
                <Text style={styles.action}>Change password</Text>
                <Feather name="chevron-right" size={20} color={colors.chevron} />
              </Pressable>
              <View style={styles.divider} />
              <Pressable
                accessibilityRole="button"
                onPress={logout}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Feather name="log-out" size={19} color={colors.error} />
                <Text style={[styles.action, styles.signOut]}>Sign out</Text>
              </Pressable>
            </View>
          </>
        )}
      </Form>
    </View>
  )
}

function ChangePassword({
  api,
  logout,
  busy,
  setBusy,
}: Pick<Props, "api" | "logout"> & { busy: boolean; setBusy: (v: boolean) => void }) {
  const [current, setCurrent] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  async function save() {
    setBusy(true)
    setError("")
    try {
      await api.changePassword(current, password)
      logout()
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  return (
    <>
      <Text style={s.text}>After changing your password, sign in again on all devices.</Text>
      <Field
        icon="lock"
        label="Current password"
        secureTextEntry
        autoComplete="current-password"
        value={current}
        onChangeText={setCurrent}
        maxLength={256}
      />
      <Field
        icon="lock"
        label="New password"
        hint="12+ characters"
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
        maxLength={256}
      />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button
        title={busy ? "Saving…" : "Save password"}
        disabled={busy || !current || password.length < 12}
        onPress={save}
      />
    </>
  )
}
