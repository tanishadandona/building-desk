import { styles } from "./App.styles"
import { Provider, useDispatch, useSelector } from "react-redux"
import { selectUsername, store } from "../shared/store/store"
import { signedIn, signedOut } from "../shared/store/sessionSlice"
import { useEffect, useState } from "react"
import { ActivityIndicator } from "react-native"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import * as SecureStore from "expo-secure-store"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createApi, message } from "../shared/services/axiosService"
import Account from "./screens/Account/Account"
import Requests from "./screens/Requests/Requests"

const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })

function getApiUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim()

  if (!url) {
    throw new Error("Add EXPO_PUBLIC_API_URL to mobile/.env")
  }

  const apiUrl = new URL(url)
  // Development builds may use plain http, but only to this computer:
  // 10.0.2.2 is the Android emulator's address for the Mac; the iOS simulator uses 127.0.0.1.
  const localDev = __DEV__ && ["10.0.2.2", "127.0.0.1", "localhost"].includes(apiUrl.hostname)
  if (apiUrl.protocol !== "https:" && !(localDev && apiUrl.protocol === "http:")) {
    throw new Error("The API URL must start with https://")
  }

  if (apiUrl.pathname === "/api") {
    apiUrl.pathname = "/api/"
  }

  if (apiUrl.href !== apiUrl.origin + "/api/") {
    throw new Error("Use an API address like https://example.com/api/")
  }

  return apiUrl
}

const apiUrl = getApiUrl()
const key = "buildingdesk.refresh." + apiUrl.host.replace(":", "_")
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
      apiUrl.href,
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
