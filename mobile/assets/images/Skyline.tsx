import { View } from "react-native"
import { styles } from "./Skyline.styles"

function Tower({ size }: { size: "short" | "tall" | "medium" }) {
  return (
    <View style={[styles.tower, styles[size]]}>
      {Array.from({ length: Math.floor(styles[size].height / 14) }, (_, i) => (
        <View key={i} style={styles.floor}>
          <View style={styles.window} />
          <View style={styles.window} />
          <View style={styles.window} />
        </View>
      ))}
    </View>
  )
}

export default function Skyline() {
  return (
    <View pointerEvents="none" accessible={false} style={styles.skyline}>
      <View style={styles.sun} />
      <Tower size="short" />
      <Tower size="tall" />
      <Tower size="medium" />
    </View>
  )
}
