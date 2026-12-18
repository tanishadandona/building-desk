import { styles } from "./Requests.styles"
import { colors } from "../../styles/colors"
import { s } from "../../styles/common.styles"
import { useCallback, useState } from "react"
import Feather from "@expo/vector-icons/Feather"
import Skyline from "../../assets/images/Skyline"
import Profile from "../Profile/Profile"
import NewRequest from "../NewRequest/NewRequest"
import {
  ActivityIndicator,
  type ListRenderItem,
  FlatList,
  Text,
  View,
  Pressable,
  useWindowDimensions,
} from "react-native"
import type { Ticket } from "../../../shared/types"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { type createApi, message } from "../../../shared/services/axiosService"
import { Button } from "../../components/ui"
import RequestCard from "../../components/RequestCard/RequestCard"

type Api = ReturnType<typeof createApi>
const PAGE_SIZE = 20 // Matches the number of tickets returned by FastAPI per page.
const emptyTickets: Ticket[] = []

// A ticket keeps its ID even when a new request moves it down the list.
function ticketKey(ticket: Ticket) {
  return String(ticket.id)
}

export default function Requests({ api, logout }: { api: Api; logout: () => void }) {
  const { width, fontScale } = useWindowDimensions()
  const compact = width / fontScale < 360
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const queries = useQueryClient()
  const [status, setStatus] = useState("")
  const [profile, setProfile] = useState(false)

  // Keep each page and filter separate so resolved tickets stay in the right tab.
  const list = useQuery({
    queryKey: ["tickets", page, status],
    queryFn: () => api.list(page, status),
  })
  const hasNextPage = page * PAGE_SIZE < (list.data?.count ?? 0)

  // Reuse the same function when only the loading indicator changes.
  const renderTicket = useCallback<ListRenderItem<Ticket>>(
    ({ item }) => <RequestCard api={api} ticket={item} />,
    [api],
  )

  function showFirstPage(filter: string) {
    setPage(1)
    setStatus(filter)
  }

  if (profile) return <Profile api={api} back={() => setProfile(false)} logout={logout} />
  if (creating)
    return (
      <NewRequest
        api={api}
        cancel={() => setCreating(false)}
        complete={() => {
          // New requests appear at the top of the first page.
          showFirstPage("")
          setCreating(false)
          void queries.invalidateQueries({ queryKey: ["tickets"] })
        }}
      />
    )

  return (
    <View style={[styles.page, width < 370 && styles.smallPage]}>
      <FlatList<Ticket>
        data={list.data?.results ?? emptyTickets}
        keyExtractor={ticketKey}
        renderItem={renderTicket}
        // Start with enough cards for one screen, then add more as the user scrolls.
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        contentContainerStyle={styles.list}
        refreshing={list.isRefetching}
        onRefresh={() => list.refetch()}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={[s.row, styles.toolbar]}>
              <View style={styles.inline}>
                <Feather name="layers" size={21} color={colors.primary} />
                <Text style={s.heading}>Building Desk</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Profile"
                onPress={() => setProfile(true)}
                style={styles.profile}
              >
                <Feather name="user" size={18} color={colors.profileLink} />
                {!compact && <Text style={styles.link}>Profile</Text>}
              </Pressable>
            </View>
            <View style={styles.hero}>
              {!compact && <Skyline />}
              <Text accessibilityRole="header" style={[s.title, styles.heroTitle]}>
                My requests
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setCreating(true)}
                style={({ pressed }) => [styles.create, pressed && styles.pressed]}
              >
                <Feather name="plus" size={18} color={colors.forest} />
                <Text style={styles.action}>New request</Text>
              </Pressable>
            </View>
            <View style={[styles.filters, width / fontScale < 285 && styles.stacked]}>
              {["", "done"].map((value) => {
                const selected = status === value
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    style={[
                      styles.tab,
                      width / fontScale < 285 && styles.stackedTab,
                      selected && styles.selected,
                    ]}
                    onPress={() => showFirstPage(value)}
                  >
                    <Text style={[styles.tabText, selected && styles.link]}>
                      {value ? "Resolved" : "All requests"}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            {list.error && (
              <View>
                <Text style={s.error}>{message(list.error)}</Text>
                <Button quiet title="Retry" onPress={() => list.refetch()} />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          list.error ? null : list.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <View style={styles.empty}>
              <View style={styles.circle}>
                <View style={styles.paper}>
                  <Feather
                    name={status ? "check-circle" : "clipboard"}
                    size={44}
                    color={colors.emptyIcon}
                  />
                </View>
                <View style={styles.accent}>
                  <Feather name={status ? "check" : "tool"} size={20} color={colors.forest} />
                </View>
              </View>
              <Text style={[s.heading, styles.centered]}>
                {status ? "No resolved requests yet" : "No requests yet"}
              </Text>
              <Text style={styles.caption}>
                {status
                  ? "When the team resolves a request, you’ll find it here."
                  : "Report a maintenance issue and track its progress here."}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          page > 1 || hasNextPage ? (
            <View style={s.row}>
              {page > 1 && <Button quiet title="Previous" onPress={() => setPage(page - 1)} />}
              {hasNextPage && <Button quiet title="Next" onPress={() => setPage(page + 1)} />}
            </View>
          ) : null
        }
      />
    </View>
  )
}
