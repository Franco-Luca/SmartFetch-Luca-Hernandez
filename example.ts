/**
 * example.ts
 *
 * Ejemplo de uso de la librería SmartFetch contra APIs públicas de pruebas:
 * - JSONPlaceholder (https://jsonplaceholder.typicode.com) para GET/POST.
 * - httpbin.org para demostrar TIMEOUT (delay) y RETRIES (status 500).
 *
 * Cómo ejecutarlo:
 *   npx ts-node --transpile-only example.ts
 */
import { SmartFetch } from "./src/SmartFetch";
import { SmartFetchError, SmartFetchTimeoutError } from "./src/types";

// Tipo mínimo del recurso "post" que expone JSONPlaceholder.
interface Post {
  id: number;
  userId: number;
  title: string;
  body: string;
}

// Creamos una instancia de SmartFetch apuntando a la URL base de la API.
// Todas las peticiones que hagamos con "client" se le antepondrán esta URL.
const client = new SmartFetch("https://jsonplaceholder.typicode.com");

/**
 * Ejemplo 1: Petición GET usando async/await con manejo de errores try/catch.
 */
async function ejemploGet(): Promise<void> {
  try {
    // Pedimos el post con id 1.
    const response = await client.get<Post>("/posts/1");

    console.log("[GET] status:", response.status);
    console.log("[GET] data:", response.data);
  } catch (error) {
    // Si el status no está en el rango 200-299, SmartFetch lanza un error.
    console.error("[GET] Error al obtener el post:", error);
  }
}

/**
 * Ejemplo 2: Petición POST usando async/await, enviando headers y body,
 * con manejo de errores try/catch.
 */
async function ejemploPost(): Promise<void> {
  try {
    // Body que se enviará en la petición. SmartFetch lo serializa a JSON
    // automáticamente.
    const nuevoPost = {
      title: "Mi primer post con SmartFetch",
      body: "Este contenido fue enviado usando la librería SmartFetch.",
      userId: 1,
    };

    // Headers adicionales para la petición (además de los que ya trae
    // SmartFetch, como Content-Type: application/json por defecto).
    const response = await client.post<Post>("/posts", nuevoPost, {
      headers: {
        Authorization: "Bearer token-de-ejemplo",
      },
    });

    console.log("[POST] status:", response.status);
    console.log("[POST] data:", response.data);
  } catch (error) {
    console.error("[POST] Error al crear el post:", error);
  }
}

/**
 * Ejemplo 3 (opcional): Manejo con promesas tradicionales .then()/.catch()
 * en lugar de async/await.
 */
function ejemploGetConPromesas(): void {
  client
    .get<Post>("/posts/2")
    .then((response) => {
      console.log("[GET con promesas] status:", response.status);
      console.log("[GET con promesas] data:", response.data);
    })
    .catch((error) => {
      console.error("[GET con promesas] Error:", error);
    });
}

/**
 * Ejemplo 4: Configuración de TIMEOUT.
 *
 * httpbin.org/delay/3 responde a propósito después de 3 segundos, por lo
 * que configuramos un `timeout` de 1000ms (1 segundo) para forzar que
 * SmartFetch cancele la petición antes de que el servidor responda.
 *
 * El parámetro `timeout` (en milisegundos) se pasa dentro del tercer
 * argumento (options) de cualquier método HTTP. Internamente, SmartFetch
 * usa un `AbortController` que aborta la petición nativa de `fetch` si se
 * cumple ese plazo, lanzando un `SmartFetchTimeoutError`.
 */
async function ejemploTimeout(): Promise<void> {
  // Usamos un cliente sin baseUrl porque esta petición apunta a un dominio
  // distinto (httpbin.org) al configurado en "client" (jsonplaceholder).
  const httpbinClient = new SmartFetch();

  try {
    // timeout: 1000 -> si el servidor no responde en 1 segundo, se cancela.
    await httpbinClient.get("https://httpbin.org/delay/3", { timeout: 1000 });

    console.log("[TIMEOUT] La petición respondió antes de lo esperado.");
  } catch (error) {
    if (error instanceof SmartFetchTimeoutError) {
      // Esto es lo que esperamos que ocurra: el AbortController canceló
      // la petición al cumplirse el tiempo límite configurado.
      console.log(
        `[TIMEOUT] Petición cancelada exitosamente por el AbortController tras ${error.timeout}ms.`
      );
    } else {
      console.error("[TIMEOUT] Error inesperado:", error);
    }
  }
}

/**
 * Ejemplo 5: Configuración de RETRIES (reintentos automáticos).
 *
 * httpbin.org/status/500 siempre responde con status 500 (error de
 * servidor), lo cual es justamente la condición que dispara el motor de
 * reintentos de SmartFetch.
 *
 * El parámetro `retries` indica cuántos reintentos adicionales se harán
 * luego del primer intento fallido. Con `retries: 2`, SmartFetch realizará
 * un total de 3 intentos (1 inicial + 2 reintentos) antes de rendirse y
 * lanzar el error final.
 */
async function ejemploRetries(): Promise<void> {
  // Usamos un cliente sin baseUrl porque esta petición apunta a un dominio
  // distinto (httpbin.org) al configurado en "client" (jsonplaceholder).
  const httpbinStatusClient = new SmartFetch();

  try {
    // retries: 2 -> 1 intento inicial + 2 reintentos = 3 intentos totales.
    await httpbinStatusClient.get("https://httpbin.org/status/500", { retries: 2 });

    console.log("[RETRIES] La petición tuvo éxito inesperadamente.");
  } catch (error) {
    if (error instanceof SmartFetchError) {
      // Esto es lo que esperamos: la librería agotó los 3 intentos
      // configurados y, como el servidor siguió respondiendo 500, propaga
      // el error final al código del desarrollador.
      console.log(
        `[RETRIES] SmartFetch falló solo después de agotar los intentos configurados (status ${error.status}).`
      );
    } else {
      console.error("[RETRIES] Error inesperado:", error);
    }
  }
}

/**
 * Punto de entrada del script: ejecuta los ejemplos en orden, separando
 * visualmente cada sección en la consola.
 */
async function main(): Promise<void> {
  console.log("--- Probando GET ---");
  await ejemploGet();

  console.log("\n--- Probando POST ---");
  await ejemploPost();

  console.log("\n--- Probando GET con promesas tradicionales ---");
  ejemploGetConPromesas();

  console.log("\n--- Probando Timeout ---");
  await ejemploTimeout();

  console.log("\n--- Probando Retries ---");
  await ejemploRetries();
}

main();
