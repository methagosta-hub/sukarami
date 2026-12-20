"use client";

import { useState } from "react";
import { IkonDesa } from "../publik/ikon-desa";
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
        <IkonDesa name="map" size={32} />
        Peta Interaktif
      </button>
      {open && <PublicPopulationMap onClose={() => setOpen(false)} />}
    </>
  );
}
