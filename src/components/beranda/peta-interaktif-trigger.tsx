"use client";

import { useState } from "react";
import { MapPinned } from "lucide-react";
import { PublicPopulationMap } from "@/components/perangkat/public-population-map";

export function PetaInteraktifTrigger() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="button button--hero-glass bj-hero-map-trigger"
        onClick={() => setOpen(true)}
      >
        <MapPinned size={17} />
        Peta Interaktif
      </button>
      {open && <PublicPopulationMap onClose={() => setOpen(false)} />}
    </>
  );
}
