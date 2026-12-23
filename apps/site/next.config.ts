import type { NextConfig } from 'next';

const config: NextConfig = { output: 'export',
  // O desenho em 3D e os textos das peças são os mesmos do app.
  transpilePackages: ['@carcheck/car-xray'],
  poweredByHeader: false,
};

export default config;
