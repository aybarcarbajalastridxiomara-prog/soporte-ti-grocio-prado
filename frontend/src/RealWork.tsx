import { useEffect, useState } from "react"
import { listarIncidenciasReales, type IncidenciaReal } from "./api"
import RealTicketList from "./RealTicketList"
import { BannerInstitucional, Icon } from "./RealUI"
import { useActualizacionAutomatica } from "./useActualizacionAutomatica"

export default function RealWork({ token, abrirDetalle }: { token: string; abrirDetalle: (t: IncidenciaReal) => void }) {
  const [incidencias, setIncidencias] = useState<IncidenciaReal[]>([])
  const [cargando, setCargando] = useState(true)
  const [disponible, setDisponible] = useState(false)
  const [error, setError] = useState("")
  const [recarga, setRecarga] = useState(0)
  async function cargar(signal: AbortSignal) {
    const lista = await listarIncidenciasReales(token, { misAtenciones: true }, signal)
    if (!signal.aborted) { setIncidencias(lista); setDisponible(true); setError("") }
  }
  useEffect(() => {
    const control = new AbortController()
    setCargando(true); setDisponible(false); setError(""); setIncidencias([])
    void cargar(AbortSignal.any([control.signal, AbortSignal.timeout(30_000)]))
      .catch(e => { if (!control.signal.aborted) setError(e instanceof Error ? e.message : "No se pudieron consultar tus atenciones.") })
      .finally(() => { if (!control.signal.aborted) setCargando(false) })
    return () => control.abort()
  }, [token, recarga])
  useActualizacionAutomatica(!cargando, cargar, token)
  return <div className="incident-directory incident-work">
    <BannerInstitucional icono="login-headset" titulo="Mis atenciones" descripcion="Gestiona y documenta la atención de tus incidencias asignadas." />
    {error && <p role="alert" className="auth-error">{error}</p>}
    <RealTicketList vistaCompleta={{ modo: "atenciones" }} titulo="Incidencias asignadas a mí" tituloVacio="No tienes incidencias asignadas"
      descripcion="Últimos 50 registros con asignación activa propia" incidencias={incidencias} cargando={cargando} disponible={disponible} abrirDetalle={abrirDetalle}
      accion={<button className="outline" disabled={cargando} onClick={() => setRecarga(n => n + 1)}><Icon name="refresh" />Actualizar</button>} />
  </div>
}
