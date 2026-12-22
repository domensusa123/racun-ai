
// Use the browser's validity rules, but show an accessible, persistent message
// instead of depending on the browser's temporary (and sometimes hidden) tooltip.
export function loginFormError(form: HTMLFormElement): string {
  const field = form.querySelector<HTMLInputElement>("input:invalid");
  if (!field) return "";
  if (field.type === "email") return "Vnesi veljaven e-naslov.";
  if (field.name === "newPassword") return "Novo geslo mora imeti vsaj 10 znakov.";
  if (field.type === "password") return "Vnesi geslo.";
  if (field.name === "second_factor") return "Vnesi varnostno ali obnovitveno kodo.";
  return "Izpolni vsa obvezna polja.";
}

export async function postAuth(endpoint: string, body: Record<string, unknown>) {
  let response: Response;
  try {
    response = await fetch("/api/auth/" + endpoint, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Povezava s strežnikom ni uspela. Poskusi znova.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status >= 500
      ? "Prijava trenutno ni na voljo. Poskusi znova."
      : typeof result?.detail === "string" && result.detail.trim()
        ? result.detail
        : response.status === 401
          ? "Napačen e-naslov ali geslo."
          : response.status === 429
            ? "Preveč poskusov prijave. Poskusi čez 5 minut."
          : "Preveri vnesene podatke.";
    throw new Error(message);
  }
  if (!result || typeof result !== "object") {
    throw new Error("Prijava trenutno ni na voljo. Poskusi znova.");
  }
  return result;
}

export function LoginError({message}: {message: string}) {
  if (!message) return null;
  return <div id="login-error" role="alert" className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-900 dark:border-red-500/60 dark:bg-red-950 dark:text-red-100">
    <span aria-hidden="true" className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-current text-sm font-bold">!</span>
    <div className="min-w-0 text-sm"><p className="font-bold">Prijava ni uspela</p><p className="mt-1 whitespace-pre-line">{message}</p></div>
  </div>;
}
