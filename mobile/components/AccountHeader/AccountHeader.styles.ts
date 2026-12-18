import { StyleSheet } from "react-native"
import { colors } from "../../styles/colors"
export const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.forest,
    overflow: "hidden",
    borderRadius: 20,
    padding: 20,
    gap: 18,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 15, fontWeight: "600", color: colors.brandText },
  title: { fontSize: 25, letterSpacing: -0.8, fontWeight: "700", color: colors.white, zIndex: 1 },
})
