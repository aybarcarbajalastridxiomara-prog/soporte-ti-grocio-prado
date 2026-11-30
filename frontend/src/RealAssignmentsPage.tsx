import { useEffect, useState } from "react"
import { solicitarAPI, type IncidenciaReal } from "./api"
import RealAssignment from "./RealAssignment"
import RealTicketList, { fechaRegistro } from "./RealTicketList"
import { PaginacionLocal, usePaginacionLocal, BannerInstitucional, Icon, MarcaObligatoria } from "./RealUI"
import { useActualizacionAutomatica } from "./useActualizacionAutomatica"

type Evento = { id: string; accion: string; descripcion: string; fecha_registro: string }
type Props = { token: string; incidencias: IncidenciaReal[]; cargando: boolean; actualizado: string; actualizar: () => void; abrirDetalle: (t: IncidenciaReal) => void }
export default function RealAssignmentsPage({ token, incidencias, cargando, actualizado, actualizar, abrirDetalle }: Props) {
  const [seleccion, setSeleccion] = useState("")
  const [eventos, setEventos] = useState<Evento[]>([])
  const [error, setError] = useState("")
  const [recarga, setRecarga] = useState(0)
  const [consultando, setConsultando] = useState(false)
  const historial = usePaginacionLocal(eventos)
  const abiertas = incidencias.filter(t => t.estado !== "Cerrado")
  const seleccionActiva = abiertas.some(t => t.id === seleccion) ? seleccion : ""
  async function cargarHistorial(signal: AbortSignal) {
    const lista = await solicitarAPI<Evento[]>(`/api/incidencias/${encodeURIComponent(seleccion)}/historial`, token, { signal })
    if (!signal.aborted) { setEventos(lista.filter(e => /ASIGNACION|TOMA/.test(e.accion))); setError("") }
  }
  useEffect(() => {
    setEventos([]); setError(""); setConsultando(Boolean(seleccion))
    if (!seleccion) return
    const control = new AbortController()
    void cargarHistorial(AbortSignal.any([control.signal, AbortSignal.timeout(30_000)]))
      .catch(e => { if (!control.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo consultar el historial.") })
      .finally(() => { if (!control.signal.aborted) setConsultando(false) })
    return () => control.abort()
  }, [seleccion, token, recarga])
  useActualizacionAutomatica(Boolean(seleccion) && !consultando, cargarHistorial, seleccion)
  return <div className="incident-directory">
    <BannerInstitucional icono="user-add" titulo="Asignación de incidencias" descripcion="Distribuye las incidencias al equipo técnico y da seguimiento a su atención." />
    <RealAssignment token={token} ticketId={seleccionActiva} onAsignada={() => { actualizar(); setRecarga(n => n + 1) }} selectorIncidencia={<label><span>Incidencia<MarcaObligatoria /></span><select aria-label="Seleccionar incidencia para asignación" aria-required="true" value={seleccionActiva} onChange={e => { setSeleccion(e.target.value); historial.reiniciar() }}><option value="">Seleccione una incidencia</option>{abiertas.map(t => <option key={t.id} value={t.id}>{t.codigo} · {t.asunto}</option>)}</select></label>} />
    {seleccion && <section className="card"><h3>Historial de asignaciones</h3>{consultando ? <p role="status">Consultando historial…</p> : error ? <p role="alert" className="field-error">{error}</p> : eventos.length ? <><ol className="real-history">{historial.registros.map(e => <li key={e.id}><b>{e.accion}</b><p>{e.descripcion}</p><small>{fechaRegistro(e.fecha_registro)}</small></li>)}</ol><PaginacionLocal {...historial} /></> : <p className="help">No hay asignaciones registradas para esta incidencia.</p>}</section>}
    <RealTicketList vistaCompleta={{ modo: "asignaciones" }} titulo="Incidencias y asignaciones" incidencias={incidencias} cargando={cargando} disponible={Boolean(actualizado)} actualizado={actualizado} abrirDetalle={abrirDetalle}
      accion={<button className="outline" disabled={cargando} onClick={actualizar}><Icon name="refresh" />Actualizar</button>} />
  </div>
}
