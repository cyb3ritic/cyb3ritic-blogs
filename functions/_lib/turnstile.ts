const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

interface TurnstileVerifyResponse {
  success: boolean;
  "error-codes"?: string[];
}

export async function verifyTurnstile(
  token: string,
  remoteIp: string | null,
  secretKey: string
): Promise<{ ok: boolean; errorCodes?: string[] }> {
  const form = new URLSearchParams();
  form.set("secret", secretKey);
  form.set("response", token);
  if (remoteIp) {
    form.set("remoteip", remoteIp);
  }

  const res = await fetch(TURNSTILE_VERIFY_URL, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    return { ok: false, errorCodes: [`http_${res.status}`] };
  }

  const data = (await res.json()) as TurnstileVerifyResponse;
  return {
    ok: Boolean(data.success),
    errorCodes: data["error-codes"],
  };
}
