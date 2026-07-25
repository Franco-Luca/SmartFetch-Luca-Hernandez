import { SmartFetch } from "../src/SmartFetch";
import { SmartFetchError, SmartFetchTimeoutError } from "../src/types";

/**
 * Crea un objeto `Response` simulado para ser devuelto por el mock de
 * `fetch` en cada prueba.
 */
function createMockResponse(
  body: unknown,
  init: { status?: number; statusText?: string } = {}
): Response {
  const { status = 200, statusText = "OK" } = init;
  const hasBody = status !== 204 && status !== 304 && body !== null;
  return new Response(hasBody ? JSON.stringify(body) : null, {
    status,
    statusText,
    headers: hasBody ? { "content-type": "application/json" } : undefined,
  });
}

describe("SmartFetch", () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("realiza una petición GET correctamente formateada y resuelve la promesa (async/await)", async () => {
    fetchMock.mockResolvedValueOnce(createMockResponse({ id: 1, name: "Ana" }));

    const client = new SmartFetch("https://api.example.com");
    const response = await client.get<{ id: number; name: string }>("/users/1");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe("https://api.example.com/users/1");
    expect(calledInit).toMatchObject({ method: "GET" });
    expect(calledInit.body).toBeUndefined();

    expect(response.ok).toBe(true);
    expect(response.status).toBe(200);
    expect(response.data).toEqual({ id: 1, name: "Ana" });
  });

  it("anexa parámetros de query string en peticiones GET", async () => {
    fetchMock.mockResolvedValueOnce(createMockResponse([]));

    const client = new SmartFetch("https://api.example.com");
    await client.get("/users", { params: { page: 2, active: true } });

    const [calledUrl] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe("https://api.example.com/users?page=2&active=true");
  });

  it("realiza una petición POST enviando el body serializado como JSON", async () => {
    const payload = { name: "Luca" };
    fetchMock.mockResolvedValueOnce(
      createMockResponse({ id: 10, ...payload }, { status: 201, statusText: "Created" })
    );

    const client = new SmartFetch("https://api.example.com");
    const response = await client.post<{ id: number; name: string }>("/users", payload);

    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe("https://api.example.com/users");
    expect(calledInit.method).toBe("POST");
    expect(calledInit.body).toBe(JSON.stringify(payload));
    expect(calledInit.headers["Content-Type"]).toBe("application/json");

    expect(response.status).toBe(201);
    expect(response.data).toEqual({ id: 10, name: "Luca" });
  });

  it("realiza una petición PUT enviando el body serializado como JSON", async () => {
    const payload = { name: "Luca actualizado" };
    fetchMock.mockResolvedValueOnce(createMockResponse(payload));

    const client = new SmartFetch("https://api.example.com");
    const response = await client.put<typeof payload>("/users/1", payload);

    const [, calledInit] = fetchMock.mock.calls[0];
    expect(calledInit.method).toBe("PUT");
    expect(calledInit.body).toBe(JSON.stringify(payload));
    expect(response.data).toEqual(payload);
  });

  it("realiza una petición PATCH enviando el body serializado como JSON", async () => {
    const payload = { name: "Parcial" };
    fetchMock.mockResolvedValueOnce(createMockResponse(payload));

    const client = new SmartFetch("https://api.example.com");
    const response = await client.patch<typeof payload>("/users/1", payload);

    const [, calledInit] = fetchMock.mock.calls[0];
    expect(calledInit.method).toBe("PATCH");
    expect(calledInit.body).toBe(JSON.stringify(payload));
    expect(response.data).toEqual(payload);
  });

  it("realiza una petición DELETE sin body", async () => {
    fetchMock.mockResolvedValueOnce(createMockResponse(null, { status: 204, statusText: "No Content" }));

    const client = new SmartFetch("https://api.example.com");
    const response = await client.delete("/users/1");

    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe("https://api.example.com/users/1");
    expect(calledInit.method).toBe("DELETE");
    expect(calledInit.body).toBeUndefined();
    expect(response.status).toBe(204);
  });

  it("soporta el manejo de la respuesta mediante promesas tradicionales (.then/.catch)", () => {
    fetchMock.mockResolvedValueOnce(createMockResponse({ ok: true }));

    const client = new SmartFetch("https://api.example.com");

    return client
      .get("/health")
      .then((response) => {
        expect(response.data).toEqual({ ok: true });
      })
      .catch(() => {
        throw new Error("No debería entrar en el catch");
      });
  });

  it("lanza SmartFetchError cuando la respuesta HTTP no es exitosa", async () => {
    fetchMock.mockResolvedValueOnce(
      createMockResponse({ message: "No encontrado" }, { status: 404, statusText: "Not Found" })
    );

    const client = new SmartFetch("https://api.example.com");

    await expect(client.get("/users/999")).rejects.toBeInstanceOf(SmartFetchError);

    fetchMock.mockResolvedValueOnce(
      createMockResponse({ message: "No encontrado" }, { status: 404, statusText: "Not Found" })
    );

    await client.get("/users/999").catch((error) => {
      expect(error).toBeInstanceOf(SmartFetchError);
      expect(error.status).toBe(404);
      expect(error.data).toEqual({ message: "No encontrado" });
    });
  });

  it("incluye las cabeceras por defecto y las combina con las específicas de la petición", async () => {
    fetchMock.mockResolvedValueOnce(createMockResponse({}));

    const client = new SmartFetch("https://api.example.com", {
      Authorization: "Bearer token123",
    });

    await client.get("/profile", { headers: { "X-Custom": "abc" } });

    const [, calledInit] = fetchMock.mock.calls[0];
    expect(calledInit.headers).toMatchObject({
      Authorization: "Bearer token123",
      "X-Custom": "abc",
    });
  });

  describe("timeout", () => {
    it("aborta la petición y lanza SmartFetchTimeoutError si se supera el tiempo configurado", async () => {
      jest.useFakeTimers();

      // Simulamos una petición que nunca resuelve por sí sola, salvo que se
      // aborte la señal (lo que hará withTimeout al vencer el timeout).
      fetchMock.mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => {
              const abortError = new Error("The operation was aborted");
              abortError.name = "AbortError";
              reject(abortError);
            });
          })
      );

      const client = new SmartFetch("https://api.example.com");
      const requestPromise = client.get("/slow", { timeout: 1000, retries: 0 });
      const assertion = expect(requestPromise).rejects.toBeInstanceOf(SmartFetchTimeoutError);

      await jest.advanceTimersByTimeAsync(1000);

      await assertion;
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("no lanza timeout si la respuesta llega antes del límite configurado", async () => {
      jest.useFakeTimers();

      fetchMock.mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            setTimeout(() => resolve(createMockResponse({ ok: true })), 100);
          })
      );

      const client = new SmartFetch("https://api.example.com");
      const requestPromise = client.get("/fast", { timeout: 1000, retries: 0 });

      await jest.advanceTimersByTimeAsync(100);

      const response = await requestPromise;
      expect(response.data).toEqual({ ok: true });
    });
  });

  describe("retries", () => {
    it("reintenta automáticamente ante un error 500 y devuelve la respuesta exitosa del segundo intento", async () => {
      fetchMock
        .mockResolvedValueOnce(createMockResponse({ message: "Server error" }, { status: 500, statusText: "Internal Server Error" }))
        .mockResolvedValueOnce(createMockResponse({ ok: true }));

      const client = new SmartFetch("https://api.example.com");
      const response = await client.get("/flaky");

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(response.status).toBe(200);
      expect(response.data).toEqual({ ok: true });
    });

    it("reintenta automáticamente ante un problema de red y luego resuelve exitosamente", async () => {
      fetchMock
        .mockRejectedValueOnce(new TypeError("network error"))
        .mockResolvedValueOnce(createMockResponse({ ok: true }));

      const client = new SmartFetch("https://api.example.com");
      const response = await client.get("/network-flaky");

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(response.data).toEqual({ ok: true });
    });

    it("respeta el número de reintentos configurado y lanza el error tras agotarlos", async () => {
      fetchMock.mockResolvedValue(
        createMockResponse({ message: "Server error" }, { status: 500, statusText: "Internal Server Error" })
      );

      const client = new SmartFetch("https://api.example.com");

      await expect(client.get("/always-failing", { retries: 2 })).rejects.toBeInstanceOf(SmartFetchError);

      // 1 intento inicial + 2 reintentos = 3 llamadas a fetch.
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("NO reintenta ante errores de cliente (4xx)", async () => {
      fetchMock.mockResolvedValueOnce(
        createMockResponse({ message: "Bad Request" }, { status: 400, statusText: "Bad Request" })
      );

      const client = new SmartFetch("https://api.example.com");

      await expect(client.get("/bad-request", { retries: 3 })).rejects.toBeInstanceOf(SmartFetchError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("realiza un (1) reintento extra por defecto cuando no se especifica retries", async () => {
      fetchMock.mockResolvedValue(
        createMockResponse({ message: "Server error" }, { status: 500, statusText: "Internal Server Error" })
      );

      const client = new SmartFetch("https://api.example.com");

      await expect(client.get("/default-retries")).rejects.toBeInstanceOf(SmartFetchError);

      // 1 intento inicial + 1 reintento por defecto = 2 llamadas a fetch.
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});
