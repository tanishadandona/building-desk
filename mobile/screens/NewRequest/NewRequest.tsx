import { styles } from "./NewRequest.styles"
import { s } from "../../styles/common.styles"
import { useState } from "react"
import { Image, Text } from "react-native"
import * as Picker from "expo-image-picker"
import { randomUUID } from "expo-crypto"
import { useMutation } from "@tanstack/react-query"
import { type createApi, message } from "../../../shared/services/axiosService"
import { Button, Field, Form } from "../../components/ui"

type Api = ReturnType<typeof createApi>

export default function NewRequest({
  api,
  cancel,
  complete,
}: {
  api: Api
  cancel: () => void
  complete: () => void
}) {
  const [title, setTitle] = useState("")
  const [location, setLocation] = useState("")
  const [description, setDescription] = useState("")
  const [photo, setPhoto] = useState<string>()
  const [photoError, setPhotoError] = useState("")
  async function choosePhoto() {
    setPhotoError("")
    try {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.6,
      })
      if (result.canceled) return
      const image = result.assets[0]
      if (!image.base64 || image.base64.length > 4194304 || image.width * image.height > 16000000) {
        setPhotoError("Choose a smaller photo (up to 3 MB and 16 megapixels).")
        return
      }
      setPhoto(image.base64)
    } catch {
      setPhotoError("Could not open your photos.")
    }
  }
  // Keep the same key across retries of this form.
  const [key] = useState(() => randomUUID())
  const submit = useMutation({
    mutationFn: () => api.create({ title, location, description, photo }, key),
    onSuccess: complete,
  })
  return (
    <Form>
      <Text style={s.title}>New request</Text>
      <Field label="What needs fixing?" value={title} onChangeText={setTitle} maxLength={150} />
      <Field label="Location" value={location} onChangeText={setLocation} maxLength={100} />
      <Field
        label="Description (optional)"
        multiline
        value={description}
        onChangeText={setDescription}
        maxLength={3000}
      />
      {photo ? (
        <>
          <Image
            source={{ uri: "data:image/jpeg;base64," + photo }}
            style={styles.preview}
            resizeMode="contain"
          />
          <Button quiet title="Remove photo" onPress={() => setPhoto(undefined)} />
        </>
      ) : (
        <Button quiet title="Add photo (optional)" onPress={choosePhoto} />
      )}
      {!!photoError && <Text style={s.error}>{photoError}</Text>}
      {submit.error && <Text style={s.error}>{message(submit.error)}</Text>}
      <Button
        title={submit.isPending ? "Submitting…" : "Submit request"}
        disabled={submit.isPending || !title.trim() || !location.trim()}
        onPress={() => submit.mutate()}
      />
      <Button quiet title="Cancel" disabled={submit.isPending} onPress={cancel} />
    </Form>
  )
}
