import { styles, statusStyles } from "./RequestCard.styles"
import { colors } from "../../styles/colors"
import { memo, useState } from "react"
import { Image, Pressable, Text, View } from "react-native"
import Feather from "@expo/vector-icons/Feather"
import { useQuery } from "@tanstack/react-query"
import type { createApi } from "../../../shared/services/axiosService"
import { labels, type Ticket } from "../../../shared/types"

function updatedTime(value: string) {
  // Older SQLite responses omitted the UTC offset.
  const date = new Date(/Z|[+-]\d\d:\d\d$/.test(value) ? value : value + "Z")
  const today = new Date()
  const day =
    date.toDateString() === today.toDateString()
      ? "Today"
      : date.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
        })
  return day + " · " + date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

function RequestCard({ ticket, api }: { ticket: Ticket; api: ReturnType<typeof createApi> }) {
  const [showPhoto, setShowPhoto] = useState(false)
  // Download the photo only when the tenant opens it.
  const photo = useQuery({
    queryKey: ["photo", ticket.id],
    queryFn: () => api.photo(ticket.id),
    enabled: showPhoto && ticket.has_photo,
    gcTime: 0,
  })
  const statusStyle = statusStyles[ticket.status]
  const time = updatedTime(ticket.updated_at)
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.number}>REQUEST #{ticket.id}</Text>
        <View style={[styles.badge, statusStyle.badge]}>
          <View style={[styles.dot, statusStyle.dot]} />
          <Text style={[styles.status, statusStyle.text]}>{labels[ticket.status]}</Text>
        </View>
      </View>
      <Text style={styles.title}>{ticket.title}</Text>
      <View style={styles.inline}>
        <Feather name="map-pin" size={15} color={colors.locationIcon} />
        <Text style={styles.location}>{ticket.location}</Text>
      </View>
      <View style={styles.inline}>
        <Feather name="user" size={15} color={colors.locationIcon} />
        <Text style={styles.location}>
          {ticket.technician
            ? `Assigned to ${ticket.technician.name} — ${ticket.technician.trade}`
            : ticket.assigned_to ? "Assigned to facility team" : "Awaiting assignment"}
        </Text>
      </View>
      {!!ticket.description && <Text style={styles.description}>{ticket.description}</Text>}
      {showPhoto && photo.data && (
        <Image
          accessibilityLabel="Request photo"
          source={photo.data}
          style={styles.photo}
          resizeMode="contain"
        />
      )}
      {ticket.photo_status === "pending" && (
        <Text style={styles.description}>Processing photo. Pull down to refresh.</Text>
      )}
      {ticket.photo_status === "failed" && (
        <Text style={styles.description}>Photo unavailable. Your request is saved.</Text>
      )}
      <View style={[styles.row, styles.footer]}>
        <View style={styles.inline}>
          <Feather name="clock" size={14} color={colors.clock} />
          <Text style={styles.time} accessibilityLabel={"Updated " + time}>
            {time}
          </Text>
        </View>
        {ticket.has_photo && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showPhoto }}
            onPress={() => (photo.isError ? photo.refetch() : setShowPhoto(!showPhoto))}
            style={({ pressed }) => [styles.inline, styles.action, pressed && styles.pressed]}
          >
            <Feather name="image" size={16} color={colors.primary} />
            <Text style={styles.link}>
              {photo.isError
                ? "Retry photo"
                : photo.isFetching
                  ? "Loading…"
                  : showPhoto
                    ? "Hide photo"
                    : "View photo"}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  )
}

// Skip rendering this card again when its ticket and API client are unchanged.
export default memo(RequestCard)
