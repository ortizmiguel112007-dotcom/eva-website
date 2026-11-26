import { readFileSync } from "node:fs";

const leerEnv = (ruta) => {
  const texto = readFileSync(ruta, "utf8");

  return Object.fromEntries(
    texto
      .split(/\r?\n/)
      .map((linea) => linea.trim())
      .filter((linea) => linea && !linea.startsWith("#"))
      .map((linea) => {
        const indice = linea.indexOf("=");
        const clave = linea.slice(0, indice).trim();
        const valor = linea
          .slice(indice + 1)
          .trim()
          .replace(/^["']|["']$/g, "");

        return [clave, valor];
      })
  );
};

const env = leerEnv(new URL("../.env", import.meta.url));

const requeridas = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REFRESH_TOKEN",
  "EMAIL_USER",
];

const faltantes = requeridas.filter((clave) => !env[clave]);

if (faltantes.length) {
  console.error(`Faltan variables en backend/.env: ${faltantes.join(", ")}`);
  process.exitCode = 1;
} else {
  const respuesta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });

  const cuerpo = await respuesta.json();

  if (!respuesta.ok) {
    console.error(`Gmail OAuth falló (${respuesta.status}): ${cuerpo.error}`);
    console.error(cuerpo.error_description ?? "");
    console.error(
      "\nEl refresh token no corresponde a este GOOGLE_CLIENT_ID/SECRET, " +
        "fue revocado o la app sigue en modo Testing y el token venció."
    );
    console.error(
      "Regenera el token con http://localhost:3000/auth/google " +
        "usando la misma cuenta que EMAIL_USER y reinicia el backend."
    );
    process.exitCode = 1;
  } else {
    console.log("Gmail OAuth OK: el refresh token es válido para este cliente.");
    console.log(`Cuenta autorizada: ${env.EMAIL_USER}`);
    console.log("Scope obtenido:", cuerpo.scope ?? "(no devuelto)");
  }
}
