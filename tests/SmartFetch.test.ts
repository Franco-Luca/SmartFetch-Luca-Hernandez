import { SmartFetch } from "../src/SmartFetch";
import { SmartFetchError } from "../src/types";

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
});
