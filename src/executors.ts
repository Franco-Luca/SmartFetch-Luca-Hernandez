import { SmartFetchTimeoutError } from "./types";

/**
 * Función encargada de ejecutar una petición HTTP y devolver el `Response`
 * crudo de `fetch`. Representa el "núcleo" de la cadena de ejecución sobre
 * el que se aplican las decoraciones de timeout y reintentos.
 */
export type RequestExecutor = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Executor base: simplemente delega en el `fetch` nativo del entorno.
 *
 * Este es el extremo final de la cadena de decoradores (patrón
 * *Decorator*), sobre el cual {@link withTimeout} y {@link withRetries} se
 * envuelven para agregar comportamiento transversal (AOP) sin modificar la
 * lógica de los métodos HTTP de {@link SmartFetch}.
 *
 * @param url - URL final a la que se realizará la petición.
 * @param init - Opciones nativas de `fetch` (método, headers, body, signal).
 * @returns La respuesta cruda devuelta por `fetch`.
 */
export const executeFetch: RequestExecutor = (url, init) => fetch(url, init);

/**
 * Decorador (patrón *Decorator* / interceptor tipo AOP) que envuelve un
 * {@link RequestExecutor} agregándole un tiempo máximo de espera.
 *
 * Si `timeoutMs` no se proporciona (o es `undefined`), el executor original
 * se devuelve sin modificaciones (no-op), evitando overhead innecesario.
 *
 * Internamente utiliza `AbortController` para cancelar la petición nativa de
 * `fetch` si el servidor no responde a tiempo. Si existía una señal externa
 * (`init.signal`) provista por el usuario, ambas señales se combinan: la
 * petición se aborta si cualquiera de las dos se dispara primero.
 *
 * @param executor - Executor a decorar (por ejemplo, {@link executeFetch} o
 * el resultado de aplicar otro decorador como {@link withRetries}).
 * @param timeoutMs - Tiempo máximo de espera en milisegundos.
 * @returns Un nuevo {@link RequestExecutor} que aplica el timeout.
 * @throws {SmartFetchTimeoutError} Si la petición no se completa dentro del
 * tiempo configurado.
 */
export function withTimeout(executor: RequestExecutor, timeoutMs?: number): RequestExecutor {
  if (!timeoutMs || timeoutMs <= 0) {
    return executor;
  }

  return async (url, init) => {
    const controller = new AbortController();
    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const externalSignal = init.signal ?? undefined;
    const onExternalAbort = () => controller.abort();

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort);
      }
    }

    try {
      return await executor(url, { ...init, signal: controller.signal });
    } catch (error) {
      if (timedOut) {
        throw new SmartFetchTimeoutError(timeoutMs);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  };
}

/**
 * Determina si una respuesta HTTP corresponde a un error de servidor
 * (status 5xx), condición que sí amerita un reintento automático.
 *
 * @param response - Respuesta cruda devuelta por `fetch`.
 * @returns `true` si el status está en el rango 500-599.
 */
function isServerError(response: Response): boolean {
  return response.status >= 500 && response.status <= 599;
}

/**
 * Decorador (patrón *Decorator* / interceptor tipo AOP) que envuelve un
 * {@link RequestExecutor} agregándole reintentos automáticos.
 *
 * Se reintenta la petición cuando:
 * - `fetch` rechaza la promesa (problema de red, DNS, timeout, etc.).
 * - La respuesta tiene un status de error de servidor (5xx).
 *
 * Los errores de cliente (4xx) **nunca** disparan reintentos: en ese caso la
 * respuesta se devuelve tal cual en el primer intento.
 *
 * @param executor - Executor a decorar (típicamente {@link executeFetch},
 * opcionalmente ya decorado con {@link withTimeout}).
 * @param retries - Número de reintentos adicionales luego del primer
 * intento. Por ejemplo, `retries = 1` implica un máximo de 2 intentos
 * totales.
 * @returns Un nuevo {@link RequestExecutor} que aplica la política de
 * reintentos.
 */
export function withRetries(executor: RequestExecutor, retries: number): RequestExecutor {
  if (!retries || retries <= 0) {
    return executor;
  }

  return async (url, init) => {
    let attempt = 0;

    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        const response = await executor(url, init);

        if (isServerError(response) && attempt < retries) {
          attempt++;
          continue;
        }

        return response;
      } catch (error) {
        if (attempt < retries) {
          attempt++;
          continue;
        }
        throw error;
      }
    }
  };
}
