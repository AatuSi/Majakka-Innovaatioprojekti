import { createFileRoute } from '@tanstack/react-router'
import { ClassroomPage } from '../../features/classroom'

export const Route = createFileRoute('/profile/classroom')({
  component: ClassroomPage,
  head: () => ({
    meta: [{ title: 'Luokka – Majakka' }],
  }),
})
