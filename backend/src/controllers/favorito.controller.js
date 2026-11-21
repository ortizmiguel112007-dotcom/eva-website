
import prisma from "../conexion.js";
import { soloEmprendedoraActiva } from "../utils/filtroEmprendedoraActiva.js";

// POST /api/favoritos/:id_producto — agregar/quitar favorito
export const toggleFavorito = async (req, res) => {
  try {
    const id_usuario = req.user.id;
    const id_producto = Number(req.params.id_producto);

    const existe = await prisma.favorito.findUnique({
      where: {
        id_usuario_id_producto: {
          id_usuario,
          id_producto,
        },
      },
    });

    if (existe) {
      await prisma.favorito.delete({
        where: {
          id_usuario_id_producto: {
            id_usuario,
            id_producto,
          },
        },
      });

      return res.json({ favorito: false });
    }

    await prisma.favorito.create({
      data: { id_usuario, id_producto },
    });

    res.json({ favorito: true });
  } catch (error) {
    console.error("ERROR AL ACTUALIZAR FAVORITO:", error);
    res.status(500).json({
      error: "Error al actualizar favorito",
    });
  }
};

// GET /api/favoritos — favoritos del usuario cliente
export const listarFavoritos = async (req, res) => {
  try {
    const favoritos = await prisma.favorito.findMany({
      where: {
        id_usuario: req.user.id,
        producto: soloEmprendedoraActiva,
      },
      include: {
        producto: {
          include: {
            inventario: true,
            seccion: {
              include: {
                emprendedora: {
                  include: {
                    usuario: {
                      select: { nombre: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { fecha: "desc" },
    });

    res.json(favoritos.map((f) => f.producto));
  } catch (error) {
    console.error("ERROR AL LISTAR FAVORITOS:", error);
    res.status(500).json({
      error: "Error al obtener favoritos",
    });
  }
};

// GET /api/favoritos/tienda — favoritos de los productos de la emprendedora
export const favoritosTienda = async (req, res) => {
  try {
    // 1. Buscar la emprendedora autenticada y sus secciones
    const emprendedora = await prisma.emprendedora.findUnique({
      where: {
        id_usuario: req.user.id,
      },
      include: {
        secciones: {
          select: { id_seccion: true },
        },
      },
    });

    console.log("USUARIO AUTENTICADO:", req.user.id);
    console.log("EMPRENDEDORA ENCONTRADA:", emprendedora);

    if (!emprendedora) {
      return res.status(404).json({
        error: "No encontrada",
      });
    }

    const idSecciones = emprendedora.secciones.map(
      (s) => s.id_seccion
    );

    console.log("SECCIONES DE LA EMPRENDEDORA:", idSecciones);

    // 2. Diagnóstico: todos los productos de sus secciones
    const productosSeccion = await prisma.producto.findMany({
      where: {
        id_seccion: { in: idSecciones },
      },
      select: {
        id_producto: true,
        nombre_producto: true,
        id_seccion: true,
        estado_producto: true,
      },
    });

    console.log(
      "1. PRODUCTOS DE LA SECCIÓN:",
      productosSeccion
    );

    // 3. Diagnóstico: productos de sus secciones que tienen favoritos
    const productosConFavoritos = await prisma.producto.findMany({
      where: {
        id_seccion: { in: idSecciones },
        favoritos: { some: {} },
      },
      select: {
        id_producto: true,
        nombre_producto: true,
        estado_producto: true,
        _count: {
          select: { favoritos: true },
        },
      },
    });

    console.log(
      "2. PRODUCTOS CON FAVORITOS:",
      productosConFavoritos
    );

    // 4. Diagnóstico: todos los favoritos registrados en la base de datos
    const todosLosFavoritos = await prisma.favorito.findMany({
      include: {
        producto: {
          select: {
            id_producto: true,
            nombre_producto: true,
            id_seccion: true,
            estado_producto: true,
          },
        },
      },
    });

    console.log(
      "3. TODOS LOS FAVORITOS:",
      todosLosFavoritos
    );

    // 5. Consulta original: productos activos con favoritos
    const productos = await prisma.producto.findMany({
      where: {
        id_seccion: { in: idSecciones },
        estado_producto: "activo",
        favoritos: { some: {} },
      },
      include: {
        inventario: true,
        favoritos: true,
        _count: {
          select: { favoritos: true },
        },
      },
      orderBy: {
        favoritos: {
          _count: "desc",
        },
      },
    });

    console.log("4. PRODUCTOS ENCONTRADOS:", productos.length);

    console.log(
      "4. DETALLE DE FAVORITOS:",
      productos.map((p) => ({
        id: p.id_producto,
        nombre: p.nombre_producto,
        total: p._count.favoritos,
      }))
    );

    // 6. Respuesta para el frontend
    res.json(
      productos.map((p) => ({
        ...p,
        total_favoritos: p._count.favoritos,
      }))
    );
  } catch (error) {
    console.error("ERROR AL OBTENER FAVORITOS DE TIENDA:", error);

    res.status(500).json({
      error: "Error al obtener favoritos de tienda",
    });
  }
};

// GET /api/favoritos/check/:id_producto — verificar si es favorito
export const checkFavorito = async (req, res) => {
  try {
    const favorito = await prisma.favorito.findUnique({
      where: {
        id_usuario_id_producto: {
          id_usuario: req.user.id,
          id_producto: Number(req.params.id_producto),
        },
      },
    });

    res.json({
      favorito: !!favorito,
    });
  } catch (error) {
    console.error("ERROR AL VERIFICAR FAVORITO:", error);

    res.status(500).json({
      error: "Error al verificar favorito",
    });
  }
};
