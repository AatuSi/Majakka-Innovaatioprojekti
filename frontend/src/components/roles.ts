import type { UserRole } from '../client'

/** How each role is shown to people, in the order the admin picks them. */
export const roleLabels: Record<UserRole, string> = {
  user: 'Opiskelija',
  teacher: 'Opettaja',
  admin: 'Ylläpitäjä',
}

export const roles = Object.keys(roleLabels) as UserRole[]
