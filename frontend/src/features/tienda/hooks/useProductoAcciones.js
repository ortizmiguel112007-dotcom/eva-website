
import { useState, useEffect } from "react";
import { useCarrito } from "@/core/context/CarritoContext";
import { useAuth } from "@/core/context/AuthConten";
import axios from "axios";

const BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

export function useProductoAcciones() {
  const { agregarAlCarrito } = useCarrito();
  const { token } = useAuth();

  const [agregados, setAgregados] = useState({});
  const [favoritos, setFavoritos] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("favoritos") || "[]");
    } catch {
      return [];
    }
  });

  // Cargar favoritos guardados en la base de datos
  useEffect(() => {
    if (!token) return;

    axios.get(`${BASE}/api/favoritos`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .then((res) => {
      const ids = res.data.map((p) => Number(p.id_producto));
      setFavoritos(ids);
    })
    .catch((error) => {
      console.error("Error cargando favoritos:", error);
    });
  }, [token]);

  const handleAgregar = (e, p) => {
    e.stopPropagation();

    const descuento = p.descuento;
    const precioFinal = descuento
      ? descuento.precio_con_descuento
      : p.precio;

    agregarAlCarrito({
      id_producto: p.id_producto,
      nombre_producto: p.nombre_producto,
      precio: precioFinal,
      imagen: p.imagen,
      categoria: p.categoria,
    });

    setAgregados((prev) => ({ ...prev, [p.id_producto]: true }));

    setTimeout(
      () => setAgregados((prev) => ({ ...prev, [p.id_producto]: false })),
      2000,
    );
  };

  const toggleFav = async (e, id) => {
    e.stopPropagation();

    const idProducto = Number(id);

    if (!token) {
      const favs = JSON.parse(localStorage.getItem("favoritos") || "[]");
      const nuevo = favs.includes(idProducto)
        ? favs.filter((f) => f !== idProducto)
        : [...favs, idProducto];

      localStorage.setItem("favoritos", JSON.stringify(nuevo));
      setFavoritos(nuevo);
      return;
    }

    try {
      const res = await axios.post(
        `${BASE}/api/favoritos/${idProducto}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );

      setFavoritos((prev) =>
        res.data.favorito
          ? [...new Set([...prev, idProducto])]
          : prev.filter((f) => f !== idProducto)
      );
    } catch (error) {
      console.error("Error guardando favorito:", error);
    }
  };

  const esFavorito = (id) => favoritos.includes(Number(id));
  const yaAgregado = (id) => agregados[id] || false;

  return { handleAgregar, toggleFav, esFavorito, yaAgregado };
}
