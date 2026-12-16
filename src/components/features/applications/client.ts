import type { ApiResponse } from "@/lib/api/response";

export async function appRequest<T>(path: string, method = "GET", data?: object): Promise<T> {
  const form = data instanceof FormData ? data : null;
  const response = await fetch("/api/" + path, {
    method, cache: "no-store",
    ...(data && { body: form ?? JSON.stringify(data), headers: form ? undefined : { "Content-Type": "application/json" } }),
  });
  const result: ApiResponse<T> = await response.json();
  if ("error" in result) throw new Error(Object.values(result.error.fieldErrors ?? {})[0]?.[0] ?? result.error.message);
  return result.data;
}

export function safeLink(value: string | null) {
  return value && /^\/(?![\\/])[^\\\u0000-\u001f]*$/.test(value) ? value : null;
}

export const notificationKey = (userId: string) => ["notifications", userId];
