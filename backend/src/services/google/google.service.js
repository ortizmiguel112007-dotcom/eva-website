import 'dotenv/config'
import { google } from 'googleapis'

const {
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  GOOGLE_REFRESH_TOKEN,
  EMAIL_USER,
} = process.env

const oauth2Client = new google.auth.OAuth2(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI
)

export const obtenerUrlAutorizacion = () => {
  const scopes = [
    'https://www.googleapis.com/auth/gmail.send',
  ]

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: scopes,
    prompt: 'consent',
  })
}

export const obtenerTokens = async (code) => {
  const { tokens } = await oauth2Client.getToken(code)

  return tokens
}

export const obtenerClienteGmail = () => {
  const faltantes = [
    ['GOOGLE_CLIENT_ID', GOOGLE_CLIENT_ID],
    ['GOOGLE_CLIENT_SECRET', GOOGLE_CLIENT_SECRET],
    ['GOOGLE_REFRESH_TOKEN', GOOGLE_REFRESH_TOKEN],
    ['EMAIL_USER', EMAIL_USER],
  ].filter(([, valor]) => !valor)

  if (faltantes.length) {
    throw new Error(
      `Faltan variables de entorno: ${faltantes.map(([nombre]) => nombre).join(', ')}`
    )
  }

  oauth2Client.setCredentials({
    refresh_token: GOOGLE_REFRESH_TOKEN,
  })

  return google.gmail({
    version: 'v1',
    auth: oauth2Client,
  })
}

export const obtenerPlantilla = async (nombreArchivo) => {
  const modulo = await import(`./emails/${nombreArchivo}.js`)

  if (modulo.default) {
    return modulo.default
  }

  const plantilla = Object.values(modulo).find(
    (valor) => typeof valor === 'function'
  )

  if (!plantilla) {
    throw new Error(
      `El archivo ${nombreArchivo}.js no contiene una plantilla válida`
    )
  }

  return plantilla
}

const convertirBase64Url = (texto) => {
  return Buffer.from(texto, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

const codificarAsunto = (asunto) => {
  return `=?UTF-8?B?${Buffer.from(asunto, 'utf8').toString('base64')}?=`
}

const crearMensaje = ({
  destinatario,
  asunto,
  html,
}) => {
  const mensaje = [
    `From: EVA <${EMAIL_USER}>`,
    `To: ${destinatario}`,
    `Subject: ${codificarAsunto(asunto)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    '',
    html,
  ].join('\r\n')

  return convertirBase64Url(mensaje)
}
export const enviarCorreoHtml = async (
  destinatario,
  asunto,
  html,
  adjunto = null
) => {
  const gmail = obtenerClienteGmail();

  const codificarBase64 = (contenido) =>
    Buffer.from(contenido)
      .toString("base64")
      .replace(/.{76}/g, "$&\r\n");

  const boundary = `EVA_${Date.now()}`;

  let mensaje = [
    `From: EVA Marketplace <${EMAIL_USER}>`,
    `To: ${destinatario}`,
    `Subject: ${codificarAsunto(asunto)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    codificarBase64(Buffer.from(html, "utf8")),
  ];

  if (adjunto) {
    const nombreArchivo = adjunto.filename.replace(/["\r\n]/g, "_");

    mensaje.push(
      `--${boundary}`,
      `Content-Type: application/pdf; name="${nombreArchivo}"`,
      `Content-Disposition: attachment; filename="${nombreArchivo}"`,
      "Content-Transfer-Encoding: base64",
      "",
      codificarBase64(adjunto.buffer)
    );
  }

  mensaje.push(`--${boundary}--`);

  const raw = convertirBase64Url(mensaje.join("\r\n"));

  try {
    await gmail.users.messages.send({
      userId: "me",
      requestBody: { raw },
    });
  } catch (error) {
    const detalle =
      error?.response?.data?.error_description ||
      error?.response?.data?.error ||
      error?.message ||
      'Error desconocido'

    throw new Error(`No se pudo enviar el correo a ${destinatario}: ${detalle}`)
  }

  console.log(`Correo enviado a ${destinatario}`);
};

export const enviarCorreo = async (
  destinatario,
  asunto,
  nombrePlantilla,
  datos = []
) => {
  const gmail = obtenerClienteGmail()
  const plantilla = await obtenerPlantilla(nombrePlantilla)
  const html = plantilla(...datos)
  const raw = crearMensaje({
    destinatario,
    asunto,
    html,
  })

  try {
    await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw,
      },
    })
  } catch (error) {
    const detalle =
      error?.response?.data?.error_description ||
      error?.response?.data?.error ||
      error?.message ||
      'Error desconocido'

    throw new Error(`No se pudo enviar el correo a ${destinatario}: ${detalle}`)
  }

  console.log(`Correo enviado a ${destinatario}`)
}