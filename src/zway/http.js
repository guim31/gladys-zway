// -----------------------------------------------------------------------------
// The one function that talks to the network: an HTTP request with a JSON
// answer, on the fetch of Node. The client takes it as a parameter: the tests
// replace it with an in-memory Z-Way (test/helpers/fakeZway.js).
// -----------------------------------------------------------------------------

// The device list of a large Z-Way is a few hundred KB.
const MAX_BODY_BYTES = 8 * 1024 * 1024;

/**
 * @param {string} url absolute URL
 * @param {object} [options]
 * @param {string} [options.method]
 * @param {Record<string, string>} [options.headers]
 * @param {unknown} [options.json] body, sent as JSON
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ status: number, body: string }>}
 */
export async function httpRequest(
  url,
  { method = 'GET', headers = {}, json, timeoutMs = 15_000 } = {},
) {
  const response = await fetch(url, {
    method,
    headers: {
      accept: 'application/json',
      ...(json === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    body: json === undefined ? undefined : JSON.stringify(json),
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const length = Number(response.headers.get('content-length'));
  if (length > MAX_BODY_BYTES) {
    await response.body?.cancel();
    throw new Error('Response too large');
  }
  const body = await response.text();
  if (body.length > MAX_BODY_BYTES) {
    throw new Error('Response too large');
  }
  return { status: response.status, body };
}
