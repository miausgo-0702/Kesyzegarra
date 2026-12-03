import FernlyDashboard from "@/components/ui/fernly-project-dashboard"
import { useStore } from "@/lib/store"

/** Tablero del equipo (Fernly) con el dorado de la marca. */
export default function Team() {
  const { user } = useStore()
  return <FernlyDashboard accent="#9c7a35" workspaceName="Dr Oudh" userName={user?.name ?? "Dr Oudh"} theme="dark" />
}
