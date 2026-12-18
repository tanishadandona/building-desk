import "./Queue.css"
import RequestReview from "./RequestReview"
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { MapPin, RefreshCw } from "lucide-react"
import { createApi, message } from "../../../../shared/services/axiosService"
import { labels, type Ticket, type Status, type Technician } from "../../../../shared/types"

type Api = ReturnType<typeof createApi>
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })

function Badge({ status }: { status: Status }) {
  return <span className={"badge " + status}>{labels[status]}</span>
}

function Detail({ api, ticket, team }: { api: Api; ticket: Ticket; team: Technician[] }) {
  const queries = useQueryClient()
  const photo = useQuery({
    queryKey: ["photo", ticket.id],
    queryFn: () => api.photo(ticket.id),
    enabled: ticket.has_photo,
    gcTime: 0,
  })
  const change = useMutation({
    mutationFn: (fields: { assigned_to: number } | { status: Status }) =>
      api.update(ticket.id, fields),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["tickets"] }),
  })
  return (
    <aside>
      <div className="row">
        <small>REQUEST #{ticket.id}</small>
        <Badge status={ticket.status} />
      </div>
      <h2>{ticket.title}</h2>
      <p>
        <MapPin size={15} /> {ticket.location}
      </p>
      <p className="description">{ticket.description || "No description provided."}</p>
      <RequestReview key={ticket.category + "-" + ticket.priority} api={api} ticket={ticket} />
      <section className="technicians" aria-label="Technicians">
        <strong>Technicians</strong>
        {ticket.status === "done" ? (
          <p>Resolved · Assignment locked</p>
        ) : (
          <p>Select a technician to assign this request immediately.</p>
        )}
        {ticket.assigned_to && !team.some((person) => person.id === ticket.assigned_to) && (
          <p>Assigned to a manager</p>
        )}
        {team.length === 0 && <p>No technicians available.</p>}
        {team.map((person) => (
          <button
            key={person.id}
            className="technician"
            aria-pressed={ticket.assigned_to === person.id}
            disabled={change.isPending || ticket.status === "done" || ticket.assigned_to === person.id}
            onClick={() => change.mutate({ assigned_to: person.id })}
          >
            <span>{person.name} — {person.trade}</span>
            {ticket.assigned_to === person.id && <span>Assigned</span>}
          </button>
        ))}
      </section>
      {ticket.photo_status === "pending" && <p>Processing photo. Refresh to check again.</p>}
      {ticket.photo_status === "failed" && <p>Photo unavailable.</p>}
      {ticket.has_photo &&
        (photo.data ? (
          <img alt="Maintenance request" className="request-photo" src={photo.data.uri} />
        ) : photo.error ? (
          <button onClick={() => photo.refetch()}>Retry photo</button>
        ) : (
          <p>Loading photo…</p>
        ))}
      <p>Submitted {date(ticket.created_at)}</p>
      {ticket.status === "assigned" && (
        <button
          disabled={change.isPending}
          onClick={() => change.mutate({ status: "in_progress" })}
        >
          Start work
        </button>
      )}
      {ticket.status === "in_progress" && (
        <button disabled={change.isPending} onClick={() => change.mutate({ status: "done" })}>
          Mark resolved
        </button>
      )}
      {change.error && <p role="alert">{message(change.error)}</p>}
    </aside>
  )
}

export default function Queue({ api }: { api: Api }) {
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [selected, select] = useState<number>()
  const tickets = useQuery({
    queryKey: ["tickets", status, page],
    queryFn: () => api.list(page, status),
  })
  const team = useQuery({ queryKey: ["technicians"], queryFn: api.staff })
  const rows = tickets.data?.results ?? []
  const ticket = rows.find((item) => item.id === selected) ?? rows[0]
  return (
    <main className="workspace">
      <div className="row">
        <h1>Maintenance requests</h1>
        <button
          className="quiet"
          onClick={() => {
            tickets.refetch()
            team.refetch()
          }}
        >
          <RefreshCw size={16} />
          {tickets.isFetching ? "Loading…" : "Refresh"}
        </button>
      </div>
      <nav>
        {Object.entries({ "": "All requests", ...labels }).map(([value, label]) => (
          <button
            key={value}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value)
              setPage(1)
              select(undefined)
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {tickets.error || team.error ? (
        <p role="alert">{message(tickets.error || team.error)} Use Refresh to retry.</p>
      ) : tickets.isPending || team.isPending ? (
        <p>Loading requests…</p>
      ) : !ticket ? (
        <p>No requests in this view.</p>
      ) : (
        <div className="columns">
          <section className="list">
            {rows.map((item) => (
              <button
                className="item"
                key={item.id}
                aria-pressed={ticket.id === item.id}
                onClick={() => select(item.id)}
              >
                <div>
                  <small>
                    #{item.id} · {date(item.created_at)}
                  </small>
                  <h3>{item.title}</h3>
                  {item.location}
                </div>
                <Badge status={item.status} />
              </button>
            ))}
          </section>
          <Detail key={ticket.id} ticket={ticket} team={team.data} api={api} />
        </div>
      )}
      {(page > 1 || (tickets.data?.count ?? 0) > 20) && (
        <footer>
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          Page {page}
          <button
            disabled={page * 20 >= (tickets.data?.count ?? 0)}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </footer>
      )}
    </main>
  )
}
