import React from 'react';
import { Composition } from 'remotion';
import { WeatherAnimation, TOTAL_FRAMES, FPS } from './WeatherAnimation';

export const Root: React.FC = () => {
  return (
    <Composition
      id="WeatherAnimation"
      component={WeatherAnimation}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1280}
      height={720}
    />
  );
};
