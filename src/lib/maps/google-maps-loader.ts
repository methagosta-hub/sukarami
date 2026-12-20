import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

type GoogleMapsLoaderState = {
  apiKey: string;
  promise: Promise<google.maps.MapsLibrary>;
};
type GoogleMapsWindow = Window & {
  __bandarJayaGoogleMapsLoader?: GoogleMapsLoaderState;
};

/** Shared singleton survives Next.js Fast Refresh and route changes. */
export function loadGoogleMaps(apiKey: string) {
  if (typeof window === "undefined") {
    throw new Error("Google Maps hanya dapat dimuat di browser.");
  }

  const browserWindow = window as GoogleMapsWindow;
  const existing = browserWindow.__bandarJayaGoogleMapsLoader;

  if (existing) {
    if (existing.apiKey !== apiKey) {
      throw new Error("Google Maps sudah menggunakan API Key berbeda. Muat ulang halaman setelah mengubah .env.local.");
    }
    return existing.promise;
  }

  setOptions({ key: apiKey, v: "weekly" });
  const promise = importLibrary("maps") as Promise<google.maps.MapsLibrary>;
  browserWindow.__bandarJayaGoogleMapsLoader = { apiKey, promise };

  void promise.catch(() => {
    if (browserWindow.__bandarJayaGoogleMapsLoader?.promise === promise) {
      delete browserWindow.__bandarJayaGoogleMapsLoader;
    }
  });

  return promise;
}