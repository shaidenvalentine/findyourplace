import { z } from "zod";

export function reportId(input: unknown) {
  return z.uuid().safeParse(input).data;
}

export function accountPath(returning: boolean, id?: string, login = false) {
  const query = new URLSearchParams();
  if (returning) query.set("return", "1");
  if (id && reportId(id)) query.set("report", id);
  return (login ? "/login" : "/dashboard") + (query.size ? "?" + query.toString() : "");
}
