export type ApiErrorBody = {
  message: string;
  details?: Array<{ field?: string; error: string }>;
};

export function badRequest(message: string, details?: ApiErrorBody["details"]): ApiErrorBody {
  return { message, details };
}

export function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

