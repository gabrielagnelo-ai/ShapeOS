import { prisma } from "@/lib/prisma";
import { latestCircumferences, type Circumferences } from "@/lib/body-measurements";
import { estimateBodyFat, type Sex } from "@/lib/nutrition";
import { round1 } from "@/lib/common";

type SnapshotInput = Partial<Circumferences> & {
  userId: string;
  source: "onboarding" | "profile_update" | "weekly_checkin";
  sex: Sex;
  heightCm: number;
  weightKg: number;
  neckCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  measuredAt?: Date;
};

export async function createBodyCompositionSnapshot(input: SnapshotInput) {
  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) return;

  const bodyFat = estimateBodyFat({
    sex: input.sex,
    heightCm: input.heightCm,
    neckCm: input.neckCm,
    waistCm: input.waistCm,
    hipCm: input.hipCm,
  });
  const leanMassKg = bodyFat.percentage == null ? null : round1(input.weightKg * (1 - bodyFat.percentage / 100));
  const fatMassKg = bodyFat.percentage == null ? null : round1(input.weightKg * (bodyFat.percentage / 100));

  await prisma.bodyCompositionSnapshot.create({
    data: {
      userId: input.userId,
      source: input.source,
      measuredAt: input.measuredAt ?? new Date(),
      weightKg: round1(input.weightKg),
      neckCm: input.neckCm ?? null,
      waistCm: input.waistCm ?? null,
      hipCm: input.hipCm ?? null,
      chestCm: input.chestCm ?? null,
      armCm: input.armCm ?? null,
      forearmCm: input.forearmCm ?? null,
      thighCm: input.thighCm ?? null,
      calfCm: input.calfCm ?? null,
      bodyFatPct: bodyFat.percentage,
      leanMassKg,
      fatMassKg,
      limitation: bodyFat.limitation,
    },
  });
}

type SnapshotBodyComposition = {
  weightKg: number;
  neckCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  bodyFatPct?: number | null;
  leanMassKg?: number | null;
  fatMassKg?: number | null;
  limitation?: string | null;
};

export type BodyMeasurementState = Partial<Circumferences> & {
  weightKg: number;
  neckCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  bodyFatPct?: number | null;
  leanMassKg?: number | null;
  fatMassKg?: number | null;
};

export function recalculateBodyCompositionSnapshot<T extends SnapshotBodyComposition>(
  snapshot: T,
  input: { sex: Sex; heightCm: number },
): T {
  const bodyFat = estimateBodyFat({
    sex: input.sex,
    heightCm: input.heightCm,
    neckCm: snapshot.neckCm,
    waistCm: snapshot.waistCm,
    hipCm: snapshot.hipCm,
  });

  if (bodyFat.percentage == null) return snapshot;

  return {
    ...snapshot,
    bodyFatPct: bodyFat.percentage,
    leanMassKg: round1(snapshot.weightKg * (1 - bodyFat.percentage / 100)),
    fatMassKg: round1(snapshot.weightKg * (bodyFat.percentage / 100)),
    limitation: bodyFat.limitation,
  };
}

export function recalculateBodyCompositionSnapshots<T extends SnapshotBodyComposition>(
  snapshots: T[],
  input: { sex: Sex; heightCm: number },
) {
  return snapshots.map((snapshot) => recalculateBodyCompositionSnapshot(snapshot, input));
}

export function bodyStateFromLatestSnapshot(
  profile: BodyMeasurementState,
  snapshots: BodyMeasurementState[],
): BodyMeasurementState {
  const latest = snapshots[0];
  if (!latest) return { ...profile, ...latestCircumferences(profile, []) };

  return {
    weightKg: latest.weightKg,
    neckCm: latest.neckCm ?? profile.neckCm,
    waistCm: latest.waistCm ?? profile.waistCm,
    hipCm: latest.hipCm ?? profile.hipCm,
    ...latestCircumferences(profile, snapshots),
    bodyFatPct: latest.bodyFatPct,
    leanMassKg: latest.leanMassKg,
    fatMassKg: latest.fatMassKg,
  };
}
