import React from "react";
// Ersatz für next/image: normales <img>.
export default function Image({ src, alt, width, height, fill, style, className, unoptimized: _u, priority: _p, ...rest }: any) {
  const s = fill ? { position: "absolute", inset: 0, width: "100%", height: "100%", ...style } : style;
  return <img src={typeof src === "string" ? src : src?.src} alt={alt ?? ""} width={fill ? undefined : width} height={fill ? undefined : height} style={s} className={className} {...rest} />;
}
