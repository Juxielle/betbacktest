import type { FormEvent } from "react";
import { isAxiosError } from "axios";
export function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
}
export function message(e: unknown) {
  if (isAxiosError(e))
    return (
      e.response?.data?.error?.message ||
      e.response?.data?.message ||
      "API indisponible. Vérifiez la connexion."
    );
  return e instanceof Error ? e.message : "Opération impossible.";
}
