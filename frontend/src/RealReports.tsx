import { useEffect, useRef, useState, type FormEvent } from "react"
import type { IncidenciaReal } from "./api"
import { Badge, BannerInstitucional, Icon, VerIncidencia } from "./RealUI"
import { useActualizacionAutomatica } from "./useActualizacionAutomatica"
import { consultarCatalogosReporte, consultarReporte, descargarReporte, filtrosVacios,
  type CatalogosReporte, type FiltrosReporte, type GrupoReporte, type ReporteReal } from "./reportes"

const fecha = (valor: string) => new Date(valor).toLocaleString("es-PE", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Lima",
})
const mensaje = (e: unknown) => e instanceof Error ? e.message : "No se pudo consultar el reporte."

function Desglose({ titulo, grupos, icono }: { titulo: string; grupos: GrupoReporte[]; icono: string }) {
  const maximo = grupos.reduce((max, grupo) => Math.max(max, grupo.total), 1)
  return <section className="card report-breakdown"><h3><Icon name={icono} />{titulo}</h3>{grupos.length ? <ul>{grupos.map(g =>
    <li key={g.id ?? g.nombre}><div><span>{g.nombre || "No disponible"}</span><b>{g.total}</b></div>
      <div className="report-bar" aria-hidden="true"><span style={{ width: `${g.total / maximo * 100}%` }} /></div></li>)}</ul>
    : <p className="help">Sin coincidencias para estos filtros.</p>}</section>
}

export default function RealReports({ token, abrirDetalle }: { token: string; abrirDetalle: (t: IncidenciaReal) => void }) {
  const [borrador, setBorrador] = useState<FiltrosReporte>({ ...filtrosVacios })
  const [aplicados, setAplicados] = useState<FiltrosReporte>({ ...filtrosVacios })
  const [catalogos, setCatalogos] = useState<CatalogosReporte | null>(null)
  const [reporte, setReporte] = useState<ReporteReal | null>(null)
  const [pagina, setPagina] = useState(1)
  const [tamano, setTamano] = useState(25)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState("")
  const [errorCatalogos, setErrorCatalogos] = useState("")
  const [exportando, setExportando] = useState(false)
  const [errorExportacion, setErrorExportacion] = useState("")
  const [estadoDescarga, setEstadoDescarga] = useState("")
  const [recarga, setRecarga] = useState(0)
  const descarga = useRef<AbortController | null>(null)
  const generacion = useRef(0)
  const pendiente = JSON.stringify(borrador) !== JSON.stringify(aplicados)

  async function cargarReporte(signal: AbortSignal) {
    const datos = await consultarReporte(token, aplicados, pagina, tamano, signal)
    if (signal.aborted) return
    const ultima = Math.max(1, datos.total_paginas)
    if (pagina > ultima) { setPagina(ultima); return }
    setReporte(datos)
    setError("")
  }

  useEffect(() => {
    const controller = new AbortController()
    setCatalogos(null); setErrorCatalogos("")
    consultarCatalogosReporte(token, controller.signal).then(datos => { if (!controller.signal.aborted) setCatalogos(datos) }).catch(e => {
      if (!controller.signal.aborted) setErrorCatalogos(mensaje(e))
    })
    return () => controller.abort()
  }, [token, recarga])

  useEffect(() => {
    const controller = new AbortController()
    setCargando(true); setError(""); setReporte(null); setErrorExportacion(""); setEstadoDescarga("")
    void cargarReporte(controller.signal)
      .catch(e => { if (!controller.signal.aborted) setError(mensaje(e)) })
      .finally(() => { if (!controller.signal.aborted) setCargando(false) })
    return () => controller.abort()
  }, [token, aplicados, pagina, tamano, recarga])

  useActualizacionAutomatica(!cargando && !exportando, cargarReporte, aplicados)

  useEffect(() => () => { generacion.current++; descarga.current?.abort() }, [token])

  function filtrar(evento: FormEvent) {
    evento.preventDefault()
    setPagina(1); setAplicados({ ...borrador })
  }

  function limpiar() {
    setPagina(1); setBorrador({ ...filtrosVacios }); setAplicados({ ...filtrosVacios })
  }

  async function exportarPdf() {
    if (exportando || cargando || pendiente || !reporte?.exportacion.formatos.includes("pdf")) return
    const controller = new AbortController()
    descarga.current = controller
    const vigente = generacion.current
    setExportando(true); setErrorExportacion(""); setEstadoDescarga("")
    try {
      const archivo = await descargarReporte(token, aplicados, "pdf", controller.signal)
      if (controller.signal.aborted || vigente !== generacion.current) return
      const url = URL.createObjectURL(archivo)
      const enlace = document.createElement("a")
      enlace.href = url; enlace.download = "grocio-prado-incidencias.pdf"
      document.body.appendChild(enlace); enlace.click(); enlace.remove()
      // Dar tiempo al navegador para iniciar la descarga antes de liberar el buffer.
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setEstadoDescarga("PDF generado con todas las coincidencias.")
    } catch (e) { if (!controller.signal.aborted && vigente === generacion.current) setErrorExportacion(mensaje(e)) }
    finally { if (vigente === generacion.current) { setExportando(false); descarga.current = null } }
  }

  const excesivo = !!reporte && reporte.resumen.total > reporte.exportacion.maximo_filas
  const bloquear = cargando || !reporte || pendiente || !!exportando || excesivo
  const campo = (clave: keyof FiltrosReporte, valor: string) => setBorrador(f => ({ ...f, [clave]: valor }))
  const primero = reporte?.incidencias.length ? (reporte.pagina - 1) * reporte.tamano_pagina + 1 : 0
  const ultimo = primero && reporte ? primero + reporte.incidencias.length - 1 : 0

  return <div className="real-reports">
    <BannerInstitucional icono="reports" titulo="Reportes institucionales" descripcion="Consulta y exporta el consolidado de incidencias municipales." />
    <section className="card report-filter-card" aria-labelledby="report-filter-title">
      <div className="section-head">
        <h3 id="report-filter-title"><Icon name="filter" />Filtros del reporte</h3>
        <div className="real-actions">
          <button className="outline" type="button" disabled={cargando || exportando} onClick={() => setRecarga(n => n + 1)}><Icon name="refresh" />Actualizar</button>
          <button className="outline" type="button" disabled={bloquear || !reporte?.exportacion.formatos.includes("pdf")} onClick={() => void exportarPdf()}><Icon name="download" />{exportando ? "Generando PDF…" : "Exportar PDF"}</button>
        </div>
      </div>
      <form onSubmit={filtrar}><fieldset disabled={cargando || !!exportando} className="report-filters">
        <legend className="visually-hidden">Seleccionar filtros institucionales</legend>
        <label><span><Icon name="clock" />Desde</span><input type="date" value={borrador.desde} max={borrador.hasta || undefined} onChange={e => campo("desde", e.target.value)} /></label>
        <label><span><Icon name="clock" />Hasta</span><input type="date" value={borrador.hasta} min={borrador.desde || undefined} onChange={e => campo("hasta", e.target.value)} /></label>
        <label><span><Icon name="reports" />Área municipal</span><select disabled={!catalogos} value={borrador.area_id} onChange={e => campo("area_id", e.target.value)}><option value="">Todas las áreas</option>{catalogos?.areas.map(a => <option key={a.id} value={a.id}>{a.nombre}{!a.activo ? " (inactiva)" : ""}</option>)}</select></label>
        <label><span><Icon name="clipboard" />Estado</span><select value={borrador.estado} onChange={e => campo("estado", e.target.value)}><option value="">Todos los estados</option>{["Pendiente", "En revisión", "Cerrado"].map(e => <option key={e}>{e}</option>)}</select></label>
        <label><span><Icon name="login-ticket" />Prioridad oficial</span><select value={borrador.prioridad} onChange={e => campo("prioridad", e.target.value)}><option value="">Todas las prioridades</option>{["Alta", "Media", "Baja"].map(p => <option key={p}>{p}</option>)}<option value="sin_evaluar">Pendiente de evaluación</option><option value="no_clasificada">No clasificada</option></select></label>
        <label><span><Icon name="user" />Responsable actual o de cierre</span><select disabled={!catalogos} value={borrador.responsable_id} onChange={e => campo("responsable_id", e.target.value)}><option value="">Todos los responsables</option><option value="sin_responsable">Sin responsable</option>{catalogos?.responsables.map(p => <option key={p.id} value={p.id}>{p.nombre} · {p.rol}{!p.habilitado ? " (deshabilitado)" : ""}</option>)}</select></label>
      </fieldset><div className="report-filter-actions"><p className="help">{pendiente ? "Hay filtros pendientes de aplicar." : "Las estadísticas incluyen todas las coincidencias, no solo la página visible."}</p>
        <div className="real-actions"><button className="outline" type="button" disabled={cargando || !!exportando} onClick={limpiar}>Limpiar</button><button className="primary" type="submit" disabled={cargando || !!exportando}>Aplicar filtros</button></div></div></form>
    </section>
    {errorCatalogos && <p className="auth-error" role="alert">No se pudieron cargar las áreas o los responsables. Pulsa Actualizar para reintentar.</p>}
    {error && <div className="auth-error" role="alert">{error}</div>}
    {errorExportacion && <div className="auth-error" role="alert">{errorExportacion}</div>}
    {estadoDescarga && <p className="notice" role="status">{estadoDescarga}</p>}
    {excesivo && <p className="notice">La consulta tiene {reporte.resumen.total} coincidencias. Para exportar, reduce el período o filtra hasta {reporte.exportacion.maximo_filas} incidencias. La tabla y los totales siguen incluyendo todo el conjunto.</p>}
    {reporte && !reporte.exportacion.formatos.includes("pdf") && <p className="notice">La exportación a PDF no está disponible en este momento.</p>}
    {reporte && <div className="report-breakdowns"><Desglose titulo="Por área municipal" grupos={reporte.desgloses.areas} icono="reports" /><Desglose titulo="Por prioridad oficial" grupos={reporte.desgloses.prioridades} icono="clipboard" /><Desglose titulo="Por responsable" grupos={reporte.desgloses.responsables} icono="user" /></div>}
    <section className="card table-card report-results" aria-busy={cargando}><div className="section-head"><div><h3><Icon name="clipboard" />Incidencias del reporte {reporte && <span className="incident-count">{reporte.resumen.total} {reporte.resumen.total === 1 ? "coincidencia" : "coincidencias"}</span>}</h3><p>{reporte ? "Ordenadas por fecha de registro" : cargando ? "Consultando datos autorizados…" : "Consulta no disponible"}</p></div></div>
      <div className="table-wrap" role="region" tabIndex={0} aria-label="Incidencias del reporte institucional"><table className="real-ticket-table"><thead><tr>{["Código", "Asunto", "Área", "Registro", "Prioridad", "Estado", "Responsable", "Acciones"].map(c => <th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{reporte?.incidencias.map(t => <tr key={t.id}>
        <td><b className="code">{t.codigo}</b></td><td title={t.asunto}>{t.asunto}</td><td>{t.area_nombre || "Área no disponible"}</td><td>{fecha(t.fecha_registro)}</td><td><Badge>{t.prioridad || "Pendiente de evaluación"}</Badge>{!t.prioridad && t.prioridad_revision_pendiente && <small className="cell-caption">Provisional: {t.prioridad_provisional} · revisión JEFE</small>}</td><td><Badge>{t.estado}</Badge></td><td>{t.responsable_nombre || "Sin responsable"}{t.responsable_tipo === "cierre" && <small className="cell-caption">Cerrado por</small>}</td><td><VerIncidencia codigo={t.codigo} abrir={() => abrirDetalle(t)} /></td>
      </tr>)}</tbody></table></div>
      {(!reporte || !reporte.incidencias.length) && <div className="empty" role="status"><Icon name="reports" /><h3>{cargando ? "Preparando reporte…" : error ? "Reporte no disponible" : reporte?.resumen.total ? "Página sin registros" : "Sin incidencias para estos filtros"}</h3><p>{error ? "Actualiza para reintentar. Los errores no representan un total de cero." : "Conservamos las cabeceras y los totales reales, incluidos los ceros."}</p></div>}
      <div className="pagination report-pagination"><span>{reporte ? `${primero}–${ultimo} de ${reporte.resumen.total} coincidencias` : "Sin resultados disponibles"}</span>
        <div className="real-actions"><label>Por página<select aria-label="Registros por página" value={tamano} disabled={cargando || !!exportando} onChange={e => { setTamano(Number(e.target.value)); setPagina(1) }}>{[25, 50, 100].map(n => <option key={n}>{n}</option>)}</select></label>
          <button className="outline" disabled={cargando || !!exportando || !reporte || pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>Página {pagina} de {Math.max(1, reporte?.total_paginas || 0)}</span><button className="outline" disabled={cargando || !!exportando || !reporte || pagina >= reporte.total_paginas} onClick={() => setPagina(p => p + 1)}>Siguiente</button></div></div>
    </section>
  </div>
}
