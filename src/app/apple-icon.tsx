import { ImageResponse } from "next/og";
import { iconSvg } from "@/components/brand/svg";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(iconSvg()).toString("base64")}`;
   
  return new ImageResponse(<img src={src} width={180} height={180} alt="" />, size);
}
