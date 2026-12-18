import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createApi, message } from "../../../../shared/services/axiosService"
import type { Ticket } from "../../../../shared/types"

type Props = { api: ReturnType<typeof createApi>; ticket: Ticket }

export default function RequestReview({ api, ticket }: Props) {
  const queries = useQueryClient()
  const [category, setCategory] = useState(ticket.category ?? "")
  const [priority, setPriority] = useState(ticket.priority ?? "")
  const suggest = useMutation({
    mutationFn: () => api.suggest(ticket.id),
    onSuccess: (result) => {
      setCategory(result.category)
      setPriority(result.priority)
    },
  })
  const save = useMutation({
    mutationFn: () => api.saveReview(ticket.id, { category, priority }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["tickets"] }),
  })

  if (ticket.status === "done") {
    return ticket.category && <p>{ticket.category} · {ticket.priority} priority</p>
  }

  const busy = suggest.isPending || save.isPending
  const unchanged = category === ticket.category && priority === ticket.priority
  return (
    <section className="review" aria-label="Request review">
      {!ticket.category && (
        <>
          <button className="quiet" disabled={busy || suggest.isSuccess} onClick={() => suggest.mutate()}>
            {suggest.isPending ? "Checking…" : "Suggest with AI"}
          </button>
          <small>
            {suggest.isSuccess
              ? "Check the suggestion before saving. You can change both fields."
              : "Optional. Sends maintenance keywords to Gemini."}
          </small>
          {suggest.error && <p role="alert">{message(suggest.error)}</p>}
        </>
      )}
      <div className="review-fields">
        <label>
          Category
          <select disabled={busy} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Choose</option>
            {["Electrical", "Plumbing", "AC Maintenance", "Housekeeping", "Other"].map(
              (name) => <option key={name}>{name}</option>,
            )}
          </select>
        </label>
        <label>
          Priority
          <select disabled={busy} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">Choose</option>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
      </div>
      <button disabled={busy || !category || !priority || unchanged} onClick={() => save.mutate()}>
        {save.isPending ? "Saving…" : unchanged ? "Saved" : "Save review"}
      </button>
      {save.error && <p role="alert">{message(save.error)}</p>}
    </section>
  )
}
