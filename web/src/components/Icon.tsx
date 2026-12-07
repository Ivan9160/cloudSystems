// Shared SVG icon renderer.
import type { CSSProperties } from "react";

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const url = `${import.meta.env.BASE_URL}icons/${name}.svg`;
  const style: CSSProperties = {
    width: size,
    height: size,
    maskImage: `url("${url}")`,
    WebkitMaskImage: `url("${url}")`
  };

  return <span className="app-icon" style={style} aria-hidden="true" />;
}
