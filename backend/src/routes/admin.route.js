import { Router } from 'express'
import {
  GetUsuarios, CreateUsuarioAdmin, UpdateUsuario,
  ToggleEstadoUsuario, aprobarEmprendedora, rechazarEmprendedora, cambiarRol, listarAuditoria,
} from '../controllers/admin.controller.js'
import { verificarToken } from '../middleware/auth.middleware.js'

const router = Router()

// -----------------------------------------------------------------------------
// RUTAS ADMIN - USUARIOS / AUDITORÍA
// -----------------------------------------------------------------------------
// Todas las rutas requieren token válido y rol admin.
// El middleware de auth normaliza "administrador" -> "admin", por eso se compara con "admin".
const soloAdmin = (req, res, next) => {
  if (req.user?.rol !== 'admin') return res.status(403).json({ error: 'No autorizado' })
  next()
}

// Gestión de usuarios (listado, creación, edición, estado, aprobación/rechazo, rol)
router.get('/admin/usuarios',              verificarToken, soloAdmin, GetUsuarios)
router.post('/admin/usuarios/create',      verificarToken, soloAdmin, CreateUsuarioAdmin)
router.put('/admin/usuarios/:id',          verificarToken, soloAdmin, UpdateUsuario)
router.patch('/admin/usuarios/:id/estado', verificarToken, soloAdmin, ToggleEstadoUsuario)
router.put('/admin/usuarios/:id/aprobar',  verificarToken, soloAdmin, aprobarEmprendedora)
router.put('/admin/usuarios/:id/rechazar', verificarToken, soloAdmin, rechazarEmprendedora)
router.put('/admin/usuarios/:id/rol',      verificarToken, soloAdmin, cambiarRol)

// Consulta de auditoría administrativa
router.get('/admin/auditoria',             verificarToken, soloAdmin, listarAuditoria)

export default router