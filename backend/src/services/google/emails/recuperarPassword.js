
const recuperarPassword = (nombre, enlace) => `
<div style="margin:0; padding:0; background-color:#0b1120; font-family:'Segoe UI', Arial, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
          style="max-width:480px; background-color:#ffffff; border-radius:20px; overflow:hidden;">

          <tr>
            <td style="background:linear-gradient(100deg,#29b1ff,#6366f1); padding:36px 32px; text-align:center;">
              <div style="width:52px; height:52px; background:rgba(255,255,255,0.18); border-radius:14px; margin:0 auto 14px; line-height:52px;">
                <span style="font-size:24px;">🔐</span>
              </div>
              <span style="font-size:20px; font-weight:800; color:#ffffff;">EVA</span>
              <p style="margin:4px 0 0; font-size:13px; color:#ffffff;">
                Recuperación de contraseña
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:36px 32px 20px;">
              <p style="font-size:15px; color:#0f172a; font-weight:600;">
                Hola ${nombre || "usuario"},
              </p>

              <p style="font-size:14.5px; color:#64748b; line-height:1.6;">
                Recibimos una solicitud para cambiar la contraseña de tu cuenta EVA.
                Haz clic en el siguiente botón para crear una nueva contraseña.
              </p>

              <div style="text-align:center; margin:30px 0;">
                <a href="${enlace}"
                  style="display:inline-block; padding:14px 28px; background:linear-gradient(100deg,#29b1ff,#6366f1); color:#ffffff; text-decoration:none; border-radius:10px; font-size:14px; font-weight:700;">
                  Restablecer contraseña
                </a>
              </div>

              <p style="font-size:12.5px; color:#64748b; line-height:1.6;">
                Este enlace estará disponible durante 15 minutos y solo puede utilizarse una vez.
              </p>

              <p style="font-size:12px; color:#94a3b8; line-height:1.6;">
                Si el botón no funciona, copia y pega este enlace en tu navegador:
                <br />
                <a href="${enlace}" style="color:#29b1ff; word-break:break-all;">
                  ${enlace}
                </a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px;">
              <div style="background-color:#f8fafc; border-radius:10px; padding:14px 16px; font-size:12.5px; color:#64748b; line-height:1.5;">
                🛡️ Si no solicitaste recuperar tu contraseña, ignora este correo.
                Tu contraseña actual seguirá siendo la misma.
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 32px; text-align:center;">
              <p style="margin:0; font-size:11.5px; color:#cbd5e1;">
                © ${new Date().getFullYear()} EVA · Marketplace de emprendedoras
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</div>
`;

export default recuperarPassword;
