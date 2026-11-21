
import { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";

import "@/infrastructure/css/RecuperarPassword.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const RecuperarPassword = () => {
  const [email, setEmail] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensaje("");
    setError("");
    setCargando(true);

    try {
      const respuesta = await axios.post(`${API_URL}/recuperar-password`, {
        email: email.trim(),
      });

      setMensaje(
        respuesta.data.mensaje ||
        "Si el correo está registrado, recibirás un enlace para recuperar tu contraseña."
      );
      setEmail("");
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "No fue posible enviar la solicitud. Inténtalo nuevamente."
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="recuperar-container">
      <div className="recuperar-card">
        <h2>¿Olvidaste tu contraseña?</h2>

        <p className="recuperar-descripcion">
          Ingresa el correo electrónico asociado a tu cuenta y te enviaremos
          las instrucciones para restablecer tu contraseña.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="email-recuperacion">Correo electrónico</label>

          <input
            id="email-recuperacion"
            type="email"
            placeholder="Ej: usuario@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          {mensaje && (
            <p className="recuperar-mensaje">{mensaje}</p>
          )}

          {error && (
            <p className="recuperar-error">{error}</p>
          )}

          <button type="submit" disabled={cargando}>
            {cargando ? "Enviando..." : "Enviar enlace"}
          </button>
        </form>

        <Link to="/login" className="recuperar-volver">
          Volver al inicio de sesión
        </Link>
      </div>
    </section>
  );
};

export default RecuperarPassword;
