import { executeFetch, withRetries, withTimeout } from "./executors";
import {
  HttpMethod,
  SmartFetchConfig,
  SmartFetchError,
  SmartFetchHeaders,
  SmartFetchOptions,
  SmartFetchQueryParams,
  SmartFetchResponse,
} from "./types";

/**
 * Número de reintentos que se aplican por defecto cuando ni la instancia ni
 * la petición especifican un valor de `retries` (un (1) intento extra).
 */
const DEFAULT_RETRIES = 1;

/**
 * `SmartFetch` es un wrapper ligero sobre la API nativa `fetch` que
 * simplifica la realización de peticiones HTTP (GET, POST, PUT, PATCH y
 * DELETE) devolviendo respuestas normalizadas y fuertemente tipadas.
 *
 * Todos los métodos devuelven una `Promise`, por lo que pueden consumirse
 * tanto con `.then()/.catch()` como con `async/await`.
 *
 * @example
 * ```ts
 * const client = new SmartFetch("https://api.example.com");
 *
 * // async/await
 * const { data } = await client.get<User[]>("/users");
 *
 * // promesas tradicionales
 * client.post("/users", { name: "Ana" })
 *   .then((res) => console.log(res.data))
 *   .catch((err) => console.error(err));
 * ```
 */
export class SmartFetch {
  /** URL base que se antepone a todas las peticiones. */
  private readonly baseUrl: string;
  /** Cabeceras por defecto enviadas en todas las peticiones. */
  private readonly defaultHeaders: SmartFetchHeaders;
  /** Timeout por defecto (ms) aplicado a todas las peticiones de esta instancia. */
  private readonly defaultTimeout?: number;
  /** Número de reintentos por defecto aplicado a todas las peticiones de esta instancia. */
  private readonly defaultRetries: number;

  /**
   * Crea una nueva instancia de `SmartFetch`.
   *
   * @param baseUrl - URL base opcional que se antepondrá a todas las rutas
   * pasadas a los métodos HTTP. Por defecto es una cadena vacía.
   * @param defaultHeaders - Cabeceras por defecto que se incluirán en todas
   * las peticiones realizadas por esta instancia.
   * @param config - Configuración por defecto de resiliencia (`timeout` y
   * `retries`) aplicada a todas las peticiones de esta instancia, salvo que
   * una llamada puntual la sobrescriba mediante {@link SmartFetchOptions}.
   */
  constructor(
    baseUrl = "",
    defaultHeaders: SmartFetchHeaders = {},
    config: SmartFetchConfig = {}
  ) {
    this.baseUrl = baseUrl;
    this.defaultHeaders = defaultHeaders;
    this.defaultTimeout = config.timeout;
    this.defaultRetries = config.retries ?? DEFAULT_RETRIES;
  }

  /**
   * Construye la URL final combinando la URL base, la ruta solicitada y los
   * parámetros de query string proporcionados.
   *
   * @param url - Ruta o URL absoluta de la petición.
   * @param params - Parámetros de query string a anexar.
   * @returns La URL final como cadena de texto.
   */
  private buildUrl(url: string, params?: SmartFetchQueryParams): string {
    const fullUrl = this.baseUrl ? `${this.baseUrl}${url}` : url;

    if (!params || Object.keys(params).length === 0) {
      return fullUrl;
    }

    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      searchParams.append(key, String(value));
    }

    const separator = fullUrl.includes("?") ? "&" : "?";
    return `${fullUrl}${separator}${searchParams.toString()}`;
  }

  /**
   * Intenta parsear el cuerpo de una `Response` como JSON. Si falla (por
   * ejemplo, porque el cuerpo está vacío o no es JSON válido), se recurre a
   * texto plano.
   *
   * @param response - Objeto `Response` devuelto por `fetch`.
   * @returns El cuerpo de la respuesta ya parseado.
   */
  private async parseBody<T>(response: Response): Promise<T> {
    const contentType = response.headers.get("content-type") ?? "";
    const rawText = await response.text();

    if (!rawText) {
      return undefined as unknown as T;
    }

    if (contentType.includes("application/json")) {
      try {
        return JSON.parse(rawText) as T;
      } catch {
        return rawText as unknown as T;
      }
    }

    return rawText as unknown as T;
  }

  /**
   * Ejecuta una petición HTTP genérica utilizando `fetch` y normaliza la
   * respuesta en un objeto {@link SmartFetchResponse}.
   *
   * @typeParam T - Tipo esperado del cuerpo de la respuesta.
   * @param method - Método HTTP a utilizar (GET, POST, PUT, PATCH, DELETE).
   * @param url - Ruta o URL a la que se realizará la petición.
   * @param body - Cuerpo de la petición, se serializa como JSON si no es
   * `undefined`.
   * @param options - Opciones adicionales (headers, params, signal, timeout, retries).
   * @returns Una promesa que resuelve con la respuesta normalizada.
   * @throws {SmartFetchError} Si la respuesta HTTP no es exitosa (status
   * fuera del rango 200-299).
   */
  private async request<T = unknown>(
    method: HttpMethod,
    url: string,
    body?: unknown,
    options: SmartFetchOptions = {}
  ): Promise<SmartFetchResponse<T>> {
    const finalUrl = this.buildUrl(url, options.params);

    const headers: SmartFetchHeaders = {
      ...this.defaultHeaders,
      ...options.headers,
    };

    const init: RequestInit = {
      method,
      headers,
      signal: options.signal,
    };

    if (body !== undefined) {
      headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
      init.body = JSON.stringify(body);
    }

    const timeout = options.timeout ?? this.defaultTimeout;
    const retries = options.retries ?? this.defaultRetries;

    // Composición de decoradores (patrón Decorator / interceptores AOP):
    // el executor base (fetch nativo) se envuelve primero con el timeout y
    // luego con los reintentos, de forma que cada intento individual de la
    // política de retries respete su propio límite de tiempo. Esto mantiene
    // los métodos HTTP libres de lógica de resiliencia anidada.
    const executor = withRetries(withTimeout(executeFetch, timeout), retries);

    const rawResponse = await executor(finalUrl, init);
    const data = await this.parseBody<T>(rawResponse);

    const response: SmartFetchResponse<T> = {
      data,
      status: rawResponse.status,
      statusText: rawResponse.statusText,
      headers: rawResponse.headers,
      ok: rawResponse.ok,
    };

    if (!response.ok) {
      throw new SmartFetchError<T>(response);
    }

    return response;
  }

  /**
   * Realiza una petición HTTP GET.
   *
   * @typeParam T - Tipo esperado del cuerpo de la respuesta.
   * @param url - Ruta o URL a la que se realizará la petición.
   * @param options - Opciones adicionales (headers, params, signal, timeout, retries).
   * @returns Una promesa que resuelve con la respuesta normalizada.
   */
  public get<T = unknown>(
    url: string,
    options?: SmartFetchOptions
  ): Promise<SmartFetchResponse<T>> {
    return this.request<T>("GET", url, undefined, options);
  }

  /**
   * Realiza una petición HTTP POST.
   *
   * @typeParam T - Tipo esperado del cuerpo de la respuesta.
   * @param url - Ruta o URL a la que se realizará la petición.
   * @param body - Cuerpo de la petición, será serializado como JSON.
   * @param options - Opciones adicionales (headers, params, signal, timeout, retries).
   * @returns Una promesa que resuelve con la respuesta normalizada.
   */
  public post<T = unknown>(
    url: string,
    body?: unknown,
    options?: SmartFetchOptions
  ): Promise<SmartFetchResponse<T>> {
    return this.request<T>("POST", url, body, options);
  }

  /**
   * Realiza una petición HTTP PUT.
   *
   * @typeParam T - Tipo esperado del cuerpo de la respuesta.
   * @param url - Ruta o URL a la que se realizará la petición.
   * @param body - Cuerpo de la petición, será serializado como JSON.
   * @param options - Opciones adicionales (headers, params, signal, timeout, retries).
   * @returns Una promesa que resuelve con la respuesta normalizada.
   */
  public put<T = unknown>(
    url: string,
    body?: unknown,
    options?: SmartFetchOptions
  ): Promise<SmartFetchResponse<T>> {
    return this.request<T>("PUT", url, body, options);
  }

  /**
   * Realiza una petición HTTP PATCH.
   *
   * @typeParam T - Tipo esperado del cuerpo de la respuesta.
   * @param url - Ruta o URL a la que se realizará la petición.
   * @param body - Cuerpo de la petición, será serializado como JSON.
   * @param options - Opciones adicionales (headers, params, signal, timeout, retries).
   * @returns Una promesa que resuelve con la respuesta normalizada.
   */
  public patch<T = unknown>(
    url: string,
    body?: unknown,
    options?: SmartFetchOptions
  ): Promise<SmartFetchResponse<T>> {
    return this.request<T>("PATCH", url, body, options);
  }

  /**
   * Realiza una petición HTTP DELETE.
   *
   * @typeParam T - Tipo esperado del cuerpo de la respuesta.
   * @param url - Ruta o URL a la que se realizará la petición.
   * @param options - Opciones adicionales (headers, params, signal, timeout, retries).
   * @returns Una promesa que resuelve con la respuesta normalizada.
   */
  public delete<T = unknown>(
    url: string,
    options?: SmartFetchOptions
  ): Promise<SmartFetchResponse<T>> {
    return this.request<T>("DELETE", url, undefined, options);
  }
}
