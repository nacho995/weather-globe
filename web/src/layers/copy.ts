/**
 * Textos de la interfaz para cada capa. El backend da los datos, la fuente y la licencia; cómo
 * se presentan (en español, con sus unidades) es cosa del frontend.
 */
export interface LayerCopy {
  title: string;
  group: string;
  /** Qué mide, en una línea, para la leyenda. */
  description: string;
  /** Valor de un elemento listo para leer: "352.600 empleados". */
  format(value: number): string;
  /** Aviso sobre la calidad o la licencia del dato. */
  note?: string;
}

const integer = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function formatUsd(value: number): string {
  if (value >= 1e9) {
    return `${oneDecimal.format(value / 1e9)} mil millones US$`;
  }
  return `${oneDecimal.format(value / 1e6)} millones US$`;
}

export const GROUP_ORDER = ['Investigación', 'Industria', 'Infraestructura', 'Países'] as const;

const COPY: Readonly<Record<string, LayerCopy>> = {
  'ai-research': {
    title: 'Investigación en IA',
    group: 'Investigación',
    description: 'Artículos de IA con más de 50 citas en los últimos 3 años',
    format: (value) => `${integer.format(value)} artículos muy citados`,
    note: 'Ubicación por ciudad: instituciones de una misma ciudad comparten punto.',
  },
  'cs-universities': {
    title: 'Universidades de informática',
    group: 'Investigación',
    description: 'Artículos de informática con más de 50 citas en los últimos 3 años',
    format: (value) => `${integer.format(value)} artículos muy citados`,
    note: 'Ubicación por ciudad: instituciones de una misma ciudad comparten punto.',
  },
  'software-companies': {
    title: 'Empresas tecnológicas',
    group: 'Industria',
    description: 'Plantilla de empresas de software y tecnología',
    format: (value) => `${integer.format(value)} empleados`,
    note: 'Datos editados por la comunidad: algunas plantillas pueden estar desfasadas.',
  },
  'hiring-companies': {
    title: 'Contratando ahora',
    group: 'Industria',
    description: 'Empresas con ofertas abiertas de ingeniería, por facilidad de entrada',
    format: (value) => `Índice ${oneDecimal.format(value)} de 100`,
    note: 'Indicador aproximado: cuenta ofertas publicadas, no lo exigente que es cada proceso.',
  },
  datacenters: {
    title: 'Centros de datos',
    group: 'Infraestructura',
    description: 'Redes presentes en cada centro de datos',
    format: (value) => `${integer.format(value)} redes conectadas`,
  },
  'submarine-cables': {
    title: 'Cables submarinos',
    group: 'Infraestructura',
    description: 'Trazado de los cables de telecomunicaciones submarinos',
    format: (value) => integer.format(value),
    note: 'Licencia sin verificar: revisa las condiciones de TeleGeography antes de publicar.',
  },
  'rnd-spending': {
    title: 'Gasto en I+D',
    group: 'Países',
    description: 'Gasto en investigación y desarrollo, % del PIB',
    format: (value) => `${oneDecimal.format(value)} % del PIB`,
  },
  researchers: {
    title: 'Investigadores',
    group: 'Países',
    description: 'Investigadores en I+D por millón de habitantes',
    format: (value) => `${integer.format(value)} por millón de habitantes`,
  },
  'hightech-exports': {
    title: 'Exportaciones de alta tecnología',
    group: 'Países',
    description: 'Exportaciones de productos de alta tecnología',
    format: formatUsd,
  },
};

/** Textos de una capa; si el backend añade una nueva que aún no está aquí, se usa lo que él envía. */
export function copyFor(id: string, fallbackTitle: string, fallbackMetric: string): LayerCopy {
  return (
    COPY[id] ?? {
      title: fallbackTitle,
      group: 'Otras',
      description: fallbackMetric,
      format: (value) => integer.format(value),
    }
  );
}
