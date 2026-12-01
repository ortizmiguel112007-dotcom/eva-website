import { Router } from 'express'
import { crearItem, obtenerItems, obtenerItemPorId, actualizarItem, eliminarItem, obtenerProductosPublicos, toggleVisible, listarTodosAdmin, listarMisItems,aprobarProducto } from '../controllers/producto.controller.js'
import { upload } from '../middleware/upload.middleware.js'
import { verificarToken } from '../middleware/auth.middleware.js'

const router = Router()

// -----------------------------------------------------------------------------
// RUTAS PRODUCTOS / ITEMS
// -----------------------------------------------------------------------------
// Mezcla endpoints públicos, de emprendedora y de administración.
// Importante: rutas específicas (/mis-items, /admin/todos) van antes de "/:id"
// para evitar que Express las interprete como ID.
router.post('/crearitem',              verificarToken, upload.single('imagen'), crearItem) // Crear producto/servicio (emprendedora)
router.get('/mis-items',               verificarToken, listarMisItems)          // Listado propio de emprendedora
router.get('/admin/todos',             verificarToken, listarTodosAdmin)        // Moderación/admin: listado general
router.get('/seccion/:id_seccion',     obtenerItems)                            // Público: items por sección
router.get('/tienda/:id_emprendedora', obtenerProductosPublicos)                // Público: vitrina de emprendedora
router.patch('/:id/visible',           verificarToken, toggleVisible)           // Cambiar visibilidad
router.get('/:id',                     obtenerItemPorId)                        // Detalle (dejar al final por colisión con rutas fijas)
router.put('/:id',                     verificarToken, upload.single('imagen'), actualizarItem) // Actualizar producto
router.delete('/:id',                  verificarToken, eliminarItem)           // Deshabilitar/rechazar (soft delete)
router.patch('/:id/aprobar', verificarToken, aprobarProducto)                    // Aprobación admin

export default router