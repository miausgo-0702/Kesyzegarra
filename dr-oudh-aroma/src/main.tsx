import { StrictMode, lazy, Suspense } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, HashRouter, Route, Routes } from "react-router-dom"
import { Toaster } from "sonner"
import "./index.css"
import { StoreProvider } from "@/lib/store"
import { BagProvider } from "@/lib/bag"
import { asset } from "@/lib/utils"

// En la demo estática (sin servidor) usamos rutas con # para que funcione en cualquier hosting.
const Router = import.meta.env.VITE_DEMO ? HashRouter : BrowserRouter
import SiteLayout from "@/components/site/layout"
import Home from "@/pages/Home"

const Catalog = lazy(() => import("@/pages/Catalog"))
const PerfumePage = lazy(() => import("@/pages/PerfumePage"))
const Lab = lazy(() => import("@/pages/Lab"))
const Notes = lazy(() => import("@/pages/Notes"))
const Contact = lazy(() => import("@/pages/Contact"))
const Auth = lazy(() => import("@/pages/Auth"))
const Account = lazy(() => import("@/pages/Account"))
const AdminLayout = lazy(() => import("@/pages/admin/AdminLayout"))
const Overview = lazy(() => import("@/pages/admin/Overview"))
const Perfumes = lazy(() => import("@/pages/admin/Perfumes"))
const Messages = lazy(() => import("@/pages/admin/Messages"))
const Clients = lazy(() => import("@/pages/admin/Clients"))
const SettingsPage = lazy(() => import("@/pages/admin/SettingsPage"))
const Team = lazy(() => import("@/pages/admin/Team"))

function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <img src={asset("/logo.png")} alt="Cargando" className="size-16 animate-pulse rounded-full ring-2 ring-primary" />
    </div>
  )
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 pb-16 pt-44 text-center">
      <p className="font-display text-[9rem] leading-none text-gold-gradient">404</p>
      <p className="mt-3 text-muted-foreground">Esta página no existe.</p>
      <a href={import.meta.env.BASE_URL} className="mt-6 inline-block font-bold text-primary underline underline-offset-4">Volver al inicio</a>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Router>
      <StoreProvider>
        <BagProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/catalogo" element={<Catalog />} />
              <Route path="/perfume/:slug" element={<PerfumePage />} />
              <Route path="/laboratorio" element={<Lab />} />
              <Route path="/notas" element={<Notes />} />
              <Route path="/contacto" element={<Contact />} />
              <Route path="/ingresar" element={<Auth mode="login" />} />
              <Route path="/registro" element={<Auth mode="register" />} />
              <Route path="/cuenta" element={<Account />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Overview />} />
              <Route path="perfumes" element={<Perfumes />} />
              <Route path="mensajes" element={<Messages />} />
              <Route path="clientes" element={<Clients />} />
              <Route path="ajustes" element={<SettingsPage />} />
              <Route path="equipo" element={<Team />} />
            </Route>
          </Routes>
        </Suspense>
        </BagProvider>
      </StoreProvider>
    </Router>
    <Toaster theme="light" position="bottom-center" richColors />
  </StrictMode>,
)
