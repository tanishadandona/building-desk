export const labels = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In progress",
  done: "Resolved",
}
export type Status = keyof typeof labels
export type Draft = { title: string; location: string; description: string }
export type Review = { category: string; priority: string }
export type Ticket = Draft & {
  category: string | null
  priority: string | null
  id: number
  status: Status
  has_photo: boolean
  photo_status: "none" | "pending" | "ready" | "failed"
  assigned_to: number | null
  technician: Pick<Technician, "name" | "trade"> | null
  created_at: string
  updated_at: string
}
export type Technician = { id: number; name: string; trade: string }
export type Staff = { id: number; username: string }
