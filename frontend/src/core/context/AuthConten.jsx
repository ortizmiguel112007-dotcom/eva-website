
import { createContext, useContext, useState, useEffect } from "react";
import { jwtDecode } from "jwt-decode";
import axios from "axios";

const AuthContext = createContext();

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// Comprueba y decodifica un token JWT
const decodificarToken = (token) => {
  if (typeof token !== "string") return null;

  const partes = token.split(".");

  if (partes.length !== 3 || partes.some(parte => !parte)) {
    return null;
  }

  try {
    return jwtDecode(token);
  } catch {
    return null;
  }
};

// Elimina los datos de autenticación inválidos
const limpiarSesion = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("id_seccion");
  localStorage.removeItem("id_emprendedora");
};

const obtenerTokenValido = () => {
  const tokenGuardado = localStorage.getItem("token");

  if (!tokenGuardado) return null;

  const decoded = decodificarToken(tokenGuardado);

  if (!decoded) {
    limpiarSesion();
    return null;
  }

  return tokenGuardado;
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(obtenerTokenValido);

  const [user, setUser] = useState(() => {
    const t = obtenerTokenValido();
    const decoded = t ? decodificarToken(t) : null;

    return decoded
      ? { ...decoded, nombre: decoded.nombre?.trim() }
      : null;
  });

  const [idSeccion, setIdSeccion] = useState(() => {
    const saved = localStorage.getItem("id_seccion");
    return saved ? Number(saved) : null;
  });

  const [idEmprendedora, setIdEmprendedora] = useState(() => {
    const saved = localStorage.getItem("id_emprendedora");
    return saved ? Number(saved) : null;
  });

  // Cargar la sección de la emprendedora
  const cargarSeccion = async (t) => {
    try {
      const decoded = decodificarToken(t);

      if (!decoded || decoded.rol !== "emprendedora") return;

      const res = await axios.get(
        `${API_URL}/api/emprendedora/mi-seccion`,
        {
          headers: {
            Authorization: `Bearer ${t}`,
          },
        }
      );

      const { id_seccion, id_emprendedora } = res.data;

      if (id_seccion != null) {
        localStorage.setItem("id_seccion", id_seccion);
        setIdSeccion(Number(id_seccion));
      }

      if (id_emprendedora != null) {
        localStorage.setItem("id_emprendedora", id_emprendedora);
        setIdEmprendedora(Number(id_emprendedora));
      }
    } catch (err) {
      console.error("No se pudo cargar la sección:", err);
    }
  };

  // Recuperar la sección al iniciar la aplicación
  useEffect(() => {
    if (!token) return;

    const decoded = decodificarToken(token);

    if (!decoded) {
      logout();
      return;
    }

    const seccion = localStorage.getItem("id_seccion");

    if (decoded.rol === "emprendedora" && !seccion) {
      cargarSeccion(token);
    }
  }, []);

  // Iniciar sesión
  const login = async (t) => {
    const decoded = decodificarToken(t);

    if (!decoded) {
      throw new Error("El servidor devolvió un token inválido.");
    }

    localStorage.setItem("token", t);

    setToken(t);
    setUser({
      ...decoded,
      nombre: decoded.nombre?.trim(),
    });

    await cargarSeccion(t);
  };

  // Cerrar sesión
  const logout = () => {
    limpiarSesion();
    localStorage.removeItem("carrito_local");

    setUser(null);
    setToken(null);
    setIdSeccion(null);
    setIdEmprendedora(null);
  };

  // Actualizar información del usuario
  const refreshUser = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/perfil`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setUser(prev => ({
        ...prev,
        nombre: res.data.nombre?.trim() || prev?.nombre,
      }));
    } catch (error) {
      console.error("Error al actualizar el usuario:", error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        logout,
        idSeccion,
        idEmprendedora,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
