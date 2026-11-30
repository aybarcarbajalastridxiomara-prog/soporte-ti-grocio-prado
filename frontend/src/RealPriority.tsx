import { useEffect, useState, type FormEvent } from "react"
import type { Rol } from "./api"
import { Icon, MarcaObligatoria } from "./RealUI"
import { consultarPrioridad, establecerPrioridad, type ContextoPrioridad, type Prioridad } from "./tiOperations"

const escritura = import.meta.env.VITE_PERMITIR_ASIGNACION_REAL === "true"

export default function RealPriority({ token, ticketId, rol, oficial, soloLectura, onActualizada }: {
  token: string; ticketId: string; rol: Rol; oficial: string | null
  soloLectura: boolean; onActualizada: () => void
}) {
  const [contexto, setContexto] = useState<ContextoPrioridad | null>(null)
  const [prioridad, setPrioridad] = useState<Prioridad | "">("")
  const [motivo, setMotivo] = useState("")
  const [error, setError] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [recarga, setRecarga] = useState(0)
  useEffect(() => {
    let vigente = true
    setContexto(null)
    consultarPrioridad(token, ticketId).then(c => {
      if (!vigente) return
      setContexto(c)
      setPrioridad((["Alta", "Media", "Baja"].includes(c.oficial || "") ? c.oficial : c.provisional || c.sugerida || "") as Prioridad | "")
    }).catch(e => { if (vigente) setError(e instanceof Error ? e.message : "No se pudo consultar la prioridad.") })
    return () => { vigente = false }
  }, [token, ticketId, recarga])
  const oficialVisible = oficial ?? contexto?.oficial ?? null
  const autorizado = !soloLectura && oficialVisible === null &&
    (rol === "JEFE" || rol === "ASISTENTE") && contexto?.puede_establecer
  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!escritura || !autorizado || !contexto || !prioridad || ocupado) return
    setOcupado(true); setError("")
    try {
      const actual = await consultarPrioridad(token, ticketId)
      if (!actual.puede_establecer || actual.version !== contexto.version || actual.ciclo_actual !== contexto.ciclo_actual || actual.oficial !== contexto.oficial || actual.operacion !== contexto.operacion) {
        throw new Error("La prioridad o la autorización cambiaron. Actualiza antes de continuar.")
      }
      setContexto(await establecerPrioridad(token, ticketId, contexto, prioridad, motivo))
      setMotivo(""); onActualizada()
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo registrar la prioridad."); setRecarga(n => n + 1) }
    finally { setOcupado(false) }
  }
  return <section className="card real-form real-operation" aria-label="Evaluación de prioridad">
    <h3><Icon name="login-ticket" />Prioridad de la incidencia</h3>
    <div className="form-row priority-summary">
      <p>Oficial: <strong>{oficialVisible ?? "Pendiente de evaluación"}</strong></p>
      <p>Sugerida por impacto: <strong>{contexto ? contexto.sugerida ?? "Pendiente de evaluación" : error ? "No disponible" : "Consultando…"}</strong></p>
    </div>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {contexto && <>
      {!soloLectura && !oficialVisible && contexto.revision_pendiente && <div className="notice" role="status"><b>Provisional: {contexto.provisional} · pendiente de revisión del JEFE</b><p>{contexto.justificacion}</p></div>}
      {autorizado && <form onSubmit={guardar}><fieldset disabled={ocupado || !escritura}>
        <label><span>Prioridad a {contexto.operacion === "provisional" ? "proponer" : "confirmar"}<MarcaObligatoria /></span><select required value={prioridad} onChange={e => setPrioridad(e.target.value as Prioridad | "")}><option value="">Seleccione</option><option>Alta</option><option>Media</option><option>Baja</option></select></label>
        <label><span>Justificación<MarcaObligatoria /></span><textarea required minLength={5} maxLength={1000} rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
        <button className="primary" disabled={!prioridad || motivo.trim().length < 5} type="submit">{ocupado ? "Registrando…" : contexto.operacion === "provisional" ? "Registrar prioridad provisional" : "Confirmar prioridad oficial"}</button>
      </fieldset>{!escritura && <p className="notice">La edición de prioridad está deshabilitada en la configuración actual.</p>}</form>}
    </>}
  </section>
}
