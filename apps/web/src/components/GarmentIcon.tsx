import type { GarmentType } from '@tailor/shared';
import type { SVGProps } from 'react';
import { HatIcon, JacketIcon, PantsIcon, ToyIcon } from './icons';

export function GarmentIcon({ type, ...props }: { type: GarmentType } & SVGProps<SVGSVGElement>) {
  switch (type) {
    case 'JACKET':
      return <JacketIcon {...props} />;
    case 'PANTS':
      return <PantsIcon {...props} />;
    case 'HAT':
      return <HatIcon {...props} />;
    case 'TOY':
      return <ToyIcon {...props} />;
  }
}
