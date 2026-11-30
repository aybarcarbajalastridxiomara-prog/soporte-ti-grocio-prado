/** El acceso vive en memoria. La sesión autorizada puede guardar su renovación en la pestaña. */
export type SesionReal = {
  access_token: string
  refresh_token: string
  expires_in: number
}

export class SesionExpirada extends Error {
  constructor() { super("La sesión terminó. Inicia sesión nuevamente.") }
}

export class GestorSesion {
  private sesion: SesionReal | null = null
  private vence = 0
  private generacion = 0
  private tokens = new Set<string>()
  private renovacion: Promise<string> | null = null
  private recordada = false
  alExpirar: (() => void) | null = null

  constructor(
    private renovarToken: (refresh: string) => Promise<SesionReal>,
    private almacenamiento?: { leer: () => string | null; escribir: (refresh: string | null) => void },
  ) {}

  establecer(sesion: SesionReal) {
    this.limpiar()
    this.guardar(sesion)
  }

  private guardar(sesion: SesionReal) {
    this.sesion = sesion
    this.tokens.add(sesion.access_token)
    this.vence = Date.now() + sesion.expires_in * 1000
    if (this.recordada) this.almacenamiento?.escribir(sesion.refresh_token)
  }

  recordarEnPestana(token: string) {
    const sesion = this.validar(token)
    this.recordada = true
    this.almacenamiento?.escribir(sesion.refresh_token)
  }

  olvidarPestana() {
    this.recordada = false
    this.almacenamiento?.escribir(null)
  }

  async restaurar(): Promise<SesionReal | null> {
    const refresh = this.almacenamiento?.leer()
    if (!refresh) return null
    const generacion = this.generacion
    const sesion = await this.renovarToken(refresh)
    if (generacion !== this.generacion) throw new SesionExpirada()
    this.recordada = true
    this.guardar(sesion)
    return sesion
  }

  limpiar() {
    this.generacion++
    this.olvidarPestana()
    this.sesion = null
    this.tokens.clear()
    this.renovacion = null
    this.vence = 0
  }

  expirar(): never {
    this.limpiar()
    this.alExpirar?.()
    throw new SesionExpirada()
  }

  private validar(token: string) {
    if (!this.sesion || !this.tokens.has(token)) throw new SesionExpirada()
    return this.sesion
  }

  esSesionActual(token: string): boolean {
    return this.sesion !== null && this.tokens.has(token)
  }

  async obtenerToken(token: string): Promise<string> {
    const sesion = this.validar(token)
    if (Date.now() >= this.vence - 60000) return this.renovar(sesion.access_token)
    return sesion.access_token
  }

  renovar(token: string): Promise<string> {
    const sesion = this.validar(token)
    // Otra petición ya renovó el token que recibió un 401.
    if (token !== sesion.access_token) return Promise.resolve(sesion.access_token)
    if (this.renovacion) return this.renovacion
    const generacion = this.generacion
    const promesa = (async () => {
      try {
        const nueva = await this.renovarToken(sesion.refresh_token)
        if (generacion !== this.generacion) throw new SesionExpirada()
        this.guardar(nueva)
        return nueva.access_token
      } catch (error) {
        if (generacion === this.generacion && error instanceof SesionExpirada) this.expirar()
        throw error
      } finally {
        if (generacion === this.generacion) this.renovacion = null
      }
    })()
    this.renovacion = promesa
    return promesa
  }
}
