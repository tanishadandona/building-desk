import Skyline from "../../assets/images/Skyline"
import { styles } from "./AccountHeader.styles"
import { colors } from "../../styles/colors"
import { Text, View, useWindowDimensions } from "react-native"
import Feather from "@expo/vector-icons/Feather"

export default function AccountHeader({ title }: { title: string }) {
  const { width, fontScale } = useWindowDimensions()
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <Feather name="layers" size={19} color={colors.logo} />
        <Text style={styles.name}>Building Desk</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {width / fontScale >= 376 && <Skyline />}
    </View>
  )
}
