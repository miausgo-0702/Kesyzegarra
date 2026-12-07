import React from "react";
import { Composition } from "remotion";
import { AuraVideo, getTotalFrames } from "./Video";
import { VIDEO } from "./theme";

export const RemotionRoot: React.FC = () => (
  <>
    {/* Versión principal: 30 fps */}
    <Composition
      id="AuraBarFinDeAnio"
      component={AuraVideo}
      durationInFrames={getTotalFrames(30)}
      fps={30}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{ showSafeZones: false }}
    />
    {/* Versión alternativa: 60 fps (más fluida, archivo más pesado) */}
    <Composition
      id="AuraBarFinDeAnio60"
      component={AuraVideo}
      durationInFrames={getTotalFrames(60)}
      fps={60}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{ showSafeZones: false }}
    />
  </>
);
