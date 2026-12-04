import AsyncStorage from '@react-native-async-storage/async-storage';
import { rpc } from '../lib/supabase';
import type { RunPoint } from './engine';
import type { Place } from '../lib/geocode';

export type RunPayload = {
  id: string;
  started_at: string;
  ended_at: string;
  moving_s: number;
  client_distance_m: number;
  steps: number | null;
  mocked: boolean;
  platform: string;
  place: Place;
  points: RunPoint[];
};

export type RunResult = {
  id: string;
  status: 'ok' | 'flagged' | 'rejected' | 'pending';
  verified_m: number;
  league_m?: number;
  points: number;
  xp: number;
  level?: number;
  total_xp?: number;
  flags?: { rule: string; detail: string; severity: string }[];
  duplicate?: boolean;
  form_mult?: number;
  comeback?: boolean;
  fitness_before?: number;
  fitness_after?: number;
};

const KEY = 'runQueue.v1';

export async function pendingRuns(): Promise<RunPayload[]> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as RunPayload[]) : [];
}

async function save(list: RunPayload[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

/** Runs are saved on the phone first, so a lost signal never loses a run. */
export async function enqueue(run: RunPayload) {
  const list = await pendingRuns();
  if (!list.some((r) => r.id === run.id)) list.push(run);
  await save(list);
}

const isNetworkError = (msg: string) => /network|fetch|timeout|offline|abort/i.test(msg);

export type UploadOutcome = { uploaded: RunResult[]; failed: { id: string; error: string }[]; stillPending: number };

let uploading: Promise<UploadOutcome> | null = null;

export function uploadPending(): Promise<UploadOutcome> {
  if (!uploading) {
    uploading = doUpload().finally(() => {
      uploading = null;
    });
  }
  return uploading;
}

async function doUpload(): Promise<UploadOutcome> {
  const list = await pendingRuns();
  const uploaded: RunResult[] = [];
  const failed: { id: string; error: string }[] = [];
  const keep: RunPayload[] = [];
  for (const run of list) {
    try {
      uploaded.push(await rpc<RunResult>('submit_run', { p: run }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (isNetworkError(msg)) keep.push(run);
      else failed.push({ id: run.id, error: msg }); // server said no: don't retry forever
    }
  }
  await save(keep);
  return { uploaded, failed, stillPending: keep.length };
}
