/**
 * Read an API response once and decode JSON safely. ASP.NET errors, proxy
 * errors, and misconfigured base URLs sometimes return plain text or HTML;
 * response.json() then throws an opaque native SyntaxError. This reports the
 * HTTP status, content type, and a short body preview instead.
 */
export async function readApiJson(response, label = "API request") {
  const raw = await response.text();
  if (!raw || !raw.trim()) return null;

  try {
    return JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (_) {
    const contentType = response.headers?.get?.("content-type") || "unknown content-type";
    const preview = raw.replace(/\s+/g, " ").trim().slice(0, 300);
    throw new Error(
      `${label} returned non-JSON (HTTP ${response.status}, ${contentType}). ` +
      `Response preview: ${preview}`
    );
  }
}

export function apiErrorMessage(body, fallback = "Request failed.") {
  if (typeof body === "string" && body.trim()) return body.trim();
  return body?.message || body?.detail || body?.title || fallback;
}
