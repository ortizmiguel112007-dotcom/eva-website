
import { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import axios from "axios";

import "@/infrastructure/css/RecuperarPassword.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const RestablecerPassword = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const token = searchParams.get("token");
  const email = searchParams.get("email");

  const [password, setPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensaje("");
    setError("");

    if (!token || !email) {
      setError("El enlace de recuperación no es válido.");
      return;
    }

    if (password.length < 8) {
      setError("La contraseña debe tener mínimo 8 caracteres.");
      return;
    }

    if (password !== confirmarPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setCargando(true);

    try {
      const respuesta = await axios.post(
        `${API_URL}/restablecer-password`,
        {
          email,
          token,
          password,
        }
      );

      setMensaje(
        respuesta.data.mensaje || "Tu contraseña fue actualizada correctamente."
      );

      setTimeout(() => {
        navigate("/login");
      }, 2000);

    } catch (err) {
      setError(
        err.response?.data?.error ||
        "No fue posible restablecer la contraseña. Solicita un nuevo enlace."
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="recuperar-container">
      <div className="recuperar-card">
        <h2>Restablecer contraseña</h2>

        <p className="recuperar-descripcion">
          Escribe tu nueva contraseña y confírmala para recuperar el acceso
          a tu cuenta de EVA.
        </p>

        {!token || !email ? (
          <>
            <p className="recuperar-error">
              El enlace no contiene la información necesaria o no es válido.
            </p>

            <Link to="/recuperar-password" className="recuperar-volver">
              Solicitar otro enlace
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <label htmlFor="nueva-password">Nueva contraseña</label>

            <input
              id="nueva-password"
              type="password"
              placeholder="Mínimo 8 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />

            <label htmlFor="confirmar-password">
              Confirmar contraseña
            </label>

            <input
              id="confirmar-password"
              type="password"
              placeholder="Repite tu contraseña"
              value={confirmarPassword}
              onChange={(e) => setConfirmarPassword(e.target.value)}
              minLength={8}
              required
            />

            {mensaje && (
              <p className="recuperar-mensaje">{mensaje}</p>
            )}

            {error && (
              <p className="recuperar-error">{error}</p>
            )}

            <button type="submit" disabled={cargando}>
              {cargando ? "Actualizando..." : "Cambiar contraseña"}
            </button>
          </form>
        )}

        <Link to="/login" className="recuperar-volver">
          Volver al inicio de sesión
        </Link>
      </div>
    </section>
  );
};

export default RestablecerPassword;
