import type { ConfiguracionSitio, EstadoProducto } from "./models";

export const formatPrecio = (precio: number): string =>
  new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(precio);

export function mediaUrl(id: string): string {
  return `/media/${encodeURIComponent(id)}`;
}

export function productoUrl(slug: string): string {
  return `/catalogo/${encodeURIComponent(slug)}`;
}

export function getEstadoProductoInfo(estado: EstadoProducto): {
  label: string;
  hint: string;
  schemaAvailability: string;
  badgeClass: string;
} {
  switch (estado) {
    case "vendido":
      return {
        label: "Vendido",
        hint: "Esta pieza ya fue vendida",
        schemaAvailability: "https://schema.org/OutOfStock",
        badgeClass: "bg-white text-gray-800 border border-gris/40",
      };
    case "a-pedido":
      return {
        label: "A pedido",
        hint: "Se teje por encargo",
        schemaAvailability: "https://schema.org/PreOrder",
        badgeClass: "bg-white text-turquesa border border-turquesa/40",
      };
    case "disponible":
    default:
      return {
        label: "Disponible",
        hint: "Pieza lista para entrega",
        schemaAvailability: "https://schema.org/InStock",
        badgeClass: "bg-verde text-white border border-verde",
      };
  }
}

export function getWhatsappUrl(
  config: ConfiguracionSitio,
  nombreProducto?: string,
  urlProducto?: string,
): string | undefined {
  const numero = config.whatsapp.numero.replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(numero)) return undefined;

  const mensaje = nombreProducto
    ? urlProducto
      ? `¡Hola! Me interesa el producto: ${nombreProducto} (${urlProducto})`
      : `¡Hola! Me interesa el producto: ${nombreProducto}`
    : config.whatsapp.mensajePredeterminado;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
