import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

// Only the signed-in identity belongs here. Tokens stay private to the API client.
const session = createSlice({
  name: "session",
  initialState: { username: null as string | null },
  reducers: {
    signedIn(state, action: PayloadAction<string>) {
      state.username = action.payload
    },
    signedOut(state) {
      state.username = null
    },
  },
})

export const { signedIn, signedOut } = session.actions
export default session.reducer
