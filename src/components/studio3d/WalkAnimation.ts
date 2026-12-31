import * as THREE from 'three';
import { AvatarRig, BONE_INDEX } from './avatarBuilder';

export interface HumanoidAnimationController {
  mixer: THREE.AnimationMixer;
  idleAction: THREE.AnimationAction;
  walkAction: THREE.AnimationAction;
  setWalking: (walking: boolean) => void;
  resetPose: () => void;
  update: (dt: number) => void;
  dispose: () => void;
}

function makeQuatTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][],
  baseEuler?: [number, number, number]
): THREE.QuaternionKeyframeTrack {
  const baseQ = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(baseEuler?.[0] ?? 0, baseEuler?.[1] ?? 0, baseEuler?.[2] ?? 0)
  );
  const deltaQ = new THREE.Quaternion();
  const out = new Float32Array(times.length * 4);

  for (let i = 0; i < times.length; i++) {
    const [rx, ry, rz] = eulers[i];
    deltaQ.setFromEuler(new THREE.Euler(rx, ry, rz));
    const combined = baseQ.clone().multiply(deltaQ);
    out[i * 4] = combined.x;
    out[i * 4 + 1] = combined.y;
    out[i * 4 + 2] = combined.z;
    out[i * 4 + 3] = combined.w;
  }

  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, out);
}

/**
 * Builds genuine THREE.AnimationClip tracks ('Idle' and 'Walk') driven by THREE.AnimationMixer
 * on the 22-bone humanoid skeleton.
 */
export function createHumanoidAnimationController(
  rig: AvatarRig
): HumanoidAnimationController {
  const hipsName = rig.bones[BONE_INDEX.Hips].name;
  const mixer = new THREE.AnimationMixer(rig.root);
  const hipY = rig.landmarks.hipY;

  // 1. Subtle Breathing & Poised Fashion Stance Clip (2.8s seamless loop)
  const idleTimes = [0, 0.7, 1.4, 2.1, 2.8];
  const idleTracks: THREE.KeyframeTrack[] = [
    new THREE.VectorKeyframeTrack(`${hipsName}.position`, idleTimes, [
      0, hipY, 0,
      0, hipY, 0,
      0, hipY, 0,
      0, hipY, 0,
      0, hipY, 0,
    ]),
    makeQuatTrack('Spine2', idleTimes, [
      [0, 0, 0],
      [-0.015, 0.008, 0],
      [-0.022, 0, 0],
      [-0.012, -0.008, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Head', idleTimes, [
      [0, 0, 0],
      [0.01, -0.012, 0],
      [0.014, 0, 0],
      [0.01, 0.012, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack(
      'LeftArm',
      idleTimes,
      [[0, 0, 0], [0.014, 0, 0], [0.019, 0, 0], [0.011, 0, 0], [0, 0, 0]],
      [0.035, 0, -rig.landmarks.armAngleZ]
    ),
    makeQuatTrack(
      'RightArm',
      idleTimes,
      [[0, 0, 0], [0.014, 0, 0], [0.019, 0, 0], [0.011, 0, 0], [0, 0, 0]],
      [0.035, 0, rig.landmarks.armAngleZ]
    ),
    makeQuatTrack(
      'LeftForeArm',
      idleTimes,
      [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
      [rig.gender === 'male' ? -0.175 : -0.22, 0, rig.gender === 'male' ? 0.04 : 0.065]
    ),
    makeQuatTrack(
      'RightForeArm',
      idleTimes,
      [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
      [rig.gender === 'male' ? -0.175 : -0.22, 0, rig.gender === 'male' ? -0.04 : -0.065]
    ),
    makeQuatTrack('LeftUpLeg', idleTimes, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [-0.015, 0, rig.gender === 'male' ? -0.018 : -0.008]),
    makeQuatTrack('RightUpLeg', idleTimes, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [-0.015, 0, rig.gender === 'male' ? 0.018 : 0.008]),
    makeQuatTrack('LeftLeg', idleTimes, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [0.022, 0, 0]),
    makeQuatTrack('RightLeg', idleTimes, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [0.022, 0, 0]),
    makeQuatTrack('LeftFoot', idleTimes, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [0, rig.gender === 'male' ? -0.095 : -0.065, 0]),
    makeQuatTrack('RightFoot', idleTimes, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [0, rig.gender === 'male' ? 0.095 : 0.065, 0]),
  ];
  const idleClip = new THREE.AnimationClip('Idle', 2.8, idleTracks);

  // 2. Natural Humanoid Runway Walk Clip (1.2s seamless cycle: 0 -> 0.3 -> 0.6 -> 0.9 -> 1.2)
  const walkTimes = [0, 0.3, 0.6, 0.9, 1.2];
  const walkTracks: THREE.KeyframeTrack[] = [
    // Pelvis lifts cleanly during passing mid-stance (+1.1cm) so feet clear runway floor naturally
    new THREE.VectorKeyframeTrack(`${hipsName}.position`, walkTimes, [
      0, hipY, 0,
      0, hipY + 0.011, 0,
      0, hipY, 0,
      0, hipY + 0.011, 0,
      0, hipY, 0,
    ]),
    // Pelvis counter-twist + subtle hip sway
    makeQuatTrack(hipsName, walkTimes, [
      [0, 0.05, 0],
      [0, 0, -0.02],
      [0, -0.05, 0],
      [0, 0, 0.02],
      [0, 0.05, 0],
    ]),
    // Counter-rotating upper torso & chest stability
    makeQuatTrack('Spine2', walkTimes, [
      [0, -0.055, 0],
      [0, 0, 0.012],
      [0, 0.055, 0],
      [0, 0, -0.012],
      [0, -0.055, 0],
    ]),
    makeQuatTrack('Head', walkTimes, [
      [0, 0.018, 0],
      [0, 0, 0],
      [0, -0.018, 0],
      [0, 0, 0],
      [0, 0.018, 0],
    ]),
    // Legs: Left forward at t=0, Left passing at t=0.3, Left back at t=0.6, Left swing at t=0.9
    makeQuatTrack('LeftUpLeg', walkTimes, [
      [-0.25, 0, 0],
      [0.02, 0, 0],
      [0.24, 0, 0],
      [-0.06, 0, 0],
      [-0.25, 0, 0],
    ]),
    makeQuatTrack('RightUpLeg', walkTimes, [
      [0.24, 0, 0],
      [-0.06, 0, 0],
      [-0.25, 0, 0],
      [0.02, 0, 0],
      [0.24, 0, 0],
    ]),
    // Natural knee flexion during swing & weight acceptance
    makeQuatTrack('LeftLeg', walkTimes, [
      [0.08, 0, 0],
      [0.14, 0, 0],
      [0.1, 0, 0],
      [0.44, 0, 0],
      [0.08, 0, 0],
    ]),
    makeQuatTrack('RightLeg', walkTimes, [
      [0.1, 0, 0],
      [0.44, 0, 0],
      [0.08, 0, 0],
      [0.14, 0, 0],
      [0.1, 0, 0],
    ]),
    // Ankle heel-strike / toe-off articulation keeping sole aligned cleanly
    makeQuatTrack('LeftFoot', walkTimes, [
      [0.12, 0, 0],
      [-0.04, 0, 0],
      [-0.14, 0, 0],
      [-0.18, 0, 0],
      [0.12, 0, 0],
    ]),
    makeQuatTrack('RightFoot', walkTimes, [
      [-0.14, 0, 0],
      [-0.18, 0, 0],
      [0.12, 0, 0],
      [-0.04, 0, 0],
      [-0.14, 0, 0],
    ]),
    // Opposite Arm Swing (Left leg forward -> Left arm back at t=0)
    makeQuatTrack(
      'LeftArm',
      walkTimes,
      [
        [0.18, 0, 0],
        [0, 0, 0],
        [-0.2, 0, 0],
        [0, 0, 0],
        [0.18, 0, 0],
      ],
      [0, 0, -0.085]
    ),
    makeQuatTrack(
      'RightArm',
      walkTimes,
      [
        [-0.2, 0, 0],
        [0, 0, 0],
        [0.18, 0, 0],
        [0, 0, 0],
        [-0.2, 0, 0],
      ],
      [0, 0, 0.085]
    ),
    makeQuatTrack(
      'LeftForeArm',
      walkTimes,
      [
        [-0.06, 0, 0],
        [-0.1, 0, 0],
        [-0.2, 0, 0],
        [-0.1, 0, 0],
        [-0.06, 0, 0],
      ],
      [-0.11, 0, 0]
    ),
    makeQuatTrack(
      'RightForeArm',
      walkTimes,
      [
        [-0.2, 0, 0],
        [-0.1, 0, 0],
        [-0.06, 0, 0],
        [-0.1, 0, 0],
        [-0.2, 0, 0],
      ],
      [-0.11, 0, 0]
    ),
  ];

  const walkClip = new THREE.AnimationClip('Walk', 1.2, walkTracks);

  const idleAction = mixer.clipAction(idleClip);
  const walkAction = mixer.clipAction(walkClip);

  idleAction.setLoop(THREE.LoopRepeat, Infinity);
  walkAction.setLoop(THREE.LoopRepeat, Infinity);

  idleAction.play();
  let isCurrentlyWalking = false;

  return {
    mixer,
    idleAction,
    walkAction,
    setWalking: (walking: boolean) => {
      if (walking === isCurrentlyWalking) return;
      isCurrentlyWalking = walking;
      if (walking) {
        walkAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        idleAction.crossFadeTo(walkAction, 0.35, true);
      } else {
        idleAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        walkAction.crossFadeTo(idleAction, 0.35, true);
      }
    },
    resetPose: () => {
      isCurrentlyWalking = false;
      walkAction.stop();
      idleAction.reset().setEffectiveWeight(1).play();
      mixer.update(0.016);
    },
    update: (dt: number) => {
      mixer.update(Math.min(dt, 0.05));
    },
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.root);
    },
  };
}
