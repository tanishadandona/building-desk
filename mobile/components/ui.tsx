import { s } from "../styles/common.styles"
import { colors } from "../styles/colors"
import Feather from "@expo/vector-icons/Feather"
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native"
import { useState, type ReactNode } from "react"

export function Form({
  children,
  account = false,
  refreshControl,
}: {
  children: ReactNode
  account?: boolean
  refreshControl?: ScrollViewProps["refreshControl"]
}) {
  return (
    <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        refreshControl={refreshControl}
        keyboardDismissMode="on-drag"
        contentContainerStyle={[s.form, account && s.accountForm]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export function Field({
  label,
  hint,
  icon,
  secureTextEntry,
  ...props
}: TextInputProps & { label: string; hint?: string; icon?: keyof typeof Feather.glyphMap }) {
  const [focused, setFocused] = useState(false)
  const [visible, setVisible] = useState(false)
  const action = visible ? "Hide" : "Show"
  return (
    <View>
      <View style={[s.row, s.labelRow]}>
        <Text style={s.fieldLabel}>{label}</Text>
        {hint && <Text style={s.hint}>{hint}</Text>}
      </View>
      <View>
        <TextInput
          accessibilityLabel={label}
          selectionColor={colors.selection}
          placeholderTextColor={colors.placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            s.field,
            props.multiline && s.multiline,
            secureTextEntry && s.password,
            icon && s.withIcon,
            focused && s.focused,
          ]}
          secureTextEntry={secureTextEntry && !visible}
          autoCapitalize={secureTextEntry ? "none" : undefined}
          autoCorrect={secureTextEntry ? false : undefined}
          {...props}
        />
        {icon && (
          <View pointerEvents="none" style={s.fieldIcon}>
            <Feather name={icon} size={17} color={focused ? colors.focus : colors.inputIcon} />
          </View>
        )}
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action + " " + label.toLowerCase()}
            onPress={() => setVisible(!visible)}
            style={s.visibilityButton}
          >
            <Feather name={visible ? "eye-off" : "eye"} size={19} color={colors.visibilityIcon} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

export function Button({
  title,
  onPress,
  disabled,
  quiet,
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  quiet?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        quiet && s.quiet,
        disabled && !quiet && s.disabled,
        pressed && s.pressed,
      ]}
    >
      <Text style={[s.buttonText, disabled && s.disabledText, quiet && s.quietText]}>{title}</Text>
    </Pressable>
  )
}
