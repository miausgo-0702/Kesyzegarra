import React from "react";
import { Composition, Still } from "remotion";
import { LogoStill } from "./LogoStill";
import { totalSeconds } from "./timing";
import { AuraVideo } from "./Video";
import { VIDEO } from "./theme";

export const RemotionRoot: React.FC = () => (
  <>
    {/* Versión final recomendada: 60 fps (movimiento más fluido) */}
    <Composition
      id="AuraBarFinDeAnio60"
      component={AuraVideo}
      durationInFrames={Math.ceil(totalSeconds() * 60)}
      fps={60}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{ showSafeZones: false }}
    />
    {/* Versión liviana: 30 fps */}
    <Composition
      id="AuraBarFinDeAnio"
      component={AuraVideo}
      durationInFrames={Math.ceil(totalSeconds() * 30)}
      fps={30}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{ showSafeZones: false }}
    />
    {/* Logo solo (PNG) */}
    <Still id="Logo" component={LogoStill} width={1200} height={640} />
  </>
);
