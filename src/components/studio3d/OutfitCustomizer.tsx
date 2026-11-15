import React from 'react';
import { BodyMeasurements, FabricType, FitType, SizeCode } from './types';
import { FabricSelector } from './FabricSelector';
import { ColorSelector } from './ColorSelector';
import { SizeSelector } from './SizeSelector';
import { FitSelector } from './FitSelector';
import { MeasurementPanel } from './MeasurementPanel';

interface OutfitCustomizerProps {
  fabric: FabricType;
  onChangeFabric: (fabric: FabricType) => void;
  upperColor: string;
  lowerColor: string;
  mannequinToneHex: string;
  hasSeparateBottom: boolean;
  onChangeUpperColor: (hex: string) => void;
  onChangeLowerColor: (hex: string) => void;
  onChangeMannequinTone: (hex: string) => void;
  size: SizeCode;
  onChangeSize: (size: SizeCode) => void;
  fit: FitType;
  onChangeFit: (fit: FitType) => void;
  measurements: BodyMeasurements;
  onChangeMeasurement: (key: keyof BodyMeasurements, value: number) => void;
  onResetMeasurements: () => void;
}

export const OutfitCustomizer: React.FC<OutfitCustomizerProps> = ({
  fabric,
  onChangeFabric,
  upperColor,
  lowerColor,
  mannequinToneHex,
  hasSeparateBottom,
  onChangeUpperColor,
  onChangeLowerColor,
  onChangeMannequinTone,
  size,
  onChangeSize,
  fit,
  onChangeFit,
  measurements,
  onChangeMeasurement,
  onResetMeasurements,
}) => {
  return (
    <div className="space-y-5 divide-y divide-zinc-800/80">
      <div>
        <FabricSelector selectedFabric={fabric} onChange={onChangeFabric} />
      </div>

      <div className="pt-4">
        <ColorSelector
          upperColor={upperColor}
          lowerColor={lowerColor}
          mannequinToneHex={mannequinToneHex}
          hasSeparateBottom={hasSeparateBottom}
          onChangeUpper={onChangeUpperColor}
          onChangeLower={onChangeLowerColor}
          onChangeMannequinTone={onChangeMannequinTone}
        />
      </div>

      <div className="pt-4">
        <SizeSelector selectedSize={size} onChange={onChangeSize} />
      </div>

      <div className="pt-4">
        <FitSelector selectedFit={fit} onChange={onChangeFit} />
      </div>

      <div className="pt-4">
        <MeasurementPanel
          measurements={measurements}
          onChangeMeasurement={onChangeMeasurement}
          onResetMeasurements={onResetMeasurements}
        />
      </div>
    </div>
  );
};
