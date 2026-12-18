import { StyleSheet } from "react-native"
import { colors } from "../../styles/colors"
export const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 5,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: 10,
    rowGap: 5,
  },
  inline: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },
  number: { color: colors.requestNumber, fontSize: 12, fontWeight: "600", letterSpacing: 1 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
  },
  dot: { height: 6, width: 6, borderRadius: 3 },
  status: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
  title: {
    marginTop: 6,
    marginBottom: 6,
    color: colors.requestTitle,
    fontWeight: "700",
    fontSize: 20,
    letterSpacing: -0.4,
  },
  location: { fontSize: 14, color: colors.location, fontWeight: "500", flexShrink: 1 },
  description: { color: colors.description, marginTop: 12, fontSize: 15, lineHeight: 22 },
  footer: { borderTopWidth: 1, borderColor: colors.cardDivider, marginTop: 15, minHeight: 48 },
  time: { fontSize: 13, color: colors.time, flexShrink: 1 },
  action: { minHeight: 44 },
  link: { fontSize: 14, fontWeight: "600", color: colors.primary, flexShrink: 1 },
  photo: { height: 200, marginTop: 14, borderRadius: 10, backgroundColor: colors.background },
})

function badgeStyles(color: string) {
  return StyleSheet.create({
    badge: { backgroundColor: color + "14" },
    dot: { backgroundColor: color },
    text: { color },
  })
}
export const statusStyles = {
  open: badgeStyles(colors.open),
  assigned: badgeStyles(colors.assigned),
  in_progress: badgeStyles(colors.in_progress),
  done: badgeStyles(colors.done),
}
