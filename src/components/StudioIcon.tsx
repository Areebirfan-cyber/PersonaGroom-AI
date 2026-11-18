import React from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  CircleDollarSign,
  CloudRain,
  CloudSun,
  Coins,
  Compass,
  Crown,
  Droplets,
  Footprints,
  Gem,
  GraduationCap,
  Landmark,
  Layers,
  Leaf,
  Moon,
  Palette,
  Ruler,
  Scissors,
  Shield,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  Watch,
  Wind,
  Zap,
} from 'lucide-react';

export type StudioIconKey =
  | 'sparkles'
  | 'sun'
  | 'snowflake'
  | 'cloud_rain'
  | 'gem'
  | 'graduation_cap'
  | 'palette'
  | 'shirt'
  | 'coins'
  | 'ruler'
  | 'cloud_sun'
  | 'footprints'
  | 'briefcase'
  | 'landmark'
  | 'leaf'
  | 'zap'
  | 'crown'
  | 'scissors'
  | 'layers'
  | 'award'
  | 'circle_dollar'
  | 'moon'
  | 'alert'
  | 'compass'
  | 'watch'
  | 'shield'
  | 'droplets'
  | 'wind'
  | 'check';

interface StudioIconProps {
  name?: StudioIconKey | string;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export const StudioIcon: React.FC<StudioIconProps> = ({
  name = 'sparkles',
  size = 16,
  className = '',
  strokeWidth = 1.75,
}) => {
  const props = { size, strokeWidth, className, 'aria-hidden': true as const };

  switch (name) {
    case 'sun':
      return <Sun {...props} />;
    case 'snowflake':
      return <Snowflake {...props} />;
    case 'cloud_rain':
      return <CloudRain {...props} />;
    case 'gem':
      return <Gem {...props} />;
    case 'graduation_cap':
      return <GraduationCap {...props} />;
    case 'palette':
      return <Palette {...props} />;
    case 'shirt':
      return <Shirt {...props} />;
    case 'coins':
      return <Coins {...props} />;
    case 'ruler':
      return <Ruler {...props} />;
    case 'cloud_sun':
      return <CloudSun {...props} />;
    case 'footprints':
      return <Footprints {...props} />;
    case 'briefcase':
      return <Briefcase {...props} />;
    case 'landmark':
      return <Landmark {...props} />;
    case 'leaf':
      return <Leaf {...props} />;
    case 'zap':
      return <Zap {...props} />;
    case 'crown':
      return <Crown {...props} />;
    case 'scissors':
      return <Scissors {...props} />;
    case 'layers':
      return <Layers {...props} />;
    case 'award':
      return <Award {...props} />;
    case 'circle_dollar':
      return <CircleDollarSign {...props} />;
    case 'moon':
      return <Moon {...props} />;
    case 'alert':
      return <AlertTriangle {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'watch':
      return <Watch {...props} />;
    case 'shield':
      return <Shield {...props} />;
    case 'droplets':
      return <Droplets {...props} />;
    case 'wind':
      return <Wind {...props} />;
    case 'check':
      return <CheckCircle2 {...props} />;
    case 'sparkles':
    default:
      return <Sparkles {...props} />;
  }
};
