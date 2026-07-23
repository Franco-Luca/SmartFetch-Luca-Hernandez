/**
 * example.ts
 *
 * Ejemplo de uso de la librería SmartFetch contra la API pública de pruebas
 * JSONPlaceholder (https://jsonplaceholder.typicode.com).
 *
 * Cómo ejecutarlo:
 *   npx ts-node --transpile-only example.ts
 */
import { SmartFetch } from "./src/SmartFetch";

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
 * Punto de entrada del script: ejecuta los ejemplos en orden.
 */
async function main(): Promise<void> {
  await ejemploGet();
  await ejemploPost();
  ejemploGetConPromesas();
}

main();
