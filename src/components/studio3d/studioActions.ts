import {
  AvatarGender,
  CameraPreset,
  FabricType,
  FootwearStyle,
  GarmentGeometryArchetype,
} from './types';

export type StudioAccessoryId = string;

export type ProductCategory3D =
  | 'footwear'
  | 'watch'
  | 'glasses'
  | 'bag'
  | 'belt'
  | 'jewelry'
  | 'headwear'
  | 'upper-garment'
  | 'lower-garment'
  | 'full-outfit'
  | 'unsupported';

export type PatternType3D =
  | 'solid'
  | 'striped'
  | 'plaid'
  | 'floral'
  | 'embroidered'
  | 'textured';

export type MaterialFinish3D =
  | 'matte'
  | 'satin'
  | 'leather'
  | 'metallic'
  | 'knit'
  | 'denim';

export interface FaceLandmarksNormalized {
  leftEyeX: number; // viewer-left eye center [0..1]
  leftEyeY: number;
  rightEyeX: number; // viewer-right eye center [0..1]
  rightEyeY: number;
  noseTipX: number;
  noseTipY: number;
  mouthLeftX: number;
  mouthLeftY: number;
  mouthRightX: number;
  mouthRightY: number;
  mouthCenterY: number;
  chinX: number;
  chinY: number;
  foreheadY: number;
  faceLeftX: number;
  faceRightX: number;
}

export interface FaceAnalysisResult {
  success: boolean;
  faceDetected: boolean;
  isFrontFacing: boolean;
  qualityOk: boolean;
  needsFollowUp: boolean;
  followUpQuestion?: string;
  detectedGender: 'male' | 'female' | 'unknown';
  skinToneHex: string;
  skinUndertone: 'cool' | 'warm' | 'neutral';
  skinPreset: 'fair_cool' | 'wheatish_medium' | 'warm_olive' | 'deep_dusky';
  landmarks: FaceLandmarksNormalized;
  facialTraits: {
    jawWidthRatio: number; // 0.85..1.15
    browThickness: 'thin' | 'medium' | 'thick';
    lipFullness: 'thin' | 'medium' | 'full';
    facialHairStyle: 'none' | 'stubble' | 'beard' | 'mustache';
    eyeShape: 'almond' | 'round' | 'hooded' | 'wide';
    cheekboneProminence: 'soft' | 'balanced' | 'defined';
  };
  notes: string;
  modelUsed?: string;
}

export interface FaceTwinState {
  enabled: boolean;
  consentAccepted: boolean;
  photoDataUrl: string | null;
  secondaryPhotoDataUrl?: string | null;
  previewDataUrl: string | null;
  analysis: FaceAnalysisResult | null;
  matchSkinToneToFace: boolean;
  blendIntensity: number; // 0.4 .. 1.0
  fitOffsetX?: number; // -0.18 .. 0.18 UV horizontal offset
  fitOffsetY?: number; // -0.18 .. 0.18 UV vertical offset
  fitScale?: number; // 0.75 .. 1.35 proportional scale
  appliedAt?: string;
}

export interface ProductAnalysisResult {
  success: boolean;
  productCategory: ProductCategory3D;
  garmentArchetype?: GarmentGeometryArchetype;
  bottomArchetype?: 'formal-trousers' | 'jeans' | 'skirt' | 'none';
  footwearStyle?: FootwearStyle | 'heels' | null;
  accessoryType?: StudioAccessoryId | null;
  primaryColorHex: string;
  secondaryColorHex: string;
  accentColorHex: string;
  glassTintHex?: string;
  strapColorHex?: string;
  soleColorHex?: string;
  recommendedFabric: FabricType;
  patternType: PatternType3D;
  materialFinish: MaterialFinish3D;
  canMapCleanlyTo3D: boolean;
  honestPreviewNote: string;
  detectedLabel: string;
  suggestedWardrobeCategory: 'top' | 'bottom' | 'outerwear' | 'footwear' | 'dupatta' | 'accessory';
  modelUsed?: string;
}

export interface ProductCustomizationOverrides {
  watchCaseHex?: string;
  watchStrapHex?: string;
  watchDialHex?: string;
  glassesFrameHex?: string;
  glassesLensHex?: string;
  glassesLensOpacity?: number;
  bagPrimaryHex?: string;
  bagAccentHex?: string;
  beltStrapHex?: string;
  beltBuckleHex?: string;
  shoeSoleHex?: string;
  shoeAccentHex?: string;
  jewelryMetalHex?: string;
  jewelryStoneHex?: string;
  patternType?: PatternType3D;
  finishOverride?: MaterialFinish3D;
  textureSwatches?: {
    upperDataUrl?: string;
    lowerDataUrl?: string;
    bagDataUrl?: string;
    shoeDataUrl?: string;
  };
}

export type Studio3DAction =
  | { type: 'set_gender'; gender: AvatarGender }
  | { type: 'set_garment'; garment: GarmentGeometryArchetype }
  | { type: 'set_bottom'; bottom: 'formal-trousers' | 'jeans' | 'skirt' | 'none' }
  | {
      type: 'set_colors';
      primaryHex?: string;
      secondaryHex?: string;
      shoeHex?: string;
      target?: 'outfit' | 'upper' | 'lower' | 'shoes';
    }
  | { type: 'set_fabric'; fabric: FabricType }
  | { type: 'set_pattern'; patternType: PatternType3D }
  | {
      type: 'set_footwear';
      footwearStyle: FootwearStyle | 'heels';
      colorHex?: string;
      soleColorHex?: string;
    }
  | { type: 'set_skin_tone'; skinToneHex?: string; matchUploadedFace?: boolean }
  | { type: 'face_action'; action: 'apply_uploaded' | 'reset' | 'request_upload' }
  | {
      type: 'toggle_accessory';
      accessory: StudioAccessoryId;
      enabled: boolean;
      primaryHex?: string;
      secondaryHex?: string;
    }
  | {
      type: 'customize_product';
      target: 'watch' | 'glasses' | 'bag' | 'belt' | 'shoes' | 'jewelry';
      primaryHex?: string;
      secondaryHex?: string;
      accentHex?: string;
      finish?: MaterialFinish3D;
    }
  | { type: 'apply_wardrobe_item'; query: string }
  | {
      type: 'set_measurement';
      heightCm?: number;
      weightKg?: number;
      chestCm?: number;
      waistCm?: number;
      hipCm?: number;
    }
  | { type: 'set_camera'; preset: CameraPreset }
  | { type: 'set_pose'; pose: 'standing' | 'walking' }
  | { type: 'save_variant'; label?: string };

export interface Studio3DCommandResult {
  success: boolean;
  reply: string;
  needsClarification: boolean;
  clarificationQuestion: string | null;
  actions: Studio3DAction[];
  modelUsed?: string;
}

export const DEFAULT_FACE_TWIN_STATE: FaceTwinState = {
  enabled: false,
  consentAccepted: false,
  photoDataUrl: null,
  secondaryPhotoDataUrl: null,
  previewDataUrl: null,
  analysis: null,
  matchSkinToneToFace: true,
  blendIntensity: 0.6,
  fitOffsetX: 0,
  fitOffsetY: 0,
  fitScale: 1,
};
