import React from 'react';
import { Gender, StylePreference } from '../types';
import { FashionStudio } from './studio3d/FashionStudio';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  gender: Gender | null;
  stylePreference: StylePreference | null;
  activeColorHex?: string;
  secondaryColorHex?: string;
  lookTitle?: string;
  garmentHint?: string;
  fabricHint?: string;
}

export const ThreeFashionRunwayModal: React.FC<Props> = ({
  isOpen,
  onClose,
  gender,
  stylePreference,
  activeColorHex,
  secondaryColorHex,
  lookTitle,
  garmentHint,
  fabricHint,
}) => {
  if (!isOpen) return null;

  return (
    <FashionStudio
      initialGender={gender}
      stylePreference={stylePreference}
      activeColorHex={activeColorHex}
      secondaryColorHex={secondaryColorHex}
      lookTitle={lookTitle}
      garmentHint={garmentHint}
      fabricHint={fabricHint}
      onClose={onClose}
    />
  );
};
