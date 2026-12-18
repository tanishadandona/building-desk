import { Provider } from "react-redux"
import { store } from "../../shared/store/store"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import "./styles/common.css"
import App from "./App"

const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queries}>
    <Provider store={store}>
      <App />
    </Provider>
  </QueryClientProvider>,
)
