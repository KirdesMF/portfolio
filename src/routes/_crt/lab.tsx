import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_crt/lab')({
  component: LabLayout,
})

function LabLayout() {
  return <Outlet />
}
