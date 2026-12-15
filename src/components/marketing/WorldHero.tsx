"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlacePhoto } from "@/components/places/PlacePhoto";

type Destination = { id: string; name: string; country: string };

export function WorldHero({ places, children }: { places: Destination[]; children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const place = places[index];
  const move = (by: number) => setIndex(i => (i + by + places.length) % places.length);
  return (
    <section className="relative isolate overflow-hidden">
      <PlacePhoto location={place} decorative priority rounded="rounded-none" className="!absolute inset-0 -z-20" />
      <div className="world-scrim absolute inset-0 -z-10" />
      <div className="mx-auto flex min-h-[min(82svh,820px)] max-w-6xl flex-col justify-between gap-32 px-5 pb-7 pt-14 sm:gap-12 lg:pt-24">
        <div className="my-auto max-w-xl">{children}</div>
        <div className="glass flex max-w-full items-center gap-1 self-end rounded-full p-1.5 pl-4 text-white">
          <Link href={`/places/${place.id}`} className="mr-2 flex min-h-11 items-center gap-2 text-sm hover:underline">
            <MapPin className="size-4 shrink-0 text-teal-200" />
            <span aria-live="polite" aria-atomic="true">{place.name}, {place.country}</span>
            <ArrowUpRight className="size-4 shrink-0" />
          </Link>
          <Button size="icon" variant="outline" className="shrink-0" aria-label="Previous destination" onClick={() => move(-1)}><ChevronLeft /></Button>
          <Button size="icon" variant="outline" className="shrink-0" aria-label="Next destination" onClick={() => move(1)}><ChevronRight /></Button>
        </div>
      </div>
    </section>
  );
}
