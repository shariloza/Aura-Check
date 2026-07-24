export const theme = {
  colors: {
    paper: "#F7F4EE",
    ink: "#12212E",
    subtleLine: "#D8D0BF",
    spo2Pulse: "#C0392B",
    temperature: "#D98E2B",
    stress: "#5B4B8A",
    ok: "#2F855A",
    warning: "#B7791F",
    danger: "#C0392B",
    mutedInk: "#5B6670",
    surface: "#FFFCF6",
  },
  fonts: {
    body: "System",
    numeric: "Courier",
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  radii: {
    sm: 6,
    md: 8,
  },
} as const;

export type Theme = typeof theme;
