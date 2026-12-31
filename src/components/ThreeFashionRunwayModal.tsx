import React from 'react';
import { Gender, StylePreference, WardrobeItem } from '../types';
import { FashionStudio } from './studio3d/FashionStudio';
import { Studio3DAction } from './studio3d/studioActions';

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
  wardrobeItems?: WardrobeItem[];
  onSaveWardrobeItem?: (item: WardrobeItem) => Promise<void> | void;
  onDeleteWardrobeItem?: (itemId: string) => Promise<void> | void;
  onOpenLiveVoice?: () => void;
  onOpenPhotoTryOn?: (payload: { personImageUrl: string; outfitDescription?: string }) => void;
  pendingStudioActions?: Studio3DAction[];
  onConsumeStudioActions?: () => void;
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
  wardrobeItems,
  onSaveWardrobeItem,
  onDeleteWardrobeItem,
  onOpenLiveVoice,
  onOpenPhotoTryOn,
  pendingStudioActions,
  onConsumeStudioActions,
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
      wardrobeItems={wardrobeItems}
      onSaveWardrobeItem={onSaveWardrobeItem}
      onDeleteWardrobeItem={onDeleteWardrobeItem}
      onOpenLiveVoice={onOpenLiveVoice}
      onOpenPhotoTryOn={onOpenPhotoTryOn}
      pendingStudioActions={pendingStudioActions}
      onConsumeStudioActions={onConsumeStudioActions}
      onClose={onClose}
    />
  );
};
