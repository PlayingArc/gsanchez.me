import {
  CATALOG, addDays, applySet, buildState, buildWeek, chooseVariation, localDate, loadsFor, makeGoal, personOf, placeGym, prescribe, suggestRest,
  type AthleteState, type Choice, type Exercise,
} from '@powdr/engine';
import type { Row } from './db';
import type { Kind, Kinds, LoggedSet, Plan, Profile, Workout, WorkoutSlot } from './types';

/**
 * An invented athlete who trains both ways: a one-arm push-up and a heavier squat, four days a week.
 * Ten weeks of workouts are played through the app's own engine, so every number on screen is one it
 * worked out. Nobody's real training is in here. The dates always end yesterday.
 */
const DAY = 86_400_000, WEEKS = 10;

/** The same small variations on every visit. */
function dice(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function demoRows(now: number): Row[] {
  const rows: Row[] = [], roll = dice(7), byId: Record<string, Exercise> = Object.fromEntries(CATALOG.map((e) => [e.id, e]));
  const add = <K extends Kind>(kind: K, id: string, data: Kinds[K], at = now) => rows.push({ kind, id, data, updatedAt: at, deleted: false });
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  const today = localDate(now), weekday = (midnight.getDay() + 6) % 7;
  /** Local time on a day before today, so a change to or from summer time moves nothing. */
  const at = (daysAgo: number, hour: number) => { const d = new Date(midnight); d.setDate(d.getDate() - daysAgo); d.setHours(hour); return d.getTime(); };

  const gym = placeGym('full'), startKg = 74.2, kgOn = (daysAgo: number) => startKg + (WEEKS * 7 - daysAgo) * 0.012;
  const profile: Profile = {
    bodyweightKg: Number(kgOn(0).toFixed(2)), experience: 'intermediate', units: 'kg', sex: null, bornYear: new Date(now).getFullYear() - 30, heightCm: 175,
    gyms: [gym], onboarded: true, coach: true, warmup: 'short',
  };
  for (let d = WEEKS * 7; d >= 1; d--) {
    if (roll() < 0.25) continue;
    const date = addDays(today, -d);
    add('day', `manual:${date}`, { source: 'manual', date, weightKg: Number((kgOn(d) + (roll() - 0.5) * 0.9).toFixed(1)) }, at(d, 8));
  }

  // Where they stood before the first workout.
  const start = at(WEEKS * 7 + 1, 12);
  const known: [string, number][] = [['pushup', 98], ['pullup', 96], ['dip', 104], ['back_squat', 112], ['rdl', 105], ['bench_press', 84], ['row_horizontal', 78]];
  const benchmarks = known.filter(([id]) => byId[id]).map(([exerciseId, e1rmKg]) => ({ exerciseId, at: start, e1rmKg, sets: 0, approximate: true }));
  benchmarks.forEach((b) => add('benchmark', `start:${b.exerciseId}`, b, start));
  let state: AthleteState = buildState({ bodyweightKg: startKg, experience: 'intermediate' }, byId, [], benchmarks);

  const choice: Choice = { targets: [{ id: 'move:pu_one_arm', to: 1 }, { id: 'lift:back_squat', to: 125 }], setup: { days: [0, 1, 3, 4].map((x) => ({ weekday: x, gymId: gym.id })), minutes: 60 }, weight: null };
  const person = personOf(profile, start, CATALOG, state, []);
  const days = buildWeek(person, choice, [gym]);
  const plan: Plan = { name: 'Your plan', active: true, built: true, days };
  add('plan', 'demo', plan, start);
  // Checked in on Monday, so the app opens on the workout and not on a question.
  add('goal', 'current', { ...makeGoal(person, choice), startedAt: start, checkedAt: Math.min(at(weekday, 7), now) }, start);

  for (let ago = WEEKS * 7; ago >= 1; ago--) {
    const wd = (((weekday - ago) % 7) + 7) % 7, dayIndex = days.findIndex((d) => d.weekday === wd), day = days[dayIndex];
    // Life gets in the way now and then.
    if (!day || (ago > 7 && roll() < 0.08)) continue;
    const startedAt = at(ago, 18), id = `demo-${ago}`, bodyweightKg = Number(kgOn(ago).toFixed(2)), form = (roll() - 0.25) * 2;
    let clock = startedAt + 8 * 60_000;
    state = { ...state, profile: { ...state.profile, bodyweightKg } };
    const slots: WorkoutSlot[] = day.slots.map((slot, i) => ({
      ...slot, id: `${id}-${i}`, exerciseId: slot.ladder ? chooseVariation(state, CATALOG, slot.ladder, slot, startedAt).exercise.id : slot.exerciseId,
    }));
    for (const slot of slots) {
      const e = byId[slot.exerciseId]!, hold = e.metric === 'hold';
      let sessionLoadKg: number | undefined;
      for (let k = 0; k < slot.sets; k++) {
        const p = prescribe(state, e, slot, { at: clock, stepKg: e.equipment === 'dumbbell' ? 2 : 2.5, loads: loadsFor(gym, e), sessionLoadKg });
        // How it went against the plan: the day's form, and a little luck.
        const off = Math.round(form + (roll() - 0.5) * 1.6), reps = Math.max(1, p.reps + (hold ? off * 2 : k ? Math.min(off, 1) : 0)), rir = Math.max(0, slot.rir + (hold ? 0 : off));
        const set: LoggedSet = { workoutId: id, slotId: slot.id, exerciseId: e.id, loadKg: p.loadKg, reps, rir, predictedRir: slot.rir, bodyweightKg, form: 'clean', at: clock };
        state = applySet(state, e, set);
        add('set', `${slot.id}-${k}`, set, clock);
        sessionLoadKg = p.loadKg;
        clock += (suggestRest(e, rir, slot.repMax) + 40) * 1000;
      }
    }
    const workout: Workout = { name: day.name, planId: 'demo', dayIndex, startedAt, finishedAt: clock, bodyweightKg, gymId: gym.id, slots, restEndsAt: null };
    add('workout', id, workout, clock);
  }
  add('profile', 'me', profile);
  return rows;
}
