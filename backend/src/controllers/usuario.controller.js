import { enviarCorreo } from "../services/google/google.service.js";
import prisma from "../conexion.js";
import jwt from "jsonwebtoken";
import { enviarSolicitudAdmin } from "../services/notificacion.service.js";
import bcrypt from "bcrypt";
import { randomBytes, createHash } from "crypto";

const emailRegex = /^[^\s@]+@(gmail\.com|sena\.edu)$/;

const ValidarEmail = async (email) => {
  const existeUsuario = await prisma.user.findUnique({ where: { email } });
  if (existeUsuario)
    return { status: 409, message: "El email ya está registrado" };
  if (!email.includes("@"))
    return { status: 400, message: "Email inválido no contiene @" };
  if (!emailRegex.test(email))
    return {
      status: 400,
      message:
        "Email inválido. Solo se permiten correos de gmail.com o sena.edu",
    };
  return null;
};

const ValidarPassword = (password) => {
  if (password.length < 8)
    return {
      status: 400,
      message: "La contraseña debe tener al menos 8 caracteres",
    };
  return null;
};

// ── Helper: normalizar rol para el token ──────────────────
// En la BD el admin tiene rol "administrador"
// En el token/frontend usamos "admin" para consistencia
const normalizarRol = (rol) => {
  if (rol === "administrador") return "admin";
  return rol;
};

export const Login = async (req, res) => {
  const { email, password } = req.body;

  try {
    const usuario = await prisma.user.findUnique({ where: { email } });

    if (!usuario)
      return res.status(404).json({ error: "Usuario no encontrado" });
    const isMatch = await bcrypt.compare(password, usuario.password);
    if (!isMatch)
      return res.status(401).json({ error: "Contraseña incorrecta" });
    if (!usuario.verificado)
      return res
        .status(403)
        .json({ error: "Usuario no verificado. Vuelva a intentar registarte" });
    if (!usuario.activo && usuario.rol !== "emprendedora")
      return res.status(403).json({ error: "Tu cuenta está desactivada" });

    // Rol real según estado activo
    const rolReal = usuario.activo ? usuario.rol : "usuario";

    const token = jwt.sign(
      {
        id: usuario.id,
        email: usuario.email,
        rol: normalizarRol(rolReal), // ← "administrador" → "admin", resto igual
        nombre: usuario.nombre,
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    const response = { token };
    if (!usuario.activo && usuario.rol === "emprendedora") {
      response.pendiente = true;
      response.mensaje =
        "Tu solicitud está pendiente de aprobación. Puedes navegar como cliente mientras tanto.";
    }

    return res.json(response);
  } catch (error) {
    console.log("Error al iniciar sesión:", error.message);
    return res.status(500).json({ error: "Error al iniciar sesión" });
  }
};

export const CreaterDate = async (req, res) => {
  const { nombre, email, telefono, password, rol } = req.body;

  console.log("Archivo recibido:", req.file);

  const foto_documento = req.file?.secure_url ?? null;

  if (rol === "emprendedora" && !foto_documento) {
    return res
      .status(400)
      .json({ error: "Las emprendedoras deben subir foto de su documento" });
  }

  if (rol === "emprendedora") {
    enviarSolicitudAdmin(nombre, email).catch((err) =>
      console.log("Error al notificar admin:", err),
    );
  }

  try {
    const ErrorEmail = await ValidarEmail(email);
    if (ErrorEmail)
      return res.status(ErrorEmail.status).json({ error: ErrorEmail.message });

    const ErrorPassword = ValidarPassword(password);
    if (ErrorPassword)
      return res
        .status(ErrorPassword.status)
        .json({ error: ErrorPassword.message });

    const codigo = Math.floor(100000 + Math.random() * 900000).toString();
    const expiracion = new Date(Date.now() + 10 * 60 * 1000);

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    await prisma.verificacionPendiente.upsert({
      where: { email },
      update: {
        nombre,
        telefono,
        password: hashedPassword,
        codigo,
        expiracion,
        rol: rol || "usuario",
        foto_documento,
      },
      create: {
        nombre,
        email,
        telefono,
        password: hashedPassword,
        codigo,
        expiracion,
        rol: rol || "usuario",
        foto_documento,
      },
    });

    enviarCorreo(email, "Tu código de verificación — EVA", "verificacion", [
      codigo,
    ]).catch((err) => console.log("Error al enviar correo:", err));

    return res.json({
      message:
        "Usuario creado con éxito, por favor revisa tu correo para verificar tu cuenta.",
    });
  } catch (error) {
    console.log("ERROR COMPLETO:", error);
    return res.status(500).json({ error: "Error al crear el usuario" });
  }
};

export const obtenerPerfil = async (req, res) => {
  try {
    const usuario = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        nombre: true,
        email: true,
        telefono: true,
        rol: true,
      },
    });
    if (!usuario)
      return res.status(404).json({ error: "Usuario no encontrado" });
    res.json(usuario);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener perfil" });
  }
};

export const actualizarPerfil = async (req, res) => {
  try {
    const { nombre, telefono, password } = req.body;

    if (password) {
      const errorPassword = ValidarPassword(password);
      if (errorPassword)
        return res
          .status(errorPassword.status)
          .json({ error: errorPassword.message });
    }

    const data = {};
    if (nombre) data.nombre = nombre;
    if (telefono) data.telefono = telefono;
    if (password) data.password = await bcrypt.hash(password, 10);

    const actualizado = await prisma.user.update({
      where: { id: req.user.id },
      data,
      select: {
        id: true,
        nombre: true,
        email: true,
        telefono: true,
        rol: true,
      },
    });

    res.json({
      message: "Perfil actualizado correctamente",
      usuario: actualizado,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar perfil" });
  }
};

// ---------------------------------------------------------
// SOLICITAR RECUPERACIÓN DE CONTRASEÑA
// ---------------------------------------------------------
export const solicitarRecuperacion = async (req, res) => {
  const { email } = req.body;

  if (!email || !email.trim()) {
    return res.status(400).json({
      error: "Debes ingresar tu correo electrónico",
    });
  }

  try {
    const usuario = await prisma.user.findUnique({
      where: { email: email.trim() },
    });

    // No revelar si el correo está registrado.
    const respuesta = {
      message:
        "Si el correo está registrado, recibirás un enlace para recuperar tu contraseña.",
    };

    if (!usuario) {
      return res.json(respuesta);
    }

    // Generar token aleatorio seguro.
    const token = randomBytes(32).toString("hex");

    // Guardar únicamente el hash del token.
    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    // El enlace tendrá una duración de 15 minutos.
    const expiracion = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.user.update({
      where: { id: usuario.id },
      data: {
        token: tokenHash,
        codigoExpira: expiracion,
      },
    });

    // En local VITE_API_URL y FRONTEND_URL apuntan al front (5173).
    // Si falta FRONTEND_URL, usamos VITE_API_URL como respaldo.
    const frontendUrl = (
      process.env.FRONTEND_URL ||
      process.env.VITE_API_URL ||
      "http://localhost:5173"
    ).replace(/\/+$/, "");

    const enlace =
      `${frontendUrl}/restablecer-password` +
      `?token=${token}&email=${encodeURIComponent(usuario.email)}`;

    await enviarCorreo(
      usuario.email,
      "Recuperación de contraseña — EVA",
      "recuperarPassword",
      [usuario.nombre, enlace]
    );

    return res.json(respuesta);

  } catch (error) {
    console.error("Error al solicitar recuperación:", error);

    return res.status(500).json({
      error: "No fue posible enviar el correo de recuperación",
    });
  }
};


// ---------------------------------------------------------
// RESTABLECER CONTRASEÑA
// ---------------------------------------------------------
export const restablecerPassword = async (req, res) => {
  const { email, token, password } = req.body;

  try {
    if (!email || !token || !password) {
      return res.status(400).json({
        error: "Debes completar todos los campos",
      });
    }

    const errorPassword = ValidarPassword(password);

    if (errorPassword) {
      return res.status(errorPassword.status).json({
        error: errorPassword.message,
      });
    }

    const usuario = await prisma.user.findUnique({
      where: { email },
    });

    if (!usuario || !usuario.token || !usuario.codigoExpira) {
      return res.status(400).json({
        error: "El enlace de recuperación no es válido o ya fue utilizado",
      });
    }

    // Verificar que el enlace no haya expirado.
    if (new Date() > usuario.codigoExpira) {
      await prisma.user.update({
        where: { id: usuario.id },
        data: {
          token: null,
          codigoExpira: null,
        },
      });

      return res.status(400).json({
        error: "El enlace de recuperación ha expirado. Solicita uno nuevo.",
      });
    }

    // Comparar el hash del token recibido con el almacenado.
    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    if (tokenHash !== usuario.token) {
      return res.status(400).json({
        error: "El enlace de recuperación no es válido",
      });
    }

    // Cifrar la nueva contraseña.
    const hashedPassword = await bcrypt.hash(password, 10);

    // Actualizar contraseña e invalidar el enlace.
    await prisma.user.update({
      where: { id: usuario.id },
      data: {
        password: hashedPassword,
        token: null,
        codigoExpira: null,
      },
    });

    return res.json({
      message: "Tu contraseña se actualizó correctamente",
    });

  } catch (error) {
    console.error("Error al restablecer contraseña:", error);

    return res.status(500).json({
      error: "No fue posible restablecer la contraseña",
    });
  }
};
