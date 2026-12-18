import { StyleSheet } from "react-native"
import { colors } from "../../styles/colors"
export const styles = StyleSheet.create({
  medium: { height: 61, backgroundColor: colors.middleTower },
  tall: { height: 84, backgroundColor: colors.tallTower },
  short: { height: 38, backgroundColor: colors.shortTower },
  skyline: {
    position: "absolute",
    right: -5,
    bottom: -3,
    flexDirection: "row",
    alignItems: "flex-end",
  },
  sun: {
    position: "absolute",
    bottom: 47,
    right: 8,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accent,
  },
  tower: {
    paddingTop: 8,
    width: 33,
    gap: 6,
    alignItems: "center",
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  floor: { flexDirection: "row", gap: 4 },
  window: { width: 4, height: 7, backgroundColor: colors.window },
})
