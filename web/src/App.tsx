import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { useQueryClient } from "@tanstack/react-query"
import { Building2, LogOut } from "lucide-react"
import { selectUsername } from "../../shared/store/store"
import { signedIn, signedOut } from "../../shared/store/sessionSlice"
import { createApi, message } from "../../shared/services/axiosService"
import Login from "./screens/Login/Login"
import Password from "./screens/Password/Password"
import Queue from "./screens/Queue/Queue"
import "./App.css"

export default function App() {
  const queries = useQueryClient()
  const name = useSelector(selectUsername)
  const dispatch = useDispatch()
  const [error, setError] = useState("")
  const [account, setAccount] = useState(false)
  const [notice, setNotice] = useState("")
  function clear() {
    setAccount(false)
    queries.clear()
    dispatch(signedOut())
  }
  const [api] = useState(() =>
    createApi("/api/", "facility", () => {
      clear()
      setError("Session expired. Please sign in again.")
    }),
  )
  const passwordForm = (
    <Password
      api={api}
      profile={!!name}
      back={() => setAccount(false)}
      changed={() => {
        api.logout()
        clear()
        setError("")
        setNotice("Password updated. Please sign in again.")
      }}
    />
  )
  const brand = (
    <strong className="brand">
      <Building2 size={25} />
      Building Desk
    </strong>
  )

  if (name)
    return (
      <>
        <header>
          {brand}
          <span>{name}</span>
          <button className="quiet" onClick={() => setAccount(true)}>
            Profile
          </button>
          <button
            className="quiet"
            onClick={() => {
              api.logout()
              clear()
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </header>
        {account ? <main className="profile-page">{passwordForm}</main> : <Queue api={api} />}
      </>
    )

  async function login(username: string, password: string) {
    setError("")
    try {
      dispatch(signedIn(await api.login(username, password)))
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <Login
      brand={brand}
      error={error}
      notice={notice}
      onLogin={login}
      onForgot={() => setAccount(true)}
    >
      {account ? passwordForm : null}
    </Login>
  )
}
