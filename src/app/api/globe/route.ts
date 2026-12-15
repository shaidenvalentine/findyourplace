import { LOCATIONS } from "@/data/locations";

export const dynamic = "force-static";

export function GET() {
  return Response.json(LOCATIONS.flatMap(({ latitude, longitude }) =>
    latitude !== null && longitude !== null ? [[latitude, longitude]] : []));
}
