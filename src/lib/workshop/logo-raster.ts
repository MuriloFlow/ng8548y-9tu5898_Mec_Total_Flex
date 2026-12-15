"use client";

import { useEffect, useState } from "react";
import { LOGO_PDF_DATA_URL } from "@/lib/workshop/logo-pdf-data";

const LOGO_PNG_SRC = "/assets/logo.png";
const LOGO_PDF_SRC = "/assets/logo-pdf.png";
const LOGO_SVG_SRC = "/assets/logo.svg";
const RASTER_WIDTH = 460;
const RASTER_HEIGHT = 260;

let cachedPng: string | null = null;
let pendingPng: Promise<string> | null = null;
let cachedDocumentPng: string | null = null;
let pendingDocumentPng: Promise<string> | null = null;

type RasterBackground = "white" | "dark" | "none";

function rasterizeImage(image: HTMLImageElement, background: RasterBackground) {
  const canvas = document.createElement("canvas");
  const usePad = background !== "none";
  canvas.width = usePad ? RASTER_WIDTH : image.width || RASTER_WIDTH;
  canvas.height = usePad ? RASTER_HEIGHT : image.height || RASTER_HEIGHT;

  const context = canvas.getContext("2d");
  if (!context) return "";

  if (background === "white") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;
    context.drawImage(
      image,
      (canvas.width - drawWidth) / 2,
      (canvas.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
  } else if (background === "dark") {
    context.fillStyle = "#09090b";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;
    context.drawImage(
      image,
      (canvas.width - drawWidth) / 2,
      (canvas.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
  } else {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }

  return canvas.toDataURL("image/png");
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }

    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function fetchAssetDataUrl(src: string) {
  if (typeof window === "undefined") return "";
  try {
    const response = await fetch(src, { cache: "force-cache" });
    if (!response.ok) return "";
    const blob = await response.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
}

async function resolveLogoRaster(background: RasterBackground) {
  const pngImage = await loadImage(LOGO_PNG_SRC);
  if (pngImage?.width) {
    const dataUrl = rasterizeImage(pngImage, background);
    if (dataUrl.startsWith("data:image/")) return dataUrl;
  }

  const pngDataUrl = await fetchAssetDataUrl(LOGO_PNG_SRC);
  if (pngDataUrl.startsWith("data:image/png") || pngDataUrl.startsWith("data:image/jpeg")) {
    return pngDataUrl;
  }

  const svgImage = await loadImage(LOGO_SVG_SRC);
  if (svgImage) {
    return rasterizeImage(svgImage, background === "none" ? "white" : background);
  }

  return "";
}

/** Carrega logo para telas claras (app). */
export function loadLogoPngDataUrl(): Promise<string> {
  if (cachedPng) return Promise.resolve(cachedPng);
  if (pendingPng) return pendingPng;

  pendingPng = resolveLogoRaster("white")
    .then((dataUrl) => {
      cachedPng = dataUrl;
      return dataUrl;
    })
    .finally(() => {
      pendingPng = null;
    });

  return pendingPng;
}

/** PNG estático para PDF/impressão em papel branco (`scripts/bake-pdf-logo.mjs`). */
export function loadDocumentLogoPngDataUrl(): Promise<string> {
  if (cachedDocumentPng) return Promise.resolve(cachedDocumentPng);
  if (pendingDocumentPng) return pendingDocumentPng;

  pendingDocumentPng = (async () => {
    if (LOGO_PDF_DATA_URL.startsWith("data:image/png") || LOGO_PDF_DATA_URL.startsWith("data:image/jpeg")) {
      return LOGO_PDF_DATA_URL;
    }
    const baked = await fetchAssetDataUrl(LOGO_PDF_SRC);
    if (baked.startsWith("data:image/png") || baked.startsWith("data:image/jpeg")) {
      return baked;
    }
    return resolveLogoRaster("dark");
  })()
    .then((dataUrl) => {
      cachedDocumentPng = dataUrl;
      return dataUrl;
    })
    .finally(() => {
      pendingDocumentPng = null;
    });

  return pendingDocumentPng;
}

export function useLogoPngDataUrl(enabled = true) {
  const [logoDataUrl, setLogoDataUrl] = useState(cachedPng ?? "");

  useEffect(() => {
    if (!enabled || logoDataUrl) return;
    let cancelled = false;

    void loadLogoPngDataUrl().then((dataUrl) => {
      if (!cancelled) setLogoDataUrl(dataUrl);
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, logoDataUrl]);

  return logoDataUrl;
}
