import type { ConfiguracionSitio } from "./models";

export const formatPrecio = (precio: number): string =>
  new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(precio);

export function mediaUrl(id: string): string {
  return `/media/${encodeURIComponent(id)}`;
}

export function getWhatsappUrl(config: ConfiguracionSitio, nombreProducto?: string): string | undefined {
  const numero = config.whatsapp.numero.replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(numero)) return undefined;

  const mensaje = nombreProducto
    ? `¡Hola! Me interesa el producto: ${nombreProducto}`
    : config.whatsapp.mensajePredeterminado;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
