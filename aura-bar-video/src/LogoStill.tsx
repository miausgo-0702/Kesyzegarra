import React from "react";
import { AbsoluteFill } from "remotion";
import "./fonts";
import { NeonLogo } from "./components/NeonLogo";

/** Composición auxiliar: el logo solo, para exportarlo como imagen (`npm run logo`). */
export const LogoStill: React.FC = () => (
  <AbsoluteFill style={{ background: "#000", alignItems: "center", justifyContent: "center" }}>
    <NeonLogo appearAt={-2} />
  </AbsoluteFill>
);
