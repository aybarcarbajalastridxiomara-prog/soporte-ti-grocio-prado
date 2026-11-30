import { useEffect, useRef } from "react"

export function useActualizacionAutomatica(habilitada: boolean, actualizar: (signal: AbortSignal) => Promise<void>, alcance?: unknown) {
  const consultar = useRef(actualizar)
  useEffect(() => { consultar.current = actualizar }, [actualizar])
  useEffect(() => {
    if (!habilitada) return
    let consulta: AbortController | null = null
    async function refrescar() {
      if (document.visibilityState !== "visible" || consulta) return
      const control = new AbortController()
      consulta = control
      try {
        await consultar.current(AbortSignal.any([control.signal, AbortSignal.timeout(20_000)]))
      } catch { /* Se conservan los datos visibles hasta la siguiente consulta. */ }
      finally { consulta = null }
    }
    const intervalo = window.setInterval(refrescar, 30_000)
    window.addEventListener("focus", refrescar)
    document.addEventListener("visibilitychange", refrescar)
    return () => {
      consulta?.abort()
      window.clearInterval(intervalo)
      window.removeEventListener("focus", refrescar)
      document.removeEventListener("visibilitychange", refrescar)
    }
  }, [habilitada, alcance])
}
