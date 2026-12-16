import { AimArrow, AimPreview, Ball, BallTrail, Keeper, Movers, PlayView, RunArrows, Taker, Wall } from './Actors';
import { Celebration } from './Celebration';
import { Confetti } from './Confetti';
import { AdaptiveDpr, CameraRig, Director } from './Director';
import { Goal } from './Goal';
import { HubPlayer } from './HubPlayer';
import { Stadium } from './Stadium';
import { AimLine, DrillProps, SetPieceGuides, ShotCone } from './Training';

export function GameScene() {
  return (
    <>
      <hemisphereLight args={['#dff1ff', '#3d8a3a', 1.35]} />
      <directionalLight position={[-12, 25, 18]} intensity={2.1} color="#fff6e0" />
      <fog attach="fog" args={['#cfeaff', 70, 190]} />
      <Stadium />
      <Goal />
      <DrillProps />
      <SetPieceGuides />
      <ShotCone />
      <AimLine />
      <Wall />
      <Keeper />
      <Taker />
      <Movers />
      <PlayView />
      <Celebration />
      <HubPlayer />
      <Ball />
      <BallTrail />
      <AimPreview />
      <RunArrows />
      <AimArrow />
      <Confetti />
      <Director />
      <CameraRig />
      <AdaptiveDpr />
    </>
  );
}
