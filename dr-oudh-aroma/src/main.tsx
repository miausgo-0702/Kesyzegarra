import { StrictMode, lazy, Suspense } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Route, Routes } from "react-router-dom"
import { Toaster } from "sonner"
import "./index.css"
import { StoreProvider } from "@/lib/store"
import SiteLayout from "@/components/site/layout"
import Home from "@/pages/Home"

const Catalog = lazy(() => import("@/pages/Catalog"))
const PerfumePage = lazy(() => import("@/pages/PerfumePage"))
const Lab = lazy(() => import("@/pages/Lab"))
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
      <img src="/logo.png" alt="Cargando" className="size-16 animate-pulse rounded-full ring-1 ring-gold/40" />
    </div>
  )
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 pb-16 pt-44 text-center">
      <p className="font-serif text-7xl text-gold-gradient">404</p>
      <p className="mt-3 text-muted-foreground">Esta página no existe.</p>
      <a href="/" className="mt-6 inline-block text-gold-soft underline underline-offset-4">Volver al inicio</a>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/catalogo" element={<Catalog />} />
              <Route path="/perfume/:slug" element={<PerfumePage />} />
              <Route path="/laboratorio" element={<Lab />} />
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
      </StoreProvider>
    </BrowserRouter>
    <Toaster theme="dark" position="bottom-center" richColors />
  </StrictMode>,
)
