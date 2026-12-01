
import prisma from "../conexion.js";
import { aplicarDescuento } from "./reglasdescuento.controller.js";
import { crearNotificacion } from "./notificacion.controller.js";
import { soloEmprendedoraActiva } from "../utils/filtroEmprendedoraActiva.js";
import { registrarAuditoria } from "../services/auditoria.service.js";

// -----------------------------------------------------------------------------
// CONTROLADOR PRODUCTOS / ITEMS (ADMIN + EMPRENDEDORA)
// -----------------------------------------------------------------------------
// Maneja el ciclo de vida de productos/servicios:
// creación, listado, aprobación/rechazo, visibilidad, actualización y deshabilitación.
// Incluye reglas de negocio (duplicados, validaciones, permisos), notificaciones
// y auditoría para trazabilidad de acciones administrativas.
// -----------------------------------------------------------------------------

// POST /crearitem (emprendedora autenticada)
// Crea un producto/servicio en estado "pendiente" y visible=false.
// Valida sección, datos obligatorios, duplicados, duración y stock inicial.
// Registra auditoría y notifica a administradores para revisión.
export const crearItem = async (req, res) => {
  console.log("=== CREAR ITEM ===");
  console.log("USER:", req.user);
  console.log("BODY:", req.body);
  console.log("FILE:", req.file);

  try {
    const id_usuario = req.user.id;

    const emprendedora = await prisma.emprendedora.findUnique({
      where: { id_usuario },
      include: {
        secciones: { orderBy: { fecha_creacion: "asc" } },
      },
    });

    if (!emprendedora)
      return res.status(404).json({ error: "Emprendedora no encontrada" });
    if (!emprendedora.secciones.length)
      return res.status(404).json({ error: "No tienes sección creada" });

    let id_seccion =
      emprendedora.secciones.find((s) => !s.id_alianza)?.id_seccion ||
      emprendedora.secciones[0].id_seccion;

    if (req.body.id_seccion_alianza) {
      const seccionAlianza = await prisma.seccion.findFirst({
        where: { id_seccion: Number(req.body.id_seccion_alianza) },
        include: { alianza: { include: { participantes: true } } },
      });

      const participa = seccionAlianza?.alianza?.participantes?.some(
        (p) => p.id_usuario === id_usuario && p.autorizado,
      );

      if (seccionAlianza && participa) {
        id_seccion = seccionAlianza.id_seccion;
      }
    }

    const {
      nombre_producto,
      descripcion,
      precio,
      categoria,
      stock_minimo,
      cantidad,
      duracion,
      tipo,
    } = req.body;

    const imagen = req.file?.secure_url ?? null;

    // RN-014: La cantidad inicial no puede ser negativa
    if ((tipo || "producto") !== "servicio" && Number(cantidad) < 0) {
      return res.status(400).json({
        error: "La cantidad inicial no puede ser negativa.",
      });
    }

    // RN-006: No se permiten productos duplicados con el mismo nombre y categoría.
    const nombreLimpio = nombre_producto?.trim();
    const categoriaLimpia = categoria?.trim();

    if (!nombreLimpio || !categoriaLimpia) {
      return res.status(400).json({
        error: "El nombre y la categoría son obligatorios.",
      });
    }

    const productoExistente = await prisma.producto.findFirst({
      where: {
        OR: [{ id_creador: id_usuario }, { id_seccion }],
        nombre_producto: { equals: nombreLimpio, mode: "insensitive" },
        categoria: { equals: categoriaLimpia, mode: "insensitive" },
        estado_producto: {
          not: "inactivo",
        },
      },
    });

    if (productoExistente) {
      return res.status(409).json({
        error: "Ya existe un producto con ese nombre en esa categoría.",
      });
    }

    if (
      duracion !== undefined &&
      duracion !== "" &&
      (!Number.isInteger(Number(duracion)) || Number(duracion) <= 0)
    ) {
      return res.status(400).json({
        error:
          "La duración debe ser un número entero de minutos mayor que cero.",
      });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const producto = await tx.producto.create({
        data: {
          id_seccion,
          id_creador: id_usuario,
          nombre_producto: nombreLimpio,
          descripcion,
          precio: Number(precio),
          categoria: categoriaLimpia,
          imagen,
          stock_minimo: Number(stock_minimo) || 0,
          duracion:
            duracion === undefined || duracion === "" ? null : Number(duracion),
          tipo: tipo || "producto",
          estado_producto: "pendiente",
          visible: false,
        },
      });

      const esServicio = (tipo || "producto") === "servicio";

      const inventario = await tx.inventario.create({
        data: {
          id_producto: producto.id_producto,
          cantidad: esServicio ? 9999 : Number(cantidad) || 0,
          stock_minimo: esServicio ? 0 : Number(stock_minimo) || 0,
          stock_maximo: esServicio ? 9999 : 100,
        },
      });

      // Auditoría: creación del producto
      await registrarAuditoria({
        db: tx,
        usuarioId: id_usuario,
        registroId: producto.id_producto,
        tabla: "producto",
        accion: "CREAR",
        detalles: `Producto ${producto.tipo} creado: ${producto.nombre_producto}. Estado: pendiente de aprobación.`,
      });

      return { ...producto, inventario };
    });

    const admins = await prisma.user.findMany({
      where: { rol: { in: ["admin", "administrador"] } },
      select: { id: true },
    });

    await Promise.all(
      admins.map((a) =>
        crearNotificacion(
          a.id,
          "solicitud",
          "Nuevo producto pendiente",
          `La emprendedora ${req.user.nombre} ha publicado "${nombre_producto}" y está esperando aprobación.`,
          "/admin/productos",
        ),
      ),
    );

    return res.status(201).json(resultado);
  } catch (error) {
    console.error("Error al crear item:", error);
    return res.status(500).json({ error: "Error al crear el producto" });
  }
};

// GET /seccion/:id_seccion
// Lista items activos de una sección pública/consultable, con filtro opcional por categoría.
// Solo incluye productos de emprendedoras activas (filtro compartido).
export const obtenerItems = async (req, res) => {
  try {
    const id_seccion = Number(req.params.id_seccion);
    const categoria = req.query.categoria;

    const items = await prisma.producto.findMany({
      where: {
        id_seccion,
        estado_producto: "activo",
        ...soloEmprendedoraActiva,
        ...(categoria && { categoria }),
      },
      include: { inventario: true },
      orderBy: { nombre_producto: "asc" },
    });

    res.json(items);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener items" });
  }
};

// GET /:id
// Obtiene el detalle de un item por ID, incluyendo inventario, sección, alianza y emprendedora.
// Calcula descuento dinámico antes de responder (si aplica).
export const obtenerItemPorId = async (req, res) => {
  try {
    const item = await prisma.producto.findFirst({
      where: {
        id_producto: Number(req.params.id),
        ...soloEmprendedoraActiva,
      },
      include: {
        inventario: true,
        seccion: {
          include: {
            alianza: {
              include: {
                participantes: {
                  include: {
                    usuario: { select: { nombre: true } },
                  },
                },
              },
            },
            emprendedora: {
              include: {
                usuario: { select: { nombre: true, email: true } },
              },
            },
          },
        },
      },
    });

    if (!item) return res.status(404).json({ error: "Item no encontrado" });

    const stock = item.inventario?.cantidad ?? 0;
    const descuento = await aplicarDescuento(
      item.id_producto,
      item.precio,
      stock,
    );

    res.json({ ...item, descuento });
  } catch (error) {
    res.status(500).json({ error: "Error al obtener item" });
  }
};

// GET /tienda/:id_emprendedora
// Lista productos públicos activos y visibles de la tienda principal de una emprendedora.
// Excluye productos de secciones de alianza (id_alianza null) y adjunta descuentos calculados.
export const obtenerProductosPublicos = async (req, res) => {
  try {
    const id_emprendedora = Number(req.params.id_emprendedora);

    const productos = await prisma.producto.findMany({
      where: {
        seccion: { id_emprendedora, id_alianza: null },
        estado_producto: "activo",
        visible: true,
        ...soloEmprendedoraActiva,
      },
      include: { inventario: true },
      orderBy: { nombre_producto: "asc" },
    });

    const conDescuento = await Promise.all(
      productos.map(async (p) => {
        try {
          const stock = p.inventario?.cantidad ?? 0;
          const descuento = await aplicarDescuento(
            p.id_producto,
            p.precio,
            stock,
          );
          return { ...p, descuento };
        } catch {
          return { ...p, descuento: null };
        }
      }),
    );

    res.json(conDescuento);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener productos" });
  }
};

// PATCH /:id/visible
// Alterna la visibilidad pública del producto (visible/oculto).
// Registra auditoría con acción PUBLICAR u OCULTAR según el nuevo estado.
export const toggleVisible = async (req, res) => {
  try {
    const id_producto = Number(req.params.id);

    const producto = await prisma.producto.findUnique({
      where: { id_producto },
    });

    if (!producto)
      return res.status(404).json({ error: "Producto no encontrado" });

    const actualizado = await prisma.$transaction(async (tx) => {
      const resultado = await tx.producto.update({
        where: { id_producto },
        data: { visible: !producto.visible },
      });

      // Auditoría: publicación u ocultamiento
      await registrarAuditoria({
        db: tx,
        usuarioId: req.user.id,
        registroId: id_producto,
        tabla: "producto",
        accion: resultado.visible ? "PUBLICAR" : "OCULTAR",
        detalles: `La visibilidad del producto "${producto.nombre_producto}" cambió a ${
          resultado.visible ? "visible" : "oculta"
        }.`,
      });

      return resultado;
    });

    res.json({ visible: actualizado.visible });
  } catch (error) {
    console.error("Error al cambiar visibilidad:", error);
    res.status(500).json({ error: "Error al cambiar visibilidad" });
  }
};

// PUT /:id
// Actualiza datos del producto y, si no es servicio, también su inventario.
// Verifica permisos (admin o creador) y registra auditoría de la actualización.
export const actualizarItem = async (req, res) => {
  try {
    const id_producto = Number(req.params.id);

    const {
      cantidad,
      stock_minimo,
      stock_maximo,
      duracion,
      precio,
      nombre_producto,
      descripcion,
      categoria,
    } = req.body;

    const imagen = req.file?.secure_url ?? undefined;

    const producto = await prisma.producto.findUnique({
      where: { id_producto },
      select: {
        id_creador: true,
        nombre_producto: true,
      },
    });

    if (!producto) {
      return res.status(404).json({
        error: "Producto no encontrado",
      });
    }

    if (
      req.user.rol !== "admin" &&
      req.user.rol !== "administrador" &&
      producto.id_creador !== req.user.id
    ) {
      return res.status(403).json({
        error: "No tienes permiso para modificar este producto.",
      });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const productoActualizado = await tx.producto.update({
        where: { id_producto },
        data: {
          ...(nombre_producto && { nombre_producto }),
          ...(descripcion && { descripcion }),
          ...(precio && { precio: Number(precio) }),
          ...(categoria && { categoria }),
          ...(duracion !== undefined && {
            duracion:
              duracion === "" || duracion === null ? null : Number(duracion),
          }),
          ...(imagen && { imagen }),
          ...(stock_minimo !== undefined && {
            stock_minimo: Number(stock_minimo),
          }),
        },
      });

      const productoActual = await tx.producto.findUnique({
        where: { id_producto },
        select: { tipo: true },
      });

      if (productoActual?.tipo !== "servicio") {
        await tx.inventario.update({
          where: { id_producto },
          data: {
            ...(cantidad !== undefined && { cantidad: Number(cantidad) }),
            ...(stock_minimo !== undefined && {
              stock_minimo: Number(stock_minimo),
            }),
            ...(stock_maximo !== undefined && {
              stock_maximo: Number(stock_maximo),
            }),
          },
        });
      }

      // Auditoría: actualización del producto
      await registrarAuditoria({
        db: tx,
        usuarioId: req.user.id,
        registroId: id_producto,
        tabla: "producto",
        accion: "ACTUALIZAR",
        detalles: `Producto actualizado: ${productoActualizado.nombre_producto}.`,
      });

      return productoActualizado;
    });

    res.json(resultado);
  } catch (error) {
    console.error("Error al actualizar item:", error.message);
    res.status(500).json({ error: "Error al actualizar item" });
  }
};

// DELETE /:id
// Deshabilita un producto (soft delete): estado_producto="inactivo", visible=false.
// Si lo hace admin sobre un producto pendiente, se registra como RECHAZAR; si no, DESHABILITAR.
// Puede incluir motivo, lo guarda en auditoría y notifica a la emprendedora.
export const eliminarItem = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const motivo = req.body?.motivo?.trim() || null;

    const producto = await prisma.producto.findUnique({
      where: { id_producto: id },
      include: {
        seccion: {
          include: { emprendedora: { include: { usuario: true } } },
        },
      },
    });

    if (!producto)
      return res.status(404).json({ error: "Producto no encontrado" });

    if (
      req.user.rol !== "admin" &&
      req.user.rol !== "administrador" &&
      producto.id_creador !== req.user.id
    ) {
      return res.status(403).json({
        error: "No tienes permiso para deshabilitar este producto.",
      });
    }

    const eraPendiente = producto.estado_producto === "pendiente";
    const idUsuario = producto.seccion?.emprendedora?.usuario?.id;

    // Soft delete y auditoría en una misma transacción
    await prisma.$transaction(async (tx) => {
      await tx.producto.update({
        where: { id_producto: id },
        data: { estado_producto: "inactivo", visible: false },
      });

      const esAdmin =
        req.user.rol === "admin" || req.user.rol === "administrador";

      // Solo se registra como rechazo cuando lo realiza un administrador
      const accion =
        eraPendiente && esAdmin ? "RECHAZAR" : "DESHABILITAR";

      const descripcion =
        accion === "RECHAZAR"
          ? `Producto rechazado: ${producto.nombre_producto}.`
          : `Producto deshabilitado: ${producto.nombre_producto}.`;

      await registrarAuditoria({
        db: tx,
        usuarioId: req.user.id,
        registroId: id,
        tabla: "producto",
        accion,
        detalles: motivo
          ? `${descripcion} Motivo: ${motivo}`
          : descripcion,
      });
    });

    // Notificar a la emprendedora con el motivo si se proporcionó
    if (idUsuario) {
      const titulo = eraPendiente
        ? "Producto rechazado"
        : "Producto deshabilitado";

      const base = eraPendiente
        ? `Tu producto "${producto.nombre_producto}" fue rechazado por el administrador.`
        : `Tu producto "${producto.nombre_producto}" fue deshabilitado por el administrador.`;

      const mensaje = motivo ? `${base} Motivo: ${motivo}` : base;

      await crearNotificacion(
        idUsuario,
        "solicitud",
        titulo,
        mensaje,
        "/dashboard",
      );
    }

    res.json({ message: "Producto deshabilitado correctamente" });
  } catch (error) {
    console.error("ERROR DESHABILITANDO:", error);
    res.status(500).json({ error: error.message });
  }
};

// GET /admin/todos
// Listado administrativo de productos no inactivos, con inventario y dueña/emprendedora.
// Sirve como fuente de datos para la tabla de moderación de productos en el panel admin.
export const listarTodosAdmin = async (req, res) => {
  try {
    const productos = await prisma.producto.findMany({
      where: {
        estado_producto: { not: "inactivo" },
      },
      include: {
        inventario: true,
        seccion: {
          include: {
            emprendedora: {
              include: { usuario: { select: { nombre: true } } },
            },
          },
        },
      },
      orderBy: { id_producto: "desc" },
    });

    res.json(productos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener productos" });
  }
};

// GET /mis-items
// Lista los items propios de la emprendedora autenticada (propios y de sus secciones).
// Incluye inventario, datos de alianza/sección y calcula descuentos para mostrar precios finales.
export const listarMisItems = async (req, res) => {
  try {
    const id_usuario = req.user.id;

    const emprendedora = await prisma.emprendedora.findUnique({
      where: { id_usuario },
      include: { secciones: true },
    });

    if (!emprendedora) return res.status(404).json({ error: "No encontrada" });

    const idSecciones = emprendedora.secciones.map((s) => s.id_seccion);

    const items = await prisma.producto.findMany({
      where: {
        estado_producto: "activo",
        OR: [{ id_seccion: { in: idSecciones } }, { id_creador: id_usuario }],
      },
      include: {
        inventario: true,
        seccion: {
          include: {
            alianza: { select: { nombre: true, id_alianza: true } },
          },
        },
      },
      orderBy: { nombre_producto: "asc" },
    });

    const itemsConDescuento = await Promise.all(
      items.map(async (p) => {
        const stock = p.inventario?.cantidad ?? 0;
        const descuento = await aplicarDescuento(
          p.id_producto,
          p.precio,
          stock,
        );
        return { ...p, descuento };
      }),
    );

    res.json(itemsConDescuento);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener items" });
  }
};

// PATCH /:id/aprobar (admin)
// Aprueba un producto pendiente: lo marca como activo y visible.
// Registra auditoría y notifica a la emprendedora dueña del producto.
export const aprobarProducto = async (req, res) => {
  try {
    const id_producto = Number(req.params.id);

    const producto = await prisma.producto.findUnique({
      where: { id_producto },
      include: {
        seccion: {
          include: { emprendedora: { include: { usuario: true } } },
        },
      },
    });

    if (!producto)
      return res.status(404).json({ error: "Producto no encontrado" });

    // Aprobación y auditoría en una misma transacción
    await prisma.$transaction(async (tx) => {
      await tx.producto.update({
        where: { id_producto },
        data: { estado_producto: "activo", visible: true },
      });

      await registrarAuditoria({
        db: tx,
        usuarioId: req.user.id,
        registroId: id_producto,
        tabla: "producto",
        accion: "APROBAR",
        detalles: `Producto aprobado y publicado: ${producto.nombre_producto}.`,
      });
    });

    const idUsuario = producto.seccion?.emprendedora?.usuario?.id;

    if (idUsuario) {
      await crearNotificacion(
        idUsuario,
        "solicitud",
        "Producto aprobado",
        `Tu producto "${producto.nombre_producto}" fue aprobado y ya está visible en el catálogo.`,
        "/dashboard",
      );
    }

    res.json({ message: "Producto aprobado correctamente" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al aprobar producto" });
  }
};
