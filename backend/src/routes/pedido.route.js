import { Router } from 'express'
import { listarPedidos, cambiarEstadoPedido, obtenerPedido, crearPedido, listarPedidosCliente,listarTodosPedidosAdmin } from '../controllers/pedido.controller.js'
import { verificarToken } from '../middleware/auth.middleware.js'

const router = Router()

// Rutas de pedidos.
// Se mezclan endpoints de emprendedora, cliente y admin; todos requieren token.
// La lógica/permiso fino de algunas acciones se valida en el controlador.
router.get('/api/pedidos',           verificarToken, listarPedidos)            // Pedidos de la emprendedora
router.get('/api/pedidos/:id',       verificarToken, obtenerPedido)            // Detalle de pedido
router.put('/api/pedidos/:id/estado',verificarToken, cambiarEstadoPedido)      // Cambio de estado logístico
router.post('/api/cliente/pedidos',  verificarToken, crearPedido)              // Crear pedido(s) desde carrito (cliente)
router.get('/api/cliente/pedidos',   verificarToken, listarPedidosCliente)     // Historial/seguimiento del cliente
router.get('/api/admin/pedidos', verificarToken, listarTodosPedidosAdmin)      // Listado global admin

export default router