import React from 'react';
import { Gender, StylePreference } from '../types';
import { FashionStudio } from './studio3d/FashionStudio';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  gender: Gender;
  stylePreference: StylePreference;
  activeColorHex?: string;
  lookTitle?: string;
}

export const ThreeFashionRunwayModal: React.FC<Props> = ({
  isOpen,
  onClose,
  gender,
  stylePreference,
  activeColorHex,
  lookTitle,
}) => {
  if (!isOpen) return null;

  return (
    <FashionStudio
      initialGender={gender}
      stylePreference={stylePreference}
      activeColorHex={activeColorHex}
      lookTitle={lookTitle}
      onClose={onClose}
    />
  );
};
