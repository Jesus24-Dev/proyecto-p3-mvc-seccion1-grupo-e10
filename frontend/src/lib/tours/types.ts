export type TourContext = {
  /** Valores que un paso deja para los siguientes (p. ej. la guía elegida). */
  vars: Record<string, string>;
  pathname: () => string;
  /** Navega con react-router y espera a que la ruta cambie. */
  navigate: (path: string) => Promise<void>;
  /** Espera a que exista un elemento visible; `null` si se agota el tiempo. */
  waitFor: (selector: string, timeout?: number) => Promise<Element | null>;
};

export type TourStep = {
  title: string;
  description: string;
  /** Valor del atributo data-tour del elemento a resaltar. Sin él, el paso va centrado. */
  target?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  /**
   * Ruta a la que navegar antes del paso. Una función puede decidir la ruta
   * según los datos en pantalla; si devuelve `null`, el paso se omite.
   */
  route?: string | ((ctx: TourContext) => string | null | Promise<string | null>);
  /** El paso vive dentro de este diálogo (data-tour); si no está abierto, se omite. */
  inDialog?: string;
  /** Resaltar el botón que abre este diálogo; avanza cuando el diálogo aparece. */
  opens?: string;
  /** Solo se muestra si el elemento ya existe al empezar (pasos del marco del panel). */
  layout?: boolean;
  nextLabel?: string;
};

export type TourDef = {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  steps: TourStep[];
  /** Recorrido sugerido al terminar. */
  next?: string;
  /** Ruta a la que volver al terminar si el recorrido salió del panel. */
  returnTo?: string;
  /** Elemento data-tour del menú que debe existir para que el rol vea el recorrido. */
  requires?: string;
};
