/**
 * Métodos HTTP soportados por {@link SmartFetch}.
 */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Cabeceras HTTP representadas como un objeto clave-valor.
 */
export type SmartFetchHeaders = Record<string, string>;

/**
 * Parámetros de query string que se anexarán a la URL de la petición.
 */
export type SmartFetchQueryParams = Record<string, string | number | boolean>;

/**
 * Opciones aceptadas por los métodos HTTP de {@link SmartFetch}.
 */
export interface SmartFetchOptions {
  /** Cabeceras adicionales a enviar en la petición. */
  headers?: SmartFetchHeaders;
  /** Parámetros de query string a anexar a la URL. */
  params?: SmartFetchQueryParams;
  /** Señal externa para abortar la petición manualmente. */
  signal?: AbortSignal;
  /**
   * Tiempo máximo de espera (en milisegundos) para esta petición. Si el
   * servidor no responde dentro de este lapso, la petición se cancela
   * automáticamente y se lanza un {@link SmartFetchTimeoutError}.
   *
   * Sobrescribe, únicamente para esta llamada, el valor configurado en el
   * constructor de {@link SmartFetch}.
   */
  timeout?: number;
  /**
   * Número de reintentos automáticos a realizar si la petición falla por un
   * problema de red o por un error de servidor (status 5xx). Los errores de
   * cliente (status 4xx) nunca disparan reintentos.
   *
   * Sobrescribe, únicamente para esta llamada, el valor configurado en el
   * constructor de {@link SmartFetch}.
   */
  retries?: number;
}

/**
 * Configuración por defecto que puede establecerse al crear una instancia de
 * {@link SmartFetch}, aplicable a todas las peticiones que no especifiquen
 * sus propios valores en {@link SmartFetchOptions}.
 */
export interface SmartFetchConfig {
  /** Timeout por defecto (en milisegundos) para todas las peticiones. */
  timeout?: number;
  /**
   * Número de reintentos por defecto para todas las peticiones. Si no se
   * especifica, la librería realiza un (1) reintento extra ante fallos de
   * red o errores 5xx.
   */
  retries?: number;
}

/**
 * Respuesta normalizada que devuelven todos los métodos de {@link SmartFetch}.
 *
 * @typeParam T - Tipo esperado del cuerpo de la respuesta ya parseado.
 */
export interface SmartFetchResponse<T = unknown> {
  /** Cuerpo de la respuesta, parseado como JSON si es posible, o como texto. */
  data: T;
  /** Código de estado HTTP de la respuesta (ej. 200, 404). */
  status: number;
  /** Texto asociado al código de estado (ej. "OK", "Not Found"). */
  statusText: string;
  /** Cabeceras devueltas por el servidor. */
  headers: Headers;
  /** Indica si la respuesta tuvo un código de estado exitoso (200-299). */
  ok: boolean;
}

/**
 * Error lanzado por {@link SmartFetch} cuando la respuesta HTTP no es exitosa
 * (código de estado fuera del rango 200-299).
 */
export class SmartFetchError<T = unknown> extends Error {
  /** Código de estado HTTP de la respuesta que produjo el error. */
  public readonly status: number;
  /** Texto asociado al código de estado. */
  public readonly statusText: string;
  /** Cuerpo de la respuesta de error, ya parseado. */
  public readonly data: T;

  constructor(response: SmartFetchResponse<T>) {
    super(`SmartFetch request failed with status ${response.status} (${response.statusText})`);
    this.name = "SmartFetchError";
    this.status = response.status;
    this.statusText = response.statusText;
    this.data = response.data;
  }
}

/**
 * Error lanzado por {@link SmartFetch} cuando una petición supera el tiempo
 * máximo de espera (`timeout`) configurado, ya sea de forma global en el
 * constructor o específica para esa llamada.
 */
export class SmartFetchTimeoutError extends Error {
  /** Tiempo máximo de espera (en milisegundos) que fue superado. */
  public readonly timeout: number;

  constructor(timeout: number) {
    super(`SmartFetch request timed out after ${timeout}ms`);
    this.name = "SmartFetchTimeoutError";
    this.timeout = timeout;
  }
}
