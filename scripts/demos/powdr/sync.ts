import { create } from 'zustand';

/** The demo's stand-in for the sync with a home server: there is none, so it never asks for one. */
type Status = 'idle' | 'syncing' | 'offline' | 'error';
export const useSync = create<{ status: Status; lastAt: number | null; url: string; detail: string | null }>(() => ({
  status: 'idle', lastAt: null, url: '', detail: null,
}));
export const setServerUrl = (url: string) => useSync.setState({ url });
export const cleanUrl = (typed: string) => typed.trim();
export const syncNow = async () => {};
export const startSync = () => () => {};
