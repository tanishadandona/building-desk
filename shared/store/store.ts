import { configureStore } from "@reduxjs/toolkit"
import session from "./sessionSlice"

export const store = configureStore({ reducer: { session }, devTools: false })
type RootState = ReturnType<typeof store.getState>
export const selectUsername = (state: RootState) => state.session.username
