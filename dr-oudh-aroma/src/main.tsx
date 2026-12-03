import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Route, Routes } from "react-router-dom"
import { Toaster } from "sonner"
import "./index.css"
import Home from "@/pages/Home"
import Panel from "@/pages/Panel"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/panel" element={<Panel />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </BrowserRouter>
    <Toaster theme="dark" position="bottom-center" richColors />
  </StrictMode>,
)
