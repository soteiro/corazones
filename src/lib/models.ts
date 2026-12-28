export type EstadoProducto = "disponible" | "vendido" | "a-pedido";

export interface ImagenResumen {
  id: string;
  alt: string;
  ancho?: number | null;
  alto?: number | null;
}

export interface CategoriaResumen {
  id: string;
  titulo: string;
  slug: string;
}

export interface Producto {
  id: string;
  nombre: string;
  slug: string;
  descripcion: string;
  precio: number;
  estado: EstadoProducto;
  destacado: boolean;
  materiales: string;
  dimensiones: string;
  tiempoElaboracion: string;
  categoria: CategoriaResumen;
  imagen: ImagenResumen | null;
}

export interface ProductoDetalle extends Producto {
  imagenes: ImagenResumen[];
  etiquetas: string[];
  seoTitulo: string;
  seoDescripcion: string;
}

export interface ConfiguracionSitio {
  nombreSitio: string;
  descripcion: string;
  ciudad: string;
  logo: ImagenResumen | null;
  favicon: ImagenResumen | null;
  email: string;
  telefono: string;
  direccion: string;
  horarioAtencion: string;
  whatsapp: { numero: string; mensajePredeterminado: string };
  instagram: { usuario: string; url: string };
}
