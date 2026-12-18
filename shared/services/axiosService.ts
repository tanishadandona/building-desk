import axios from "axios"
import type { Draft, Review, Staff, Technician, Status, Ticket } from "../types"

type Tokens = { access: string; refresh: string }
type Role = "tenant" | "facility"

export function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again."
}

type Vault = {
  read(): Promise<string | null>
  save(token: string): Promise<void>
  clear(): Promise<void>
}

export function createApi(base: string, role: Role, onExpired: () => void, vault?: Vault) {
  const client = axios.create({
    baseURL: base,
    timeout: 15000,
    headers: { "Cache-Control": "no-store" },
    validateStatus: () => true, // Handle HTTP errors here without exposing Axios request data.
  })

  // Ignore responses that arrive after sign-out or an account change.
  let generation = 0
  let tokens: Tokens | undefined
  let refreshing: Promise<void> | undefined

  async function send<T>(
    path: string,
    method = "GET",
    body?: unknown,
    key?: string,
    retry = true,
  ): Promise<T> {
    const started = generation
    const session = tokens
    const headers: Record<string, string> = {}
    if (body) headers["Content-Type"] = "application/json"
    if (key) headers["Idempotency-Key"] = key
    if (
      session &&
      (!path.startsWith("auth/") || ["auth/me/", "auth/change-password/"].includes(path))
    )
      headers.Authorization = "Bearer " + session.access

    let response
    try {
      response = await client.request({ url: path, method, headers, data: body })
    } catch {
      throw new Error("Could not reach Building Desk. Check your connection and retry.")
    }
    const { data } = response

    if (started !== generation) throw new Error("Session changed.")
    if (response.status === 401 && session && headers.Authorization && retry) {
      // Concurrent requests share one rotation of the single-use refresh token.
      if (tokens === session) {
        refreshing ??= send<Tokens>("auth/refresh/", "POST", { refresh: session.refresh })
          .then(async (next) => {
            if (tokens === session) {
              await vault?.save(next.refresh)
              if (tokens === session) tokens = next
            }
          })
          .catch(() => {
            if (tokens === session) {
              logout()
              onExpired()
            }
            throw new Error("Please sign in again.")
          })
          .finally(() => {
            refreshing = undefined
          })
        await refreshing
      }
      if (tokens && started === generation) return send<T>(path, method, body, key, false)
    }
    if (response.status >= 400) {
      if (response.status === 401) throw new Error("Check your username and password.")
      if (response.status === 422) throw new Error("Check the fields and try again.")
      throw new Error(
        typeof data?.detail === "string" ? data.detail : "Request failed. Please retry.",
      )
    }
    return data
  }

  function logout() {
    generation++
    const previous = tokens
    tokens = undefined
    void vault?.clear().catch(() => onExpired())
    if (previous) void send("auth/logout/", "POST", { refresh: previous.refresh }).catch(() => {})
  }

  return {
    signup: (username: string, email: string, password: string, full_name: string, unit: string) =>
      send("auth/signup/", "POST", {
        username: username.trim(),
        email: email.trim(),
        password,
        full_name,
        unit,
      }),
    profile: () =>
      send<
        Staff & { email: string | null; role: Role; full_name: string | null; unit: string | null }
      >("auth/me/"),
    forgot: (email: string) =>
      send<{ delivery: "terminal" | "email" }>("auth/forgot-password/", "POST", {
        email: email.trim(),
      }),
    reset: (email: string, code: string, new_password: string) =>
      send("auth/reset-password/", "POST", {
        email: email.trim(),
        code: code.trim(),
        new_password,
      }),
    changePassword: (current_password: string, new_password: string) =>
      send("auth/change-password/", "POST", { current_password, new_password }),
    photo: (id: number) => send<{ uri: string }>("tickets/" + id + "/photo/"),
    async restore() {
      const refresh = await vault?.read()
      if (!refresh) return null
      try {
        tokens = await send<Tokens>("auth/refresh/", "POST", { refresh })
        await vault?.save(tokens.refresh)
        const me = await send<Staff & { role: Role }>("auth/me/")
        if (me.role !== role) throw new Error("Use a tenant account.")
        return me.username
      } catch (error) {
        logout()
        throw error
      }
    },
    async login(username: string, password: string) {
      generation++
      tokens = await send<Tokens>("auth/login/", "POST", { username: username.trim(), password })
      try {
        const me = await send<Staff & { role: Role }>("auth/me/")
        if (me.role !== role)
          throw new Error(role === "tenant" ? "Use a tenant account." : "Use a facility account.")
        await vault?.save(tokens.refresh)
        return me.username
      } catch (error) {
        logout()
        throw error
      }
    },
    logout,
    list: (page: number, status = "") =>
      send<{ count: number; results: Ticket[] }>(
        "tickets/?page=" + page + (status ? "&status=" + status : ""),
      ),
    suggest: (id: number) => send<Review>("tickets/" + id + "/suggest/", "POST"),
    saveReview: (id: number, review: Review) =>
      send<Review>("tickets/" + id + "/review/", "PUT", review),
    staff: () => send<Technician[]>("staff/"),
    create: (draft: Draft & { photo?: string }, key: string) =>
      send<Ticket>("tickets/", "POST", draft, key),
    update: (id: number, changes: { assigned_to: number } | { status: Status }) =>
      send<Ticket>("tickets/" + id + "/", "PATCH", changes),
  }
}
