import { Vec3 } from "vec3";

/** Where the agent keeps its things (or its camp in the wild). */
export interface Base {
  camp?: Vec3;
  chest: Vec3 | null;
  bed: Vec3 | null;
}

export function homeOf(base: Base): Vec3 {
  return base.chest ?? base.camp ?? base.bed ?? new Vec3(0, 64, 0);
}
