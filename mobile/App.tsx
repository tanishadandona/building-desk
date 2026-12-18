import { styles } from "./App.styles"
import { Provider, useDispatch, useSelector } from "react-redux"
import { selectUsername, store } from "../shared/store/store"
import { signedIn, signedOut } from "../shared/store/sessionSlice"
import { useEffect, useState } from "react"
import { ActivityIndicator, Platform } from "react-native"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import * as SecureStore from "expo-secure-store"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createApi, message } from "../shared/services/axiosService"
import Account from "./screens/Account/Account"
import Requests from "./screens/Requests/Requests"

const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const host = Platform.OS === "android" ? "10.0.2.2" : "127.0.0.1"
const base = process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? "http://" + host + ":8001/api/" : "")
const local = /^http:\/\/(127\.0\.0\.1|10\.0\.2\.2|localhost):[0-9]+\/api\/$/.test(base)
if (!base.startsWith("https://") && !(__DEV__ && local))
  throw new Error("Configure an HTTPS API URL")
const key = "buildingdesk.refresh"
const vault = {
  read: () => SecureStore.getItemAsync(key),
  save: (token: string) =>
    SecureStore.setItemAsync(key, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  clear: () => SecureStore.deleteItemAsync(key),
}

export default function App() {
  return (
    <Provider store={store}>
      <Session />
    </Provider>
  )
}

function Session() {
  const user = useSelector(selectUsername)
  const dispatch = useDispatch()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  function clear() {
    queries.clear()
    dispatch(signedOut())
  }
  const [api] = useState(() =>
    createApi(
      base,
      "tenant",
      () => {
        clear()
        setError("Please sign in again.")
      },
      vault,
    ),
  )

  useEffect(() => {
    api
      .restore()
      .then((name) => {
        if (name) dispatch(signedIn(name))
      })
      .catch(() => setError("Could not restore your session. Sign in again."))
      .finally(() => setLoading(false))
  }, [api, dispatch])

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <QueryClientProvider client={queries}>
          {loading ? (
            <ActivityIndicator />
          ) : user ? (
            <Requests
              api={api}
              logout={() => {
                api.logout()
                clear()
                setError("")
              }}
            />
          ) : (
            <Account
              api={api}
              notice={error}
              login={async (name, password) => {
                setError("")
                try {
                  dispatch(signedIn(await api.login(name, password)))
                } catch (e) {
                  setError(message(e))
                }
              }}
            />
          )}
        </QueryClientProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  )
}
