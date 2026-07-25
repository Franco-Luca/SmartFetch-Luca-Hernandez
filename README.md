# SmartFetch. Franco Luca - Manuel Hernandez  

`SmartFetch` es una librería ligera en TypeScript que envuelve la API nativa `fetch` del navegador/Node.js, agregando:

- Métodos HTTP tipados: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
- Respuestas normalizadas (`data`, `status`, `statusText`, `headers`, `ok`).
- Soporte para **timeouts** configurables (cancelación automática con `AbortController`).
- **Reintentos automáticos** ante errores de red o de servidor (5xx).
- Cero dependencias externas: todo se construye sobre `fetch` nativo.

## Instalación

> El paquete se distribuye vía NPM bajo el nombre `smartfetch` (simulación para efectos de esta entrega).

```bash
npm install smartfetch
```

También puedes usar `yarn` o `pnpm`:

```bash
yarn add smartfetch
# o
pnpm add smartfetch
```

**Requisitos:** Node.js >= 20 (o cualquier entorno con `fetch` global disponible).

## Integración en un proyecto

### TypeScript

```ts
import { SmartFetch } from "smartfetch";

const client = new SmartFetch("https://api.example.com");
```

### JavaScript (CommonJS)

```js
const { SmartFetch } = require("smartfetch");

const client = new SmartFetch("https://api.example.com");
```

### Creación de una instancia

El constructor acepta tres parámetros opcionales:

```ts
const client = new SmartFetch(
  "https://api.example.com",       // baseUrl: se antepone a todas las rutas
  { Authorization: "Bearer TOKEN" }, // defaultHeaders: headers comunes a toda petición
  { timeout: 5000, retries: 2 }      // config: valores por defecto de resiliencia
);
```

- `baseUrl` (opcional): URL base para todas las peticiones.
- `defaultHeaders` (opcional): cabeceras que se enviarán en todas las peticiones.
- `config` (opcional):
  - `timeout`: tiempo máximo (ms) por defecto para todas las peticiones.
  - `retries`: número de reintentos por defecto (si no se indica, la librería aplica **1 reintento extra**).

## Uso: llamadas HTTP

Todos los métodos devuelven una `Promise<SmartFetchResponse<T>>`, por lo que pueden usarse tanto con `async/await` como con `.then()/.catch()`.

### GET

```ts
// async/await
try {
  const response = await client.get<{ id: number; name: string }>("/users/1");
  console.log(response.data);
} catch (error) {
  console.error(error);
}

// promesas tradicionales
client
  .get("/users/1")
  .then((response) => console.log(response.data))
  .catch((error) => console.error(error));
```

Con parámetros de query string:

```ts
await client.get("/users", { params: { page: 2, active: true } });
// -> GET /users?page=2&active=true
```

### POST

```ts
const nuevoUsuario = { name: "Ana", email: "ana@example.com" };

const response = await client.post("/users", nuevoUsuario, {
  headers: { Authorization: "Bearer TOKEN" },
});

console.log(response.status, response.data);
```

### PUT / PATCH

```ts
// Reemplazo completo del recurso
await client.put("/users/1", { name: "Ana", email: "ana@example.com" });

// Actualización parcial
await client.patch("/users/1", { email: "nuevo-email@example.com" });
```

### DELETE

```ts
await client.delete("/users/1");
```

## Configuración de Timeouts

Puedes definir un timeout global (en el constructor) o específico por petición. Si el servidor no responde dentro del tiempo indicado, la petición se cancela automáticamente y se lanza un `SmartFetchTimeoutError`.

```ts
import { SmartFetch, SmartFetchTimeoutError } from "smartfetch";

const client = new SmartFetch("https://api.example.com", {}, { timeout: 3000 });

try {
  // Sobrescribe el timeout global solo para esta petición.
  await client.get("/reporte-pesado", { timeout: 10000 });
} catch (error) {
  if (error instanceof SmartFetchTimeoutError) {
    console.error(`La petición superó ${error.timeout}ms`);
  }
}
```

## Configuración de Reintentos (Retries)

La librería reintenta automáticamente ante:

- Problemas de red (la petición `fetch` falla/rechaza).
- Errores de servidor, status `5xx`.

Los errores de cliente (`4xx`) **nunca** disparan reintentos.

```ts
const client = new SmartFetch("https://api.example.com", {}, { retries: 3 });

// Esta petición hereda el valor global (3 reintentos = 4 intentos totales).
await client.get("/endpoint-inestable");

// Sobrescribe el valor solo para esta llamada.
await client.get("/endpoint-critico", { retries: 5 });

// Desactiva los reintentos para esta llamada puntual.
await client.get("/sin-reintentos", { retries: 0 });
```

Si no se especifica `retries` ni en el constructor ni en la petición, `SmartFetch` realiza **1 reintento extra** por defecto.

## Manejo de errores

| Error                 | Cuándo se lanza                                                        |
| --------------------- | ------------------------------------------------------------------------ |
| `SmartFetchError`      | La respuesta HTTP tiene un status fuera del rango 200-299.               |
| `SmartFetchTimeoutError` | La petición supera el `timeout` configurado.                           |

```ts
import { SmartFetchError, SmartFetchTimeoutError } from "smartfetch";

try {
  await client.get("/recurso-inexistente");
} catch (error) {
  if (error instanceof SmartFetchTimeoutError) {
    // timeout
  } else if (error instanceof SmartFetchError) {
    console.error(error.status, error.data);
  }
}
```

## Scripts disponibles

```bash
npm run build     # Compila la librería (TypeScript -> dist/)
npm test          # Ejecuta la suite de pruebas con Jest
npm run example   # Ejecuta example.ts contra la API pública JSONPlaceholder
```

## Ejemplo completo

Consulta el archivo [`example.ts`](./example.ts) en la raíz del repositorio para ver un script ejecutable de extremo a extremo contra `https://jsonplaceholder.typicode.com`.
